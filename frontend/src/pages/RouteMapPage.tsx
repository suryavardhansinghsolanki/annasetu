import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin, Route, WifiOff } from "lucide-react";
import { Card, Stat, Toast } from "../components/ui";
import { Clock, Utensils } from "lucide-react";
import "./routes.css";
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
  const { locale, lowDataMode } = useAnnaSetu();
  const [tileError, setTileError] = useState(false);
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
    })
      .on("tileerror", () => setTileError(true))
      .addTo(map);

    const coords: L.LatLngExpression[] = [];
    for (const [index, stop] of MULTI_PICKUP_STOPS.entries()) {
      const pos: L.LatLngExpression = [stop.point.lat, stop.point.lng];
      coords.push(pos);
      L.marker(pos, {
        title: stop.point.label,
        icon: L.divIcon({
          className: "stop-pin " + stop.kind,
          html: String(index + 1),
          iconSize: [32, 32],
        }),
      })
        .bindPopup(`<strong>${index + 1}. ${stop.point.label}</strong><br/>${stop.detail}`)
        .addTo(map);
    }

    L.polyline(coords, { color: "#15803d", weight: 4, dashArray: "6 6" }).addTo(map);
    map.fitBounds(L.latLngBounds(coords as L.LatLngTuple[]), { padding: [38, 38] });
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(mapContainerRef.current);
    mapInstanceRef.current = map;

    return () => {
      resize.disconnect();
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

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "जयपुर मार्ग" : "Jaipur rescue route"}</h1>
          <p>3 pickups · 2 shelters · Synthetic demo route with estimated travel times</p>
        </div>
        <div className="stats">
          <Stat label="Vegetarian meals" value={175} icon={Utensils} />
          <Stat label="Distance" value={totalDistanceKm + " km"} icon={Route} tone="info" />
          <Stat label="Estimated time" value={totalEtaMinutes + " min"} icon={Clock} tone="warning" />
        </div>
        <div className="route-split">
          <Card className="stack">
            <h2>Route map</h2>
            {tileError && shouldRenderMap && (
              <Toast tone="warning">
                Some map tiles could not load. Follow the numbered stops below.
              </Toast>
            )}
            {!shouldRenderMap ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-soft tint-warning p-8 text-center">
                <WifiOff className="h-8 w-8 color-warning" aria-hidden="true" />
                <p className="text-sm font-semibold color-warning">
                  Low-Data Mode is active — OpenStreetMap tiles are paused to save mobile data.
                </p>
                <button
                  type="button"
                  onClick={() => setForceLoadInLowData(true)}
                  className="min-h-[44px] rounded-xl action-fill px-4 text-xs font-bold text-white"
                >
                  Load Map Tiles Anyway
                </button>
              </div>
            ) : (
              <div
                ref={mapContainerRef}
                aria-label="Jaipur pickup and delivery map"
                role="region"
                className="h-[340px] w-full rounded-2xl border border-soft z-10 sm:h-[420px]"
              />
            )}
          </Card>

          <Card className="stack">
            <h2>Stops in order</h2>
            <ol className="journey stops">
              {MULTI_PICKUP_STOPS.map((stop, index) => (
                <li key={stop.point.label} className="flex items-start gap-2">
                  <MapPin
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      stop.kind === "DONOR" ? "color-success" : "color-info"
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <strong>
                      {index + 1}. {stop.point.label}
                    </strong>
                    <p className="subdued">{stop.detail}</p>
                    {legs[index] && (
                      <small>
                        {legs[index].distanceKm} km · ~{legs[index].etaMinutes} min to next stop
                      </small>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
