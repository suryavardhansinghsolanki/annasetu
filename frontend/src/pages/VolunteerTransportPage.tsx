import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Clock, Truck, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Card, Confirm, Stat, Toast, EmptyState, Skeleton } from "../components/ui";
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
    locale,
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

  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const loadVolunteerLive = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [jList, prof] = await Promise.all([fetchServerJobs(), fetchVolunteerProfile()]);
      setServerJobs(jList);
      setVolProfile(prof);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVolunteerLive();
  }, [loadVolunteerLive]);

  const scopedJobs =
    activeRole === "admin" || !activeOrgId ? jobs : jobs.filter((j) => j.driverId === activeOrgId);
  const scopedTransports =
    activeRole === "admin" || !activeOrgId ? transports : transports.filter((t) => t.id === activeOrgId);

  return (
    <>
      <SeoHead
        title="Volunteer & Transport Dispatch — AnnaSetu"
        description="View transport job offers with distance and compensation, accept or cancel with instant replan, and manage volunteer shifts."
        path="/volunteer"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head row">
          <div>
            <h1>{locale === "hi" ? "परिवहन और डिलीवरी" : "Transport Job Offers & Replanning"}</h1>
            <p>
              {locale === "hi"
                ? "अपनी शिफ्ट और डिलीवरी देखें।"
                : "Manage your shift and confirm each pickup along the route."}
            </p>
          </div>
          <div className="actions">
            <Link to="/routes" className="btn secondary">
              View route
            </Link>
            <Link to="/passport" className="btn primary">
              Handover
            </Link>
          </div>
        </div>
        {failed && (
          <Toast tone="warning">
            Could not refresh server data. Local records are shown below.{" "}
            <button className="underline" onClick={() => void loadVolunteerLive()}>
              Retry
            </button>
          </Toast>
        )}
        {feedback && (
          <Toast
            tone={/error|failed|invalid|expired/i.test(feedback) ? "danger" : "success"}
            onClose={() => setFeedback(null)}
          >
            {feedback}
          </Toast>
        )}
        {loading ? (
          <Skeleton />
        ) : (
          <div className="stats">
            <Stat
              label="Offers"
              icon={Truck}
              value={[...serverJobs, ...scopedJobs].filter((j) => j.status === "OFFERED").length}
            />
            <Stat
              label="Completed trips"
              icon={CheckCircle2}
              tone="info"
              value={
                volProfile?.delivered_jobs_count ??
                scopedTransports.reduce((n, t) => n + t.completedDeliveries, 0)
              }
            />
            <Stat
              label="Service hours"
              icon={Clock}
              tone="warning"
              value={
                volProfile?.service_hours ??
                (scopedTransports.reduce((n, t) => n + t.serviceMinutes, 0) / 60).toFixed(1)
              }
            />
          </div>
        )}
        <Card className="stack">
          <h2>{locale === "hi" ? "डिलीवरी सूची" : "Delivery queue"}</h2>
          {serverJobs.length === 0 && scopedJobs.length === 0 ? (
            <EmptyState icon={Truck} title="No assigned trips">
              Start a shift to receive offers. Pickups and delivery details will appear here.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {serverJobs.map((sj) => (
                <article
                  key={sj.id}
                  className="rounded-xl border border-soft tint-success p-4 text-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-sm">
                      {sj.batch_code} · {sj.food_name} ({sj.allocated_portions} portions)
                    </strong>
                    <StatusPill status={sj.status as "OFFERED"} />
                  </div>
                  <p>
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
                            })().catch((err) =>
                              setFeedback(
                                err instanceof Error ? err.message : "Could not complete the action.",
                              ),
                            );
                          }}
                          className="min-h-[40px] rounded-xl action-fill px-3 font-bold text-white"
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
                            aria-label="Pickup OTP"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            placeholder="Pickup OTP"
                            className="min-h-[40px] w-28 rounded-xl border border-soft paper px-2.5"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                try {
                                  await pickupServerJob(
                                    sj.id,
                                    otpInputs[sj.id] ?? "",
                                    sj.allocated_portions,
                                  );
                                  setFeedback("Pickup OTP verified on server.");
                                  await loadVolunteerLive();
                                } catch (err) {
                                  setFeedback(err instanceof Error ? err.message : "OTP error.");
                                }
                              })().catch((err) =>
                                setFeedback(
                                  err instanceof Error ? err.message : "Could not complete the action.",
                                ),
                              );
                            }}
                            className="min-h-[40px] rounded-xl action-fill px-3 font-bold text-white"
                          >
                            Verify Pickup OTP
                          </button>
                        </div>
                      )}
                      <Confirm
                        variant="danger"
                        title="Cancel this trip?"
                        detail="This releases the job for replanning."

                        onConfirm={() => {
                          void (async () => {
                            const res = await cancelServerJob(
                              sj.id,
                              cancelNotes[sj.id] || "Vehicle unavailable",
                            );
                            setFeedback(`Cancelled server job (replanned=${String(res.replanned)}).`);
                            await loadVolunteerLive();
                          })().catch((err) =>
                            setFeedback(
                              err instanceof Error ? err.message : "Could not complete the action.",
                            ),
                          );
                        }}
                      >
                        Cancel &amp; Replan
                      </Confirm>
                    </div>
                  )}
                </article>
              ))}
              {scopedJobs.map((job) => (
                <article
                  key={job.id}
                  className="rounded-xl border border-soft tint p-4 text-xs space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm">{job.driverName}</strong>
                      <span className="ml-2 font-mono subdued">({job.mode})</span>
                    </div>
                    <StatusPill status={job.status} />
                  </div>

                  <p>
                    <strong>Route:</strong> {job.pickupLocation.label} → {job.dropLocation.label} ·{" "}
                    <strong>{job.distanceKm} km</strong> · ETA ~{job.etaMinutes} min ·{" "}
                    <strong>Est. Payout:</strong> ₹{(job.estimatedCostPaise / 100).toFixed(2)}{" "}
                    (simulated)
                  </p>

                  {job.cancellationReason && (
                    <p className="color-danger">Cancellation reason: {job.cancellationReason}</p>
                  )}

                  {(job.status === "OFFERED" || job.status === "ACCEPTED") && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {job.status === "OFFERED" && (
                        <button
                          type="button"
                          onClick={() => {
                            acceptJobOffer(job.id);
                            setFeedback(
                              `Accepted job ${job.id}. Proceed to Passport page for OTP pickup.`,
                            );
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl action-fill px-4 font-bold text-white"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Accept Offer</span>
                        </button>
                      )}

                      <input
                        type="text"
                        value={cancelNotes[job.id] ?? ""}
                        onChange={(e) => setCancelNotes((p) => ({ ...p, [job.id]: e.target.value }))}
                        aria-label="Reason for cancelling"
                        placeholder="Reason if cancelling"
                        className="min-h-[44px] min-w-[180px] flex-1 rounded-xl border border-soft paper px-3"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = cancelJobOfferAndReplan(
                            job.id,
                            cancelNotes[job.id] || "Vehicle unavailable",
                          );
                          setFeedback(res.message);
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-soft tint-danger px-3.5 font-bold color-danger"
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
        </Card>

        <Card className="stack">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 color-success" aria-hidden="true" />
            <h2>Shifts, training & milestones</h2>
          </div>

          {volProfile && (
            <div className="rounded-xl border border-soft tint-success p-4 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm">
                  {volProfile.full_name} · {volProfile.milestone_badge}
                </strong>
                <span className="rounded-full paper px-2.5 py-0.5 font-bold color-success border border-soft">
                  {volProfile.shift_active ? "On shift" : "Off shift"}
                </span>
              </div>
              <p>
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
                      setFeedback("Your shift status has been updated.");
                      await loadVolunteerLive();
                    } catch (err) {
                      setFeedback(err instanceof Error ? err.message : "Shift toggle failed.");
                    }
                  })().catch((err) =>
                    setFeedback(err instanceof Error ? err.message : "Could not complete the action."),
                  );
                }}
                className="min-h-[40px] rounded-xl border border-soft paper px-4 font-bold"
              >
                {volProfile.shift_active ? "End Server Shift" : "Start Server Shift"}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {scopedTransports.map((t) => (
              <div key={t.id} className="rounded-xl border border-soft tint p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <strong>{t.name}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold ${
                      t.shiftActive ? "success" : "neutral"
                    }`}
                  >
                    {t.shiftActive ? "SHIFT ON" : "OFF SHIFT"}
                  </span>
                </div>
                <p className="subdued">
                  {t.vehicleType} · Max {t.maxPortions} portions
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 color-success" aria-hidden="true" />
                  <span>
                    Confirmed deliveries: <strong>{t.completedDeliveries}</strong> ·{" "}
                    <strong>{(t.serviceMinutes / 60).toFixed(1)} hrs</strong>
                  </span>
                </p>
                <p className="text-xs color-success font-semibold">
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
                  className="min-h-[40px] w-full rounded-xl border border-soft paper font-bold"
                >
                  {t.shiftActive ? "End Opt-In Shift" : "Start Opt-In Shift"}
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
