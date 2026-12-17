import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import QRCode from "qrcode";
import { CheckCircle2, FileText, KeyRound, QrCode } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function PassportHandoverPage() {
  const { batchId } = useParams<{ batchId?: string }>();
  const {
    activeRole,
    activeOrgId,
    batches,
    allocations,
    jobs,
    passportEvents,
    verifyPickupOtp,
    verifyDeliveryQr,
  } = useAnnaSetu();

  const scopedBatches = useMemo(() => {
    if (activeRole === "admin" || activeRole === "safety_reviewer" || !activeOrgId) {
      return batches;
    }
    if (activeRole === "donor") {
      return batches.filter((b) => b.donorOrgId === activeOrgId);
    }
    if (activeRole === "receiver") {
      const myBatchIds = new Set(
        allocations.filter((a) => a.receiverOrgId === activeOrgId).map((a) => a.batchId)
      );
      return batches.filter((b) => myBatchIds.has(b.id));
    }
    if (activeRole === "volunteer") {
      const myJobBatchIds = new Set(
        jobs.filter((j) => j.driverId === activeOrgId).map((j) => j.batchId)
      );
      return batches.filter((b) => myJobBatchIds.has(b.id));
    }
    return [];
  }, [activeRole, activeOrgId, batches, allocations, jobs]);

  const [selectedBatchId, setSelectedBatchId] = useState(batchId || scopedBatches[0]?.id || "");
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [qrInputs, setQrInputs] = useState<Record<string, string>>({});
  const [deliveredQtys, setDeliveredQtys] = useState<Record<string, number>>({});
  const [residualReasons, setResidualReasons] = useState<Record<string, string>>({});
  const [handoverFeedback, setHandoverFeedback] = useState<string | null>(null);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});

  const batch = scopedBatches.find((b) => b.id === selectedBatchId) ?? scopedBatches[0];
  const batchJobs = useMemo(
    () => jobs.filter((j) => j.batchId === batch?.id && j.status !== "CANCELLED"),
    [jobs, batch?.id]
  );
  const batchEvents = useMemo(
    () => passportEvents.filter((e) => e.batchId === batch?.id),
    [passportEvents, batch?.id]
  );

  useEffect(() => {
    let cancelled = false;
    const renderQrs = async () => {
      const next: Record<string, string> = {};
      for (const job of batchJobs) {
        try {
          next[job.id] = await QRCode.toDataURL(job.deliveryQrToken, { width: 140, margin: 1 });
        } catch {
          // Ignore QR generation error in constrained test runners
        }
      }
      if (!cancelled) setQrDataUrls(next);
    };
    void renderQrs();
    return () => {
      cancelled = true;
    };
  }, [batchJobs]);

  const downloadPassportJson = () => {
    if (!batch) return;
    const payload = {
      digitalFoodPassport: batch,
      allocations: allocations.filter((a) => a.batchId === batch.id),
      jobs: batchJobs.map((j) => ({ ...j, pickupOtpDisplay: "[REDACTED]" })),
      appendOnlyTimeline: batchEvents,
      disclaimer:
        "Record supports traceability only; does not certify food safety or grant legal immunity.",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `passport-${batch.code}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <SeoHead
        title="Digital Food Passport & OTP/QR Handover — AnnaSetu"
        description="Single-use pickup OTP verification, signed delivery QR scan, partial delivery confirmation, and append-only Digital Food Passport."
        path="/passport"
        indexable={false}
      />

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h1 className="text-xl font-bold text-stone-950">
                Handover Verification &amp; Digital Food Passport
              </h1>
            </div>
            <button
              type="button"
              onClick={downloadPassportJson}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-stone-800"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Export Passport JSON</span>
            </button>
          </div>

          <select
            aria-label="Select batch passport"
            value={batch?.id ?? ""}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
          >
            {scopedBatches.length === 0 ? (
              <option value="">No batches in your organisation scope yet</option>
            ) : (
              scopedBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.foodName} ({b.status})
                </option>
              ))
            )}
          </select>

          {handoverFeedback && (
            <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-bold text-sky-950">
              {handoverFeedback}
            </p>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-base font-bold text-stone-950">
            Active Handover Tokens (Single-Use Pickup OTP &amp; Delivery QR)
          </h2>

          {batchJobs.length === 0 ? (
            <p className="rounded-2xl border border-stone-200 bg-white p-5 text-xs text-stone-600">
              No transport jobs created for this batch yet. Run Smart Matching first.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {batchJobs.map((job) => {
                const alloc = allocations.find((a) => a.id === job.allocationId);
                const maxQty = alloc?.allocatedPortions ?? 0;
                const currentDelivered = deliveredQtys[job.id] ?? maxQty;

                return (
                  <article
                    key={job.id}
                    className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm text-stone-900">{alloc?.receiverName}</strong>
                        <p className="text-stone-600">
                          Driver: {job.driverName} · Allocated: {maxQty} portions
                        </p>
                      </div>
                      <StatusPill status={job.status} />
                    </div>

                    {/* Pickup OTP Section */}
                    <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-bold text-stone-900">
                          <KeyRound className="h-4 w-4 text-brand-800" aria-hidden="true" />
                          1. Pickup OTP Verification
                        </span>
                        <span className="font-mono text-stone-700">
                          Demo OTP: <strong>{job.pickupOtpDisplay}</strong> ({job.pickupOtpUsed ? "USED" : "UNUSED"})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={otpInputs[job.id] ?? ""}
                          onChange={(e) =>
                            setOtpInputs((p) => ({ ...p, [job.id]: e.target.value }))
                          }
                          placeholder="Enter 4-digit OTP"
                          className="min-h-[40px] flex-1 rounded-lg border border-stone-300 bg-white px-2.5"
                        />
                        {job.pickupOtpDisplay && !job.pickupOtpUsed && (
                          <button
                            type="button"
                            onClick={() =>
                              setOtpInputs((p) => ({ ...p, [job.id]: job.pickupOtpDisplay ?? "" }))
                            }
                            className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-2.5 text-[11px] font-semibold text-stone-700"
                          >
                            Fill Demo OTP
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const res = verifyPickupOtp(job.id, otpInputs[job.id] ?? "");
                            setHandoverFeedback(res.message);
                          }}
                          className="min-h-[40px] rounded-lg bg-brand-800 px-3 font-bold text-white"
                        >
                          Verify Pickup
                        </button>
                      </div>
                    </div>

                    {/* Delivery QR Section */}
                    <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold text-stone-900">
                          <CheckCircle2 className="h-4 w-4 text-brand-800" aria-hidden="true" />
                          2. Delivery QR &amp; Actual Quantity
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] text-stone-700">
                            Token: {job.deliveryQrToken} ({job.deliveryQrUsed ? "USED" : "UNUSED"})
                          </span>
                          {!job.deliveryQrUsed && (
                            <button
                              type="button"
                              onClick={() =>
                                setQrInputs((p) => ({ ...p, [job.id]: job.deliveryQrToken }))
                              }
                              className="min-h-[30px] rounded-lg border border-stone-300 bg-white px-2 text-[11px] font-semibold text-stone-700"
                            >
                              Fill Demo QR
                            </button>
                          )}
                        </div>
                      </div>

                      {qrDataUrls[job.id] && (
                        <img
                          src={qrDataUrls[job.id]}
                          alt={`Delivery QR for ${job.id}`}
                          className="h-28 w-28 rounded-lg border border-stone-200 bg-white p-1"
                        />
                      )}

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={qrInputs[job.id] ?? ""}
                          onChange={(e) =>
                            setQrInputs((p) => ({ ...p, [job.id]: e.target.value }))
                          }
                          placeholder="Paste/Scan QR token"
                          className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-2.5"
                        />
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          value={currentDelivered}
                          onChange={(e) =>
                            setDeliveredQtys((p) => ({
                              ...p,
                              [job.id]: Number(e.target.value),
                            }))
                          }
                          placeholder="Actual delivered qty"
                          className="min-h-[40px] rounded-lg border border-stone-300 bg-white px-2.5"
                        />
                      </div>

                      {currentDelivered < maxQty && (
                        <input
                          type="text"
                          value={residualReasons[job.id] ?? ""}
                          onChange={(e) =>
                            setResidualReasons((p) => ({ ...p, [job.id]: e.target.value }))
                          }
                          placeholder="Partial delivery residual reason (e.g. 10 spilled/rejected)..."
                          className="min-h-[38px] w-full rounded-lg border border-amber-300 bg-white px-2.5"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const res = verifyDeliveryQr(
                            job.id,
                            qrInputs[job.id] ?? "",
                            currentDelivered,
                            residualReasons[job.id]
                          );
                          setHandoverFeedback(res.message);
                        }}
                        className="min-h-[42px] w-full rounded-lg bg-sky-800 px-3 font-bold text-white hover:bg-sky-900"
                      >
                        Confirm Delivery QR (Single-Use)
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">
            Append-Only Digital Food Passport Timeline
          </h2>
          <ol className="mt-3 space-y-2 text-xs">
            {batchEvents.map((ev) => (
              <li key={ev.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-brand-900">{ev.eventType}</strong>
                  <span className="text-stone-500">
                    {new Date(ev.timestampIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </span>
                </div>
                <p className="mt-1 text-stone-800">{ev.summary}</p>
                <p className="text-[11px] text-stone-500">Actor: {ev.actor}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
