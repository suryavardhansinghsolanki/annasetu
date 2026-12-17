import { useState } from "react";
import { AlertCircle, CheckCircle2, Play, Wallet } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function MatchingEnginePage() {
  const {
    batches,
    funds,
    lastMatchPlan,
    matchingWeights,
    planDonationMatch,
    setFundsExhaustedDemo,
  } = useAnnaSetu();

  const eligibleBatches = batches.filter((b) => b.status === "ELIGIBLE" || b.status === "PLANNED");
  const [selectedBatchId, setSelectedBatchId] = useState(eligibleBatches[0]?.id ?? batches[0]?.id ?? "");
  const [exhaustedToggle, setExhaustedToggle] = useState(false);

  const totalAvailPaise = funds.reduce((s, f) => s + f.availablePaise, 0);

  const handleToggleExhausted = () => {
    const next = !exhaustedToggle;
    setExhaustedToggle(next);
    setFundsExhaustedDemo(next);
  };

  return (
    <>
      <SeoHead
        title="Smart Matching & 500-Portion Split Engine — AnnaSetu"
        description="Constraint-first matching with hard dietary/storage filters, configurable scoring, and atomic quantity/funding reservations."
        path="/matching"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-stone-950">
                Smart Matching &amp; Atomic Allocation Engine
              </h1>
              <p className="text-xs text-stone-600">
                Weights: {(matchingWeights.deadlineSlack * 100).toFixed(0)}% deadline +{" "}
                {(matchingWeights.demandFit * 100).toFixed(0)}% demand fit +{" "}
                {(matchingWeights.distance * 100).toFixed(0)}% ETA +{" "}
                {(matchingWeights.volunteerAvailability * 100).toFixed(0)}% volunteer +{" "}
                {(matchingWeights.receiverReliability * 100).toFixed(0)}% reliability +{" "}
                {(matchingWeights.fairness * 100).toFixed(0)}% fairness
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold">
                <Wallet className="h-4 w-4 text-brand-800" aria-hidden="true" />
                Available Fund: ₹{(totalAvailPaise / 100).toFixed(2)} (Simulated)
              </span>
              <button
                type="button"
                onClick={handleToggleExhausted}
                className={`min-h-[40px] rounded-xl border px-3 text-xs font-bold ${
                  exhaustedToggle
                    ? "border-red-400 bg-red-50 text-red-900"
                    : "border-stone-300 bg-white text-stone-700"
                }`}
              >
                {exhaustedToggle ? "Restore Demo Funds" : "Simulate Zero Funds (409 Test)"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Select eligible batch to match"
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              className="min-h-[44px] min-w-[240px] flex-1 rounded-xl border border-stone-300 bg-white px-3 text-sm"
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code}: {b.foodName} ({b.remainingPortions}/{b.totalPortions} {b.unit} · {b.status})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => planDonationMatch(selectedBatchId, `plan-${selectedBatchId}-${Date.now()}`)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-800 px-5 text-sm font-bold text-white hover:bg-brand-900"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>Run Smart Match &amp; Reserve</span>
            </button>
          </div>
        </section>

        {lastMatchPlan && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
            {lastMatchPlan.feasible ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-950">
                <CheckCircle2 className="h-5 w-5 text-brand-800" aria-hidden="true" />
                <span>
                  Allocated {lastMatchPlan.totalAllocated} portions across{" "}
                  {lastMatchPlan.allocations.length} verified receivers (unallocated:{" "}
                  {lastMatchPlan.unallocatedPortions}, reserved funding: ₹
                  {(lastMatchPlan.totalReservedPaise / 100).toFixed(2)}).
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm font-bold text-red-950">
                <AlertCircle className="h-5 w-5 text-red-700" aria-hidden="true" />
                <span>
                  HTTP 409 Conflict — {lastMatchPlan.errorCode}: Safe refusal, zero reservations made, no negative balance.
                </span>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-stone-200 text-stone-600">
                  <tr>
                    <th className="py-2 pr-3">Receiver</th>
                    <th className="py-2 pr-3">Stage 1 Hard Filter</th>
                    <th className="py-2 pr-3">ETA</th>
                    <th className="py-2 pr-3">Weighted Score</th>
                    <th className="py-2">Allocated Portions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {lastMatchPlan.evaluations.map((ev) => (
                    <tr key={ev.demandId}>
                      <td className="py-2.5 pr-3 font-semibold text-stone-900">
                        {ev.receiverName}
                      </td>
                      <td className="py-2.5 pr-3">
                        {ev.passed ? (
                          <StatusPill status="ELIGIBLE" />
                        ) : (
                          <span className="text-red-800 font-medium">
                            EXCLUDED: {ev.exclusionReasons.join(", ")}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{ev.etaMinutes} min (est.)</td>
                      <td className="py-2.5 pr-3 font-mono">{ev.score.toFixed(3)}</td>
                      <td className="py-2.5 font-bold text-brand-900">{ev.allocatedPortions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
