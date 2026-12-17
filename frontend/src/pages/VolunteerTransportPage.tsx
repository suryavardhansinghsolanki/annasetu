import { useState } from "react";
import { Award, CheckCircle2, Clock, Truck, XCircle } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function VolunteerTransportPage() {
  const {
    jobs,
    transports,
    acceptJobOffer,
    cancelJobOfferAndReplan,
    toggleVolunteerShift,
  } = useAnnaSetu();
  const [cancelNotes, setCancelNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <>
      <SeoHead
        title="Volunteer & Transport Dispatch — AnnaSetu"
        description="View transport job offers with distance and compensation, accept or cancel with instant replan, and manage volunteer shifts."
        path="/volunteer"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-xl font-bold text-stone-950">Transport Job Offers &amp; Replanning</h1>
          </div>

          {feedback && (
            <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-950">
              {feedback}
            </p>
          )}

          {jobs.length === 0 ? (
            <p className="rounded-xl bg-stone-50 p-4 text-xs text-stone-600">
              No active dispatch jobs yet. Run Smart Matching on an eligible batch first.
            </p>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <article
                  key={job.id}
                  className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-stone-900">{job.driverName}</strong>
                      <span className="ml-2 font-mono text-stone-500">({job.mode})</span>
                    </div>
                    <StatusPill status={job.status} />
                  </div>

                  <p className="text-stone-700">
                    <strong>Route:</strong> {job.pickupLocation.label} → {job.dropLocation.label} ·{" "}
                    <strong>{job.distanceKm} km</strong> · ETA ~{job.etaMinutes} min ·{" "}
                    <strong>Est. Payout:</strong> ₹{(job.estimatedCostPaise / 100).toFixed(2)} (simulated)
                  </p>

                  {job.cancellationReason && (
                    <p className="text-red-800">Cancellation reason: {job.cancellationReason}</p>
                  )}

                  {(job.status === "OFFERED" || job.status === "ACCEPTED") && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {job.status === "OFFERED" && (
                        <button
                          type="button"
                          onClick={() => {
                            acceptJobOffer(job.id);
                            setFeedback(`Accepted job ${job.id}. Proceed to Passport page for OTP pickup.`);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-800 px-4 font-bold text-white"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Accept Offer</span>
                        </button>
                      )}

                      <input
                        type="text"
                        value={cancelNotes[job.id] ?? ""}
                        onChange={(e) =>
                          setCancelNotes((p) => ({ ...p, [job.id]: e.target.value }))
                        }
                        placeholder="Reason if cancelling..."
                        className="min-h-[44px] min-w-[180px] flex-1 rounded-xl border border-stone-300 bg-white px-3"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = cancelJobOfferAndReplan(
                            job.id,
                            cancelNotes[job.id] || "Vehicle unavailable"
                          );
                          setFeedback(res.message);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 font-bold text-red-900"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel &amp; Auto-Replan</span>
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h2 className="text-base font-bold text-stone-950">
              Volunteer Shifts, Training &amp; Service-Hour Milestones
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {transports.map((t) => (
              <div key={t.id} className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-stone-900">{t.name}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold ${
                      t.shiftActive
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-stone-200 text-stone-700"
                    }`}
                  >
                    {t.shiftActive ? "SHIFT ON" : "OFF SHIFT"}
                  </span>
                </div>
                <p className="text-stone-600">{t.vehicleType} · Max {t.maxPortions} portions</p>
                <p className="flex items-center gap-1.5 text-stone-700">
                  <Clock className="h-3.5 w-3.5 text-brand-800" aria-hidden="true" />
                  <span>
                    Confirmed deliveries: <strong>{t.completedDeliveries}</strong> ·{" "}
                    <strong>{(t.serviceMinutes / 60).toFixed(1)} hrs</strong>
                  </span>
                </p>
                <p className="text-[11px] text-emerald-900 font-semibold">
                  {t.trainingCompleted ? "Food-handling briefing completed" : "Training pending"} ·{" "}
                  {t.completedDeliveries >= 25
                    ? "Milestone: 25+ Rescues"
                    : t.completedDeliveries >= 10
                      ? "Milestone: 10+ Rescues"
                      : "First Rescue Starter"}
                </p>
                <button
                  type="button"
                  onClick={() => toggleVolunteerShift(t.id)}
                  className="min-h-[40px] w-full rounded-xl border border-stone-300 bg-white font-bold text-stone-800 hover:bg-stone-100"
                >
                  {t.shiftActive ? "End Opt-In Shift" : "Start Opt-In Shift"}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
