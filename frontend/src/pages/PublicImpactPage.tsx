import { useState } from "react";
import { BarChart3, CheckCircle2, Info, ShieldAlert } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function PublicImpactPage() {
  const { batches, allocations, jobs } = useAnnaSetu();
  const [kgPerMeal, setKgPerMeal] = useState(0.35);
  const [co2ePerKg, setCo2ePerKg] = useState(2.5);

  const offeredPortions = batches.reduce((s, b) => s + b.totalPortions, 0);
  const allocatedPortions = allocations.reduce((s, a) => s + a.allocatedPortions, 0);
  const pickedUpPortions = jobs
    .filter((j) => j.status === "PICKED_UP" || j.status === "DELIVERED")
    .reduce((s, j) => {
      const alloc = allocations.find((a) => a.id === j.allocationId);
      return s + (alloc?.allocatedPortions ?? 0);
    }, 0);
  const confirmedDeliveredPortions = allocations
    .filter((a) => a.status === "DELIVERED")
    .reduce((s, a) => s + a.deliveredPortions, 0);

  const rejectedCount = batches.filter((b) => b.status === "REJECTED").length;
  const recalledCount = batches.filter((b) => b.status === "RECALLED").length;
  const kgPrevented = Number((confirmedDeliveredPortions * kgPerMeal).toFixed(1));
  const co2eAvoided = Number((kgPrevented * co2ePerKg).toFixed(1));

  return (
    <>
      <SeoHead
        title="Public Impact Ledger — AnnaSetu"
        description="Aggregate verified meal deliveries, food waste prevented, and safety rejections. Beneficiary addresses and personal details are strictly redacted."
        path="/impact"
        indexable={true}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h1 className="text-xl font-bold text-stone-950">
                Public Aggregate Impact Dashboard
              </h1>
            </div>
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
              Beneficiary PII Redacted · Aggregate Only
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-600">
            Meals saved counts <strong>only confirmed, receiver-acknowledged deliveries</strong>. Offered, allocated, picked up, and confirmed distributed are reported separately.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <span className="text-xs font-medium text-stone-600">Offered Portions</span>
              <p className="mt-1 text-2xl font-extrabold text-stone-900">{offeredPortions}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <span className="text-xs font-medium text-stone-600">Allocated Portions</span>
              <p className="mt-1 text-2xl font-extrabold text-sky-800">{allocatedPortions}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
              <span className="text-xs font-medium text-stone-600">Picked Up Portions</span>
              <p className="mt-1 text-2xl font-extrabold text-indigo-800">{pickedUpPortions}</p>
            </div>
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
              <span className="flex items-center gap-1 text-xs font-bold text-emerald-900">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Meals Saved (Confirmed)
              </span>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                {confirmedDeliveredPortions}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <span className="text-xs font-medium text-stone-600">Food Waste Prevented</span>
              <p className="mt-1 text-xl font-bold text-stone-900">{kgPrevented} kg</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-white p-4">
              <span className="text-xs font-medium text-stone-600">CO₂e Avoided (Estimated)</span>
              <p className="mt-1 text-xl font-bold text-stone-900">{co2eAvoided} kg CO₂e</p>
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <span className="flex items-center gap-1 text-xs font-semibold text-red-900">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Safety Blocks / Recalls
              </span>
              <p className="mt-1 text-xl font-bold text-red-900">
                {rejectedCount} rejected · {recalledCount} recalled
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-brand-800" aria-hidden="true" />
            <h2 className="text-sm font-bold text-stone-900">
              Configurable Conversion Assumptions (Transparent Methodology)
            </h2>
          </div>
          <p className="mt-1 text-xs text-stone-600">
            Kg and CO₂e are calculated exclusively from confirmed delivered meals using configurable pilot assumptions (to be calibrated with real Jaipur weighing &amp; published emission factors before external reporting).
          </p>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-stone-700">
              Average kg per meal (default 0.35 kg)
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="2"
                value={kgPerMeal}
                onChange={(e) => setKgPerMeal(Number(e.target.value) || 0.35)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>
            <label className="text-xs font-semibold text-stone-700">
              Emission factor kg CO₂e / kg food (default 2.5)
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="10"
                value={co2ePerKg}
                onChange={(e) => setCo2ePerKg(Number(e.target.value) || 2.5)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </label>
          </div>
        </section>
      </div>
    </>
  );
}
