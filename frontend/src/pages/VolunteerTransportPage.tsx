import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Clock, Truck, XCircle } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  acceptServerJob,
  cancelServerJob,
  fetchServerJobs,
  fetchVolunteerProfile,
  pickupServerJob,
  toggleServerVolunteerShift,
  type ServerJobItem,
  type VolunteerProfileInfo,
} from "../lib/api";

export function VolunteerTransportPage() {
  const {
    activeRole,
    activeOrgId,
    jobs,
    transports,
    acceptJobOffer,
    cancelJobOfferAndReplan,
    toggleVolunteerShift,
  } = useAnnaSetu();
  const [serverJobs, setServerJobs] = useState<ServerJobItem[]>([]);
  const [volProfile, setVolProfile] = useState<VolunteerProfileInfo | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [cancelNotes, setCancelNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadVolunteerLive = useCallback(async () => {
    try {
      const [jList, prof] = await Promise.all([fetchServerJobs(), fetchVolunteerProfile()]);
      setServerJobs(jList);
      setVolProfile(prof);
    } catch {
      // Optional offline fallback
    }
  }, []);

  useEffect(() => {
    void loadVolunteerLive();
  }, [loadVolunteerLive]);

  const scopedJobs =
    activeRole === "admin" || !activeOrgId
      ? jobs
      : jobs.filter((j) => j.driverId === activeOrgId);
  const scopedTransports =
    activeRole === "admin" || !activeOrgId
      ? transports
      : transports.filter((t) => t.id === activeOrgId);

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

          {serverJobs.length === 0 && scopedJobs.length === 0 ? (
            <p className="rounded-xl bg-stone-50 p-4 text-xs text-stone-600">
              No active dispatch jobs assigned to you yet.
            </p>
          ) : (
            <div className="space-y-3">
              {serverJobs.map((sj) => (
                <article
                  key={sj.id}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm text-stone-900">
                      {sj.batch_code} · {sj.food_name} ({sj.allocated_portions} portions)
                    </strong>
                    <StatusPill status={sj.status as "OFFERED"} />
                  </div>
                  <p className="text-stone-700">
                    <strong>Route:</strong> {sj.pickup_label} → {sj.drop_label} ·{" "}
                    <strong>{sj.distance_km} km</strong> · ETA ~{sj.eta_minutes} min
                  </p>
                  {(sj.status === "OFFERED" || sj.status === "ACCEPTED") && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {sj.status === "OFFERED" && (
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              await acceptServerJob(sj.id);
                              setFeedback(`Accepted server job ${sj.id}.`);
                              await loadVolunteerLive();
                            })();
                          }}
                          className="min-h-[40px] rounded-xl bg-brand-800 px-3 font-bold text-white"
                        >
                          Accept Offer
                        </button>
                      )}
                      {sj.status === "ACCEPTED" && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={otpInputs[sj.id] ?? ""}
                            onChange={(e) => setOtpInputs((p) => ({ ...p, [sj.id]: e.target.value }))}
                            placeholder="Pickup OTP"
                            className="min-h-[40px] w-28 rounded-xl border border-stone-300 bg-white px-2.5"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                try {
                                  await pickupServerJob(sj.id, otpInputs[sj.id] ?? "", sj.allocated_portions);
                                  setFeedback("Pickup OTP verified on server.");
                                  await loadVolunteerLive();
                                } catch (err) {
                                  setFeedback(err instanceof Error ? err.message : "OTP error.");
                                }
                              })();
                            }}
                            className="min-h-[40px] rounded-xl bg-emerald-800 px-3 font-bold text-white"
                          >
                            Verify Pickup OTP
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            const res = await cancelServerJob(sj.id, cancelNotes[sj.id] || "Vehicle unavailable");
                            setFeedback(`Cancelled server job (replanned=${String(res.replanned)}).`);
                            await loadVolunteerLive();
                          })();
                        }}
                        className="min-h-[40px] rounded-xl border border-red-300 bg-red-50 px-3 font-bold text-red-900"
                      >
                        Cancel &amp; Replan
                      </button>
                    </div>
                  )}
                </article>
              ))}
              {scopedJobs.map((job) => (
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
              Volunteer Shifts, Training &amp; Service-Hour Certificate
            </h2>
          </div>

          {volProfile && (
            <div className="rounded-xl border border-brand-700/20 bg-brand-50/60 p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-stone-950">
                  {volProfile.full_name} · {volProfile.milestone_badge}
                </strong>
                <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-brand-900 border border-brand-200">
                  {volProfile.shift_active ? "SERVER SHIFT ON" : "SERVER SHIFT OFF"}
                </span>
              </div>
              <p className="text-stone-700">
                {volProfile.vehicle_type} · Confirmed Deliveries:{" "}
                <strong>{volProfile.delivered_jobs_count}</strong> · Confirmed Portions:{" "}
                <strong>{volProfile.confirmed_portions_delivered}</strong> · Verified Service Hours:{" "}
                <strong>{volProfile.service_hours} hrs</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    try {
                      await toggleServerVolunteerShift();
                      await loadVolunteerLive();
                    } catch (err) {
                      setFeedback(err instanceof Error ? err.message : "Shift toggle failed.");
                    }
                  })();
                }}
                className="min-h-[40px] rounded-xl border border-stone-300 bg-white px-4 font-bold text-stone-800 hover:bg-stone-100"
              >
                {volProfile.shift_active ? "End Server Shift" : "Start Server Shift"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {scopedTransports.map((t) => (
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
