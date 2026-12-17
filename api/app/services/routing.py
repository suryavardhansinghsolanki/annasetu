"""OSRM travel-time client with DB cache, labelled fallback, and OR-Tools PDPTW solver."""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import RouteCacheEntry

logger = logging.getLogger("annasetu.routing")


@dataclass(frozen=True)
class GeoCoord:
    lat: float
    lng: float
    label: str = ""


@dataclass(frozen=True)
class TravelEstimate:
    distance_km: float
    eta_minutes: int
    source: str  # osrm_cached | osrm_live | estimated_haversine


@dataclass(frozen=True)
class PickupDropTask:
    task_id: str
    dietary: str  # VEG | NON_VEG
    portions: int
    pickup: GeoCoord
    drop: GeoCoord
    expiry_minutes_from_now: int


@dataclass(frozen=True)
class RouteStop:
    step_order: int
    action: str  # PICKUP | DROP
    task_id: str
    label: str
    eta_from_start_minutes: int
    lat: float
    lng: float


@dataclass(frozen=True)
class MultiPickupRouteResult:
    feasible: bool
    solver: str  # ortools | greedy_fallback
    total_eta_minutes: int
    total_distance_km: float
    stops: list[RouteStop]
    unassigned_task_ids: list[str]
    eta_source: str


def haversine_km(a: GeoCoord, b: GeoCoord) -> float:
    r = 6371.0
    d_lat = math.radians(b.lat - a.lat)
    d_lng = math.radians(b.lng - a.lng)
    lat1 = math.radians(a.lat)
    lat2 = math.radians(b.lat)
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(h)))


def estimated_travel(a: GeoCoord, b: GeoCoord) -> TravelEstimate:
    road_km = round(haversine_km(a, b) * 1.35, 2)
    eta_mins = max(6, round((road_km / 22.0) * 60.0) + 4)
    return TravelEstimate(distance_km=road_km, eta_minutes=eta_mins, source="estimated_haversine")


def get_cached_or_osrm_travel(
    *,
    a: GeoCoord,
    b: GeoCoord,
    session: Session | None = None,
    settings: Settings | None = None,
    allow_live_osrm: bool = False,
) -> TravelEstimate:
    key = f"{a.lat:.4f},{a.lng:.4f}->{b.lat:.4f},{b.lng:.4f}"
    if session is not None:
        cached = session.execute(
            select(RouteCacheEntry).where(RouteCacheEntry.cache_key == key)
        ).scalar_one_or_none()
        if cached is not None:
            return TravelEstimate(
                distance_km=cached.distance_km,
                eta_minutes=cached.eta_minutes,
                source=f"{cached.source}_cached",
            )

    if allow_live_osrm and settings is not None:
        url = f"{settings.OSRM_BASE_URL.rstrip('/')}/route/v1/driving/{a.lng},{a.lat};{b.lng},{b.lat}?overview=false"
        try:
            with httpx.Client(
                timeout=settings.OSRM_TIMEOUT_SECONDS,
                headers={"User-Agent": settings.OSM_USER_AGENT},
            ) as client:
                resp = client.get(url)
                if resp.is_success:
                    data = resp.json()
                    routes = data.get("routes") or []
                    if routes:
                        dist_km = round(float(routes[0]["distance"]) / 1000.0, 2)
                        eta_min = max(4, round(float(routes[0]["duration"]) / 60.0) + 4)
                        if session is not None:
                            session.add(
                                RouteCacheEntry(
                                    cache_key=key,
                                    distance_km=dist_km,
                                    eta_minutes=eta_min,
                                    source="osrm",
                                )
                            )
                            session.flush()
                        return TravelEstimate(
                            distance_km=dist_km,
                            eta_minutes=eta_min,
                            source="osrm_live",
                        )
        except httpx.HTTPError:
            pass

    return estimated_travel(a, b)


