import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import QRCode from "qrcode";
import { CheckCircle2, FileText, KeyRound, QrCode } from "lucide-react";
import { Card, EmptyState, Toast, Stepper } from "../components/ui";
import { SpoilageTimerBadge } from "../components/SpoilageTimerBadge";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function PassportHandoverPage() {
  const { batchId } = useParams<{ batchId?: string }>();
  const {
    locale,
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
        allocations.filter((a) => a.receiverOrgId === activeOrgId).map((a) => a.batchId),
      );
      return batches.filter((b) => myBatchIds.has(b.id));
    }
    if (activeRole === "volunteer") {
      const myJobBatchIds = new Set(
        jobs.filter((j) => j.driverId === activeOrgId).map((j) => j.batchId),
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
    [jobs, batch?.id],
  );
  const batchEvents = useMemo(
    () => passportEvents.filter((e) => e.batchId === batch?.id),
    [passportEvents, batch?.id],
  );

  useEffect(() => {
    let cancelled = false;
    const renderQrs = async () => {
      const next: Record<string, string> = {};
      for (const job of batchJobs) {
        try {
          next[job.id] = await QRCode.toDataURL(job.deliveryQrToken, { width: 140, margin: 1 });
        } catch {
          if (!cancelled)
            setHandoverFeedback("QR generation failed. Enter the delivery token manually.");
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

      <div className="stack">
        <div className="row page-head">
          <div>
            <h1>{locale === "hi" ? "डिजिटल फ़ूड पासपोर्ट" : "Digital Food Passport"}</h1>
            <p>
              {locale === "hi"
                ? "बैच की यात्रा और डिलीवरी की पुष्टि।"
                : "Trace a batch from the kitchen to the final handover."}
            </p>
          </div>
          <button
            disabled={!batch}
            type="button"
            onClick={downloadPassportJson}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-soft tint px-3 text-xs font-bold"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            <span>Export Passport JSON</span>
          </button>
        </div>

        <Card className="stack">
          <h2 className="actions">
            <QrCode size={20} /> Select a batch
          </h2>
          <select
            aria-label="Select batch passport"
            value={batch?.id ?? ""}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
          >
            {scopedBatches.length === 0 ? (
              <option value="">No batches in your organisation scope yet</option>
            ) : (
              scopedBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.status.replaceAll("_", " ")}
                </option>
              ))
            )}
          </select>

          {batch && (
            <div className="row">
              <div>
                <strong>{batch.foodName}</strong>
                <p className="muted">
                  {batch.donorName} · {batch.totalPortions} portions
                </p>
              </div>
              <StatusPill status={batch.status} />
              <SpoilageTimerBadge
                category={batch.category}
                prepAtIso={batch.prepAtIso}
                declaredUseByIso={batch.declaredUseByIso}
              />
            </div>
          )}
          {batchId && batch?.id !== batchId && (
            <Toast tone="warning">
              This batch is unavailable in the local passport. Check the selected batch before handover.
            </Toast>
          )}
          {handoverFeedback && (
            <Toast
              tone={
                /denied|invalid|failed|expired|conflict|blocked/i.test(handoverFeedback)
                  ? "danger"
                  : "success"
              }
              onClose={() => setHandoverFeedback(null)}
            >
              {handoverFeedback}
            </Toast>
          )}
        </Card>

        <Card className="stack">
          <h2>Append-Only Digital Food Passport Timeline</h2>
          {!batchEvents.length && (
            <EmptyState title="No history yet">Select an assigned batch to see its timeline.</EmptyState>
          )}
          <ol className="journey">
            {batchEvents.map((ev) => (
              <li key={ev.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="color-success">{ev.eventType}</strong>
                  <span className="subdued">
                    {new Date(ev.timestampIso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
                  </span>
                </div>
                <p className="mt-1">{ev.summary}</p>
                <p className="text-xs subdued">Actor: {ev.actor}</p>
              </li>
            ))}
          </ol>
        </Card>
        <Card className="stack">
          <h2>Handover verification</h2>

          {batchJobs.length === 0 ? (
            <EmptyState title="No handover yet">
              Pickup codes and delivery QR codes appear when a transport job is assigned.
            </EmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {batchJobs.map((job) => {
                const alloc = allocations.find((a) => a.id === job.allocationId);
                const maxQty = alloc?.allocatedPortions ?? 0;
                const currentDelivered = deliveredQtys[job.id] ?? maxQty;

                return (
                  <article
                    key={job.id}
                    className="rounded-2xl border border-soft paper p-5 shadow-sm space-y-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <strong className="text-sm">{alloc?.receiverName}</strong>
                        <p className="subdued">
                          Driver: {job.driverName} · Allocated: {maxQty} portions
                        </p>
                      </div>
                      <StatusPill status={job.status} />
                    </div>

                    <Stepper
                      current={job.deliveryQrUsed ? 2 : job.pickupOtpUsed ? 1 : 0}
                      steps={["Pickup", "Delivery", "Complete"]}
                    />
                    <div className="rounded-xl border border-soft tint p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-bold">
                          <KeyRound className="h-4 w-4 color-success" aria-hidden="true" />
                          1. Pickup OTP Verification
                        </span>
                        <span className="font-mono">
                          Demo OTP: <strong>{job.pickupOtpDisplay}</strong> (
                          {job.pickupOtpUsed ? "USED" : "UNUSED"})
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={otpInputs[job.id] ?? ""}
                          onChange={(e) => setOtpInputs((p) => ({ ...p, [job.id]: e.target.value }))}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          aria-label="Enter 4-digit OTP"
                          placeholder="Enter 4-digit OTP"
                          className="min-h-[40px] basis-full rounded-lg border border-soft paper px-2.5"
                        />
                        {job.pickupOtpDisplay && !job.pickupOtpUsed && (
                          <button
                            type="button"
                            onClick={() =>
                              setOtpInputs((p) => ({ ...p, [job.id]: job.pickupOtpDisplay ?? "" }))
                            }
                            className="min-h-[40px] rounded-lg border border-soft paper px-2.5 text-xs font-semibold"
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
                          className="min-h-[40px] rounded-lg action-fill px-3 font-bold text-white"
                        >
                          Verify Pickup
                        </button>
                      </div>
                    </div>

                    {/* Delivery QR Section */}
                    <div className="rounded-xl border border-soft tint p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-bold">
                          <CheckCircle2 className="h-4 w-4 color-success" aria-hidden="true" />
                          2. Delivery QR &amp; Actual Quantity
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs">
                            Token: {job.deliveryQrToken} ({job.deliveryQrUsed ? "USED" : "UNUSED"})
                          </span>
                          {!job.deliveryQrUsed && (
                            <button
                              type="button"
                              onClick={() =>
                                setQrInputs((p) => ({ ...p, [job.id]: job.deliveryQrToken }))
                              }
                              className="min-h-[30px] rounded-lg border border-soft paper px-2 text-xs font-semibold"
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
                          className="mx-auto h-36 w-36 rounded-lg border border-soft p-1"
                          style={{ background: "white" }}
                        />
                      )}

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={qrInputs[job.id] ?? ""}
                          onChange={(e) => setQrInputs((p) => ({ ...p, [job.id]: e.target.value }))}
                          aria-label="Paste/Scan QR token"
                          placeholder="Paste/Scan QR token"
                          className="min-h-[40px] rounded-lg border border-soft paper px-2.5"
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
                          aria-label="Actual delivered qty"
                          placeholder="Actual delivered qty"
                          className="min-h-[40px] rounded-lg border border-soft paper px-2.5"
                        />
                      </div>

                      {currentDelivered < maxQty && (
                        <input
                          type="text"
                          value={residualReasons[job.id] ?? ""}
                          onChange={(e) =>
                            setResidualReasons((p) => ({ ...p, [job.id]: e.target.value }))
                          }
                          aria-label="Partial delivery residual reason (e.g. 10 spilled/rejected)..."
                          placeholder="Partial delivery residual reason (e.g. 10 spilled/rejected)..."
                          className="min-h-[38px] w-full rounded-lg border border-soft paper px-2.5"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          const res = verifyDeliveryQr(
                            job.id,
                            qrInputs[job.id] ?? "",
                            currentDelivered,
                            residualReasons[job.id],
                          );
                          setHandoverFeedback(res.message);
                        }}
                        className="min-h-[42px] w-full rounded-lg action-fill px-3 font-bold text-white"
                      >
                        Confirm Delivery QR (Single-Use)
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
