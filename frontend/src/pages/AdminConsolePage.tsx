import { ShieldCheck, Sliders, UserCheck } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function AdminConsolePage() {
  const {
    organisations,
    safetyRules,
    matchingWeights,
    auditEvents,
    verifyOrganisation,
    updateSafetyRules,
    updateMatchingWeights,
  } = useAnnaSetu();

  return (
    <>
      <SeoHead
        title="Admin Console, Rule Editor & Audit Trail — AnnaSetu"
        description="Verify or suspend organisations, configure pilot safety rules and matching weights, and inspect append-only audit logs."
        path="/admin"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-xl font-bold text-stone-950">
              Organisation Verification &amp; Suspension Queue
            </h1>
          </div>

          <div className="space-y-2.5 text-xs">
            {organisations.map((org) => (
              <div
                key={org.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5"
              >
                <div>
                  <strong className="text-sm text-stone-900">{org.name}</strong>
                  <p className="text-stone-600">
                    Role: {org.role} · License: {org.licenseRef ?? "None"} · Violations:{" "}
                    {org.violationsCount}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={org.verificationStatus} />
                  <button
                    type="button"
                    onClick={() => verifyOrganisation(org.id, "VERIFIED")}
                    className="min-h-[38px] rounded-lg bg-brand-800 px-3 font-bold text-white"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => verifyOrganisation(org.id, "SUSPENDED")}
                    className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-3 font-bold text-red-900"
                  >
                    Suspend
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-base font-bold text-stone-950">
                Configurable Safety Rules ({safetyRules.version})
              </h2>
            </div>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-950">
              Labelled pilot/demo defaults — review against FSSAI Recovery and Distribution of Surplus Food Regulations, 2019 and a qualified food-safety professional.
            </p>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="font-semibold text-stone-700">
                Cooked Staples Window (min)
                <input
                  type="number"
                  value={safetyRules.categoryWindowsMinutes.COOKED_STAPLES}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      categoryWindowsMinutes: {
                        ...safetyRules.categoryWindowsMinutes,
                        COOKED_STAPLES: Number(e.target.value) || 240,
                      },
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                High-Risk Cooked Window (min)
                <input
                  type="number"
                  value={safetyRules.categoryWindowsMinutes.HIGH_RISK_COOKED}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      categoryWindowsMinutes: {
                        ...safetyRules.categoryWindowsMinutes,
                        HIGH_RISK_COOKED: Number(e.target.value) || 120,
                      },
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                Min Logistics Buffer (min)
                <input
                  type="number"
                  value={safetyRules.minLogisticsBufferMinutes}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      minLogisticsBufferMinutes: Number(e.target.value) || 25,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>

              <label className="font-semibold text-stone-700">
                Anomaly Multiplier (x max)
                <input
                  type="number"
                  step="0.5"
                  value={safetyRules.quantityAnomalyMultiplier}
                  onChange={(e) =>
                    updateSafetyRules({
                      ...safetyRules,
                      quantityAnomalyMultiplier: Number(e.target.value) || 2,
                    })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-base font-bold text-stone-950">
                Matching Score Weights (Never Bypass Hard Filters)
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              {(
                [
                  ["deadlineSlack", "Deadline Slack"],
                  ["demandFit", "Demand Fit"],
                  ["distance", "Road ETA"],
                  ["volunteerAvailability", "Volunteer Avail."],
                  ["receiverReliability", "Reliability"],
                  ["fairness", "Fairness"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="font-semibold text-stone-700">
                  {label}
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="1"
                    value={matchingWeights[key]}
                    onChange={(e) =>
                      updateMatchingWeights({
                        ...matchingWeights,
                        [key]: Number(e.target.value),
                      })
                    }
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-stone-300 px-2.5"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Append-Only Audit Trail</h2>
          <div className="mt-3 max-h-[300px] space-y-2 overflow-y-auto text-xs">
            {auditEvents.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-brand-900">{ev.action}</strong>
                  <span className="text-stone-500">
                    {new Date(ev.timestampIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </span>
                </div>
                <p className="mt-1 text-stone-800">{ev.detail}</p>
                <p className="text-[11px] text-stone-500">
                  Actor: {ev.actor} ({ev.role}) · Entity: {ev.entityType}:{ev.entityId}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