def solve_multi_pickup_route(
    *,
    start: GeoCoord,
    tasks: list[PickupDropTask],
    vehicle_capacity: int,
    max_pickups: int = 3,
    max_drops: int = 2,
) -> MultiPickupRouteResult:
    """Solve Pickup-and-Delivery with Time Windows (up to 3 pickups, 2 drops) via OR-Tools or greedy fallback."""
    if not tasks:
        return MultiPickupRouteResult(
            feasible=True,
            solver="greedy_fallback",
            total_eta_minutes=0,
            total_distance_km=0.0,
            stops=[],
            unassigned_task_ids=[],
            eta_source="estimated_haversine",
        )

    # Enforce strict veg/non-veg separation: never mix both in a single vehicle compartment loop.
    dietary_set = {t.dietary for t in tasks}
    if len(dietary_set) > 1:
        primary_diet = tasks[0].dietary
        kept = [t for t in tasks if t.dietary == primary_diet][:max_pickups]
        dropped_ids = [t.task_id for t in tasks if t not in kept]
    else:
        kept = tasks[:max_pickups]
        dropped_ids = [t.task_id for t in tasks[max_pickups:]]

    # Cap distinct drop points per route to max_drops
    unique_drops: list[tuple[float, float]] = []
    filtered_kept: list[PickupDropTask] = []
    for t in kept:
        coord_key = (round(t.drop.lat, 4), round(t.drop.lng, 4))
        if coord_key in unique_drops or len(unique_drops) < max_drops:
            if coord_key not in unique_drops:
                unique_drops.append(coord_key)
            filtered_kept.append(t)
        else:
            dropped_ids.append(t.task_id)

    total_portions = sum(t.portions for t in filtered_kept)
    while filtered_kept and total_portions > vehicle_capacity:
        removed = filtered_kept.pop()
        dropped_ids.append(removed.task_id)
        total_portions -= removed.portions

    # Try Google OR-Tools PDPTW first
    try:
        from ortools.constraint_solver import pywrapcp, routing_enums_pb2

        nodes: list[GeoCoord] = [start]
        node_meta: list[tuple[str, PickupDropTask]] = []
        for t in filtered_kept:
            nodes.append(t.pickup)
            node_meta.append(("PICKUP", t))
            nodes.append(t.drop)
            node_meta.append(("DROP", t))

        n = len(nodes)
        time_mat = [[0] * n for _ in range(n)]
        dist_mat = [[0.0] * n for _ in range(n)]
        for i in range(n):
            for j in range(n):
                if i != j:
                    est = estimated_travel(nodes[i], nodes[j])
                    time_mat[i][j] = est.eta_minutes
                    dist_mat[i][j] = est.distance_km

        manager = pywrapcp.RoutingIndexManager(n, 1, 0)
        routing = pywrapcp.RoutingModel(manager)

        def time_cb(from_idx: int, to_idx: int) -> int:
            return int(time_mat[manager.IndexToNode(from_idx)][manager.IndexToNode(to_idx)])

        transit_idx = routing.RegisterTransitCallback(time_cb)
        routing.SetArcCostEvaluatorOfAllVehicles(transit_idx)
        routing.AddDimension(transit_idx, 30, 360, True, "Time")
        time_dim = routing.GetDimensionOrDie("Time")

        for idx_task, t in enumerate(filtered_kept):
            p_node = 1 + idx_task * 2
            d_node = 2 + idx_task * 2
            p_index = manager.NodeToIndex(p_node)
            d_index = manager.NodeToIndex(d_node)
            routing.AddPickupAndDelivery(p_index, d_index)
            routing.solver().Add(routing.VehicleVar(p_index) == routing.VehicleVar(d_index))
            routing.solver().Add(time_dim.CumulVar(p_index) <= time_dim.CumulVar(d_index))
            time_dim.CumulVar(d_index).SetRange(0, max(10, t.expiry_minutes_from_now))

        search_params = pywrapcp.DefaultRoutingSearchParameters()
        search_params.first_solution_strategy = (
            routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
        )
        search_params.time_limit.seconds = 2
        solution = routing.SolveWithParameters(search_params)

        if solution is not None:
            stops: list[RouteStop] = []
            index = routing.Start(0)
            prev_node = 0
            total_dist = 0.0
            step = 1
            while not routing.IsEnd(index):
                node = manager.IndexToNode(index)
                if node != 0:
                    action, task = node_meta[node - 1]
                    eta_val = int(solution.Value(time_dim.CumulVar(index)))
                    total_dist += dist_mat[prev_node][node]
                    stops.append(
                        RouteStop(
                            step_order=step,
                            action=action,
                            task_id=task.task_id,
                            label=nodes[node].label,
                            eta_from_start_minutes=eta_val,
                            lat=nodes[node].lat,
                            lng=nodes[node].lng,
                        )
                    )
                    step += 1
                    prev_node = node
                index = solution.Value(routing.NextVar(index))

            total_eta = stops[-1].eta_from_start_minutes if stops else 0
            return MultiPickupRouteResult(
                feasible=True,
                solver="ortools",
                total_eta_minutes=total_eta,
                total_distance_km=round(total_dist, 2),
                stops=stops,
                unassigned_task_ids=dropped_ids,
                eta_source="estimated_haversine",
            )
    except Exception as exc:
        logger.warning("OR-Tools solver failed or unavailable (%s); falling back to greedy heuristic.", exc)

    # Greedy nearest-feasible fallback: tightest expiry first, pickup all then drop all
    ordered = sorted(filtered_kept, key=lambda x: x.expiry_minutes_from_now)
    stops_fb: list[RouteStop] = []
    cur = start
    elapsed = 0
    total_dist_fb = 0.0
    step_fb = 1
    feasible_tasks: list[PickupDropTask] = []

    for t in ordered:
        est = estimated_travel(cur, t.pickup)
        if elapsed + est.eta_minutes < t.expiry_minutes_from_now:
            elapsed += est.eta_minutes
            total_dist_fb += est.distance_km
            stops_fb.append(
                RouteStop(
                    step_order=step_fb,
                    action="PICKUP",
                    task_id=t.task_id,
                    label=t.pickup.label,
                    eta_from_start_minutes=elapsed,
                    lat=t.pickup.lat,
                    lng=t.pickup.lng,
                )
            )
            cur = t.pickup
            step_fb += 1
            feasible_tasks.append(t)
        else:
            dropped_ids.append(t.task_id)

    for t in feasible_tasks:
        est = estimated_travel(cur, t.drop)
        if elapsed + est.eta_minutes <= t.expiry_minutes_from_now:
            elapsed += est.eta_minutes
            total_dist_fb += est.distance_km
            stops_fb.append(
                RouteStop(
                    step_order=step_fb,
                    action="DROP",
                    task_id=t.task_id,
                    label=t.drop.label,
                    eta_from_start_minutes=elapsed,
                    lat=t.drop.lat,
                    lng=t.drop.lng,
                )
            )
            cur = t.drop
            step_fb += 1
        else:
            dropped_ids.append(t.task_id)

    return MultiPickupRouteResult(
        feasible=len(feasible_tasks) > 0 and len(dropped_ids) == 0,
        solver="greedy_fallback",
        total_eta_minutes=elapsed,
        total_distance_km=round(total_dist_fb, 2),
        stops=stops_fb,
        unassigned_task_ids=dropped_ids,
        eta_source="estimated_haversine",
    )
