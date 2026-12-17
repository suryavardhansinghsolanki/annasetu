import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Route, WifiOff } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { estimateCityTravelMinutes } from "../lib/engines";
import type { GeoPoint } from "../types/annasetu";

interface RouteLeg {
  from: GeoPoint;
  to: GeoPoint;
  role: string;
  loadNote: string;
  distanceKm: number;
  etaMinutes: number;
}

const MULTI_PICKUP_STOPS: Array<{
  kind: "DONOR" | "SHELTER";
  point: GeoPoint;
  detail: string;
}> = [
  {
    kind: "DONOR",
    point: { lat: 26.9154, lng: 75.8065, label: "1. Pink City Hotel (MI Road)" },
    detail: "Pickup 80 VEG meals (Hot-held, 190m left)",
  },
  {
    kind: "DONOR",
    point: { lat: 26.8691, lng: 75.7963, label: "2. Amer Banquet (Tonk Rd)" },
    detail: "Pickup 60 VEG meals (Hot-held, 145m left)",
  },
  {
    kind: "DONOR",
    point: { lat: 26.8549, lng: 75.8141, label: "3. Tech Cafeteria (JLN Marg)" },
    detail: "Pickup 35 VEG meals (Cooked staples, 210m left)",
  },
  {
    kind: "SHELTER",
    point: { lat: 26.8832, lng: 75.8035, label: "4. Drop: Community Kitchen A" },
    detail: "Deliver 100 VEG meals inside safe window",
  },
  {
    kind: "SHELTER",
    point: { lat: 26.9225, lng: 75.7999, label: "5. Drop: Uday Shelter B" },
    detail: "Deliver 75 VEG meals inside safe window",
  },
];

export function RouteMapPage() {
  const { lowDataMode } = useAnnaSetu();
  const [forceLoadInLowData, setForceLoadInLowData] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const legs: RouteLeg[] = MULTI_PICKUP_STOPS.slice(0, -1).map((stop, idx) => {
    const next = MULTI_PICKUP_STOPS[idx + 1];
    const est = estimateCityTravelMinutes(stop.point, next.point);
    return {
      from: stop.point,
      to: next.point,
      role: `${stop.kind} -> ${next.kind}`,
      loadNote: next.detail,
      distanceKm: est.distanceKm,
      etaMinutes: est.etaMinutes,
    };
  });

  const totalDistanceKm = Number(legs.reduce((s, l) => s + l.distanceKm, 0).toFixed(2));
  const totalEtaMinutes = legs.reduce((s, l) => s + l.etaMinutes, 0);

  const shouldRenderMap = !lowDataMode || forceLoadInLowData;

  useEffect(() => {
    if (!shouldRenderMap || !mapContainerRef.current) return;
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current).setView([26.895, 75.803], 12);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const coords: L.LatLngExpression[] = [];
    for (const stop of MULTI_PICKUP_STOPS) {
      const pos: L.LatLngExpression = [stop.point.lat, stop.point.lng];
      coords.push(pos);
      L.circleMarker(pos, {
        radius: 9,
        color: stop.kind === "DONOR" ? "#166534" : "#0369a1",
        fillColor: stop.kind === "DONOR" ? "#22c55e" : "#38bdf8",
        fillOpacity: 0.9,
        weight: 2,
      })
        .bindPopup(`<strong>${stop.point.label}</strong><br/>${stop.detail}`)
        .addTo(map);
    }

    L.polyline(coords, { color: "#15803d", weight: 4, dashArray: "6 6" }).addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [shouldRenderMap]);

  return (
    <>
      <SeoHead
        title="Multi-Pickup Route Map (Jaipur) — AnnaSetu"
        description="Visualize multi-pickup, multi-drop rescue loops across Jaipur donors and shelters within per-batch expiry windows."
        path="/routes"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Route className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h1 className="text-xl font-bold text-stone-950">
                Multi-Pickup, Multi-Drop Route (3 Donors → 2 Shelters)
              </h1>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">
              ETA Source: Estimated (Haversine fallback when offline)
            </span>
          </div>

          <p className="text-xs text-stone-600">
            175 total VEG meals picked up across 3 Jaipur donors and delivered to 2 shelters in one loop (~{totalDistanceKm} km · ~{totalEtaMinutes} min total). Veg &amp; non-veg remain in separate containers.
          </p>

          {!shouldRenderMap ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-8 text-center">
              <WifiOff className="h-8 w-8 text-amber-700" aria-hidden="true" />
              <p className="text-sm font-semibold text-amber-950">
                Low-Data Mode is active — OpenStreetMap tiles are paused to save mobile data.
              </p>
              <button
                type="button"
                onClick={() => setForceLoadInLowData(true)}
                className="min-h-[44px] rounded-xl bg-brand-800 px-4 text-xs font-bold text-white"
              >
                Load Map Tiles Anyway
              </button>
            </div>
          ) : (
            <div
              ref={mapContainerRef}
              className="h-[340px] w-full rounded-2xl border border-stone-200 z-10 sm:h-[420px]"
            />
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Ordered Route Stops &amp; Leg Estimates</h2>
          <ol className="mt-3 space-y-2.5 text-xs">
            {MULTI_PICKUP_STOPS.map((stop) => (
              <li
                key={stop.point.label}
                className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50 p-3"
              >
                <MapPin
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    stop.kind === "DONOR" ? "text-brand-800" : "text-sky-700"
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-stone-900">{stop.point.label}</strong>
                  <p className="text-stone-600">{stop.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
