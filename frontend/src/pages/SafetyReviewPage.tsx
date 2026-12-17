import { useCallback, useEffect, useState } from "react";
import { AlertOctagon, CheckCircle2, ShieldAlert, Thermometer, XCircle } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { SpoilageTimerBadge } from "../components/SpoilageTimerBadge";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  addServerCheckpoint,
  fetchSafetyRulesReadOnly,
  fetchServerDonations,
  recallServerDonation,
  reviewServerDonation,
  type ServerDonationItem,
} from "../lib/api";
import type { FoodCategory } from "../types/annasetu";

export function SafetyReviewPage() {
  const {
    batches,
    safetyRules,
    reviewDonationBatch,
    recallDonationBatch,
    addTemperatureCheckpoint,
  } = useAnnaSetu();
  const [serverDonations, setServerDonations] = useState<ServerDonationItem[]>([]);
  const [ruleVersionNotice, setRuleVersionNotice] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [tempInputs, setTempInputs] = useState<Record<string, string>>({});

  const loadSafetyLive = useCallback(async () => {
    try {
      const [donList, ruleInfo] = await Promise.all([
        fetchServerDonations(),
        fetchSafetyRulesReadOnly(),
      ]);
      setServerDonations(donList);
      setRuleVersionNotice(`${ruleInfo.version}: ${ruleInfo.notice}`);
    } catch {
      // Optional offline fallback
    }
  }, []);

  useEffect(() => {
    void loadSafetyLive();
  }, [loadSafetyLive]);

  return (
    <>
      <SeoHead
        title="Safety Reviewer Queue & Recall — AnnaSetu"
        description="Fail-closed safety reviewer approval queue, FSSAI pilot rules, manual temperature checkpoints, and recall workflow."
        path="/safety"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Pilot Rule Notice ({ruleVersionNotice ?? safetyRules.version}):</strong> Rules below are read-only pilot/demo defaults and must be reviewed against the{" "}
          <em>FSSAI Recovery and Distribution of Surplus Food Regulations, 2019</em> and a qualified food-safety professional. Software screening never certifies safety; batches remain blocked until a Safety Reviewer approves.
        </section>

        {actionMsg && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950">
            {actionMsg}
          </p>
        )}

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-xl font-bold text-stone-950">Safety Screening &amp; Reviewer Queue</h1>
          </div>

          {serverDonations.map((sd) => {
            const hardBlocked = sd.already_served || sd.status === "REJECTED";
            return (
              <article
                key={sd.id}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-900">{sd.code}</span>
                      <h2 className="text-base font-bold text-stone-950">{sd.food_name}</h2>
                      <StatusPill status={sd.status as "SUBMITTED"} />
                    </div>
                    <p className="mt-1 text-xs text-stone-600">
                      {sd.donor_name} · {sd.total_portions} {sd.unit} · {sd.dietary} · {sd.storage_class}
                    </p>
                  </div>
                  <SpoilageTimerBadge
                    prepAtIso={sd.prep_at}
                    declaredUseByIso={sd.declared_use_by}
                    category={sd.category as FoodCategory}
                    rules={safetyRules}
                  />
                </div>
                <p className="text-xs text-stone-700">
                  <strong>Screening ({sd.screening.decision}):</strong> {sd.screening.reason_summary}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={notes[sd.id] ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [sd.id]: e.target.value }))}
                    placeholder="Reviewer decision or recall note..."
                    className="min-h-[40px] min-w-[200px] flex-1 rounded-xl border border-stone-300 bg-white px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={hardBlocked}
                    onClick={() => {
                      void (async () => {
                        await reviewServerDonation(sd.id, "APPROVE", notes[sd.id] || "Verified");
                        setActionMsg(`Approved ${sd.code} on server.`);
                        await loadSafetyLive();
                      })();
                    }}
                    className="min-h-[40px] rounded-xl bg-brand-800 px-3 text-xs font-bold text-white disabled:bg-stone-300"
                  >
                    Approve Batch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        await reviewServerDonation(sd.id, "REJECT", notes[sd.id] || "Rejected");
                        setActionMsg(`Rejected ${sd.code} on server.`);
                        await loadSafetyLive();
                      })();
                    }}
                    className="min-h-[40px] rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        await recallServerDonation(sd.id, notes[sd.id] || "Safety recall triggered");
                        setActionMsg(`Recalled ${sd.code} and froze uncollected allocations.`);
                        await loadSafetyLive();
                      })();
                    }}
                    className="min-h-[40px] rounded-xl bg-red-700 px-3 text-xs font-bold text-white"
                  >
                    Recall
                  </button>
                  <input
                    type="number"
                    step="0.5"
                    value={tempInputs[sd.id] ?? ""}
                    onChange={(e) => setTempInputs((p) => ({ ...p, [sd.id]: e.target.value }))}
                    placeholder="Temp °C"
                    className="min-h-[40px] w-24 rounded-xl border border-stone-300 bg-white px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = Number(tempInputs[sd.id]);
                      if (!Number.isNaN(v)) {
                        void (async () => {
                          await addServerCheckpoint(sd.id, "PICKUP", v, notes[sd.id] || "Safety reading");
                          setActionMsg(`Logged ${v}°C checkpoint on ${sd.code}.`);
                        })();
                      }
                    }}
                    className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-800"
                  >
                    Log Temp
                  </button>
                </div>
              </article>
            );
          })}

          {batches.map((b) => {
            const hardBlocked =
              b.alreadyServedToCustomers ||
              b.screening.reasonCodes.includes("SAFE_WINDOW_EXPIRED") ||
              b.screening.reasonCodes.includes("ALREADY_SERVED_OR_PLATED");

            return (
              <article
                key={b.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-900">{b.code}</span>
                      <h2 className="text-base font-bold text-stone-950">{b.foodName}</h2>
                      <StatusPill status={b.status} />
                    </div>
                    <p className="mt-1 text-xs text-stone-600">
                      {b.donorName} · {b.totalPortions} {b.unit} · {b.dietary} · {b.storageClass}
                    </p>
                  </div>
                  <SpoilageTimerBadge
                    prepAtIso={b.prepAtIso}
                    declaredUseByIso={b.declaredUseByIso}
                    category={b.category}
                    rules={safetyRules}
                  />
                </div>

                <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs space-y-1">
                  <p>
                    <strong>Engine Verdict:</strong> {b.screening.decision} ({b.screening.reasonCodes.join(", ")})
                  </p>
                  <p className="text-stone-700">
                    <strong>Why / Next Step:</strong> {b.screening.reasonSummary} {b.screening.blockedActionHint}
                  </p>
                  <p className="text-stone-600">
                    <strong>Who must act:</strong> {b.screening.whoMustAct}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={notes[b.id] ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [b.id]: e.target.value }))}
                    placeholder="Reviewer decision or recall note..."
                    className="min-h-[44px] min-w-[220px] flex-1 rounded-xl border border-stone-300 px-3 text-xs"
                  />

                  <button
                    type="button"
                    disabled={hardBlocked}
                    onClick={() =>
                      reviewDonationBatch(
                        b.id,
                        "APPROVE",
                        notes[b.id] || "Safety checks verified by reviewer."
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-800 px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:bg-stone-300"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Approve for Matching</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      reviewDonationBatch(
                        b.id,
                        "HOLD",
                        notes[b.id] || "Held pending additional evidence."
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3 text-xs font-bold text-amber-950"
                  >
                    <span>Hold</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      reviewDonationBatch(
                        b.id,
                        "REJECT",
                        notes[b.id] || "Rejected by safety reviewer."
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Reject</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      recallDonationBatch(
                        b.id,
                        notes[b.id] || "Safety Lead triggered emergency batch recall."
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-700 px-3 text-xs font-bold text-white hover:bg-red-800"
                  >
                    <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                    <span>Trigger Recall</span>
                  </button>
                </div>

                {/* Manual Cold-Chain Temperature Checkpoint */}
                <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                  <Thermometer className="h-4 w-4 text-stone-600" aria-hidden="true" />
                  <input
                    type="number"
                    step="0.5"
                    value={tempInputs[b.id] ?? ""}
                    onChange={(e) => setTempInputs((p) => ({ ...p, [b.id]: e.target.value }))}
                    placeholder="Manual temp °C"
                    className="min-h-[40px] w-36 rounded-lg border border-stone-300 px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(tempInputs[b.id]);
                      if (!Number.isNaN(val)) {
                        addTemperatureCheckpoint(b.id, "PICKUP", val, "Manual reviewer checkpoint");
                        setTempInputs((p) => ({ ...p, [b.id]: "" }));
                      }
                    }}
                    className="min-h-[40px] rounded-lg border border-stone-300 bg-stone-50 px-3 text-xs font-semibold text-stone-800"
                  >
                    Log Manual Reading
                  </button>
                  <span className="text-[11px] text-stone-500">
                    Checkpoints logged: {b.checkpoints.length} (manual entries; not continuous sensors)
                  </span>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </>
  );
}
