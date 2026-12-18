import { useTranslation } from "../i18n/locale";
import { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  ShieldAlert,
  Search,
  Clock,
  Thermometer,
  XCircle,
} from "lucide-react";
import { Confirm, Stat, Toast, Input, Select, Skeleton, EmptyState } from "../components/ui";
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
  const translate = useTranslation();
  const {
    locale,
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

  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const loadSafetyLive = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [donList, ruleInfo] = await Promise.all([
        fetchServerDonations(),
        fetchSafetyRulesReadOnly(),
      ]);
      setServerDonations(donList);
      setRuleVersionNotice(`${ruleInfo.version}: ${ruleInfo.notice}`);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSafetyLive();
  }, [loadSafetyLive]);

  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("");
  const hi = locale === "hi",
    all = [...serverDonations, ...batches];
  function matches(state: string, ...text: string[]) {
    return (
      (!status || state === status) && text.join(" ").toLowerCase().includes(query.trim().toLowerCase())
    );
  }
  const live = serverDonations.filter((d) => matches(d.status, d.code, d.food_name, d.donor_name));
  const local = batches.filter((b) => matches(b.status, b.code, b.foodName, b.donorName));
  return (
    <>
      <SeoHead
        title={translate("Safety Reviewer Queue & Recall — AnnaSetu", "सुरक्षा समीक्षा और वापसी — AnnaSetu")}
        description={translate("Fail-closed safety reviewer approval queue, FSSAI pilot rules, manual temperature checkpoints, and recall workflow.", "सुरक्षा नियम, तापमान और भोजन वापसी की समीक्षा।")}
        path="/safety"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{hi ? "खाद्य सुरक्षा समीक्षा" : "Safety Screening & Reviewer Queue"}</h1>
          <p>{translate("Review the handling history and record a decision for each donation.", "हर दान के रखरखाव की जाँच करके निर्णय दर्ज करें।")}</p>
        </div>
        {failed && (
          <Toast tone="warning">
            {translate("Could not refresh server data. Local records are shown below.", "सर्वर से डेटा नहीं मिला। स्थानीय रिकॉर्ड दिखाए गए हैं।")}{" "}
            <button className="underline" onClick={() => void loadSafetyLive()}>
              {translate("Retry", "फिर कोशिश करें")}
            </button>
          </Toast>
        )}
        {loading ? (
          <Skeleton />
        ) : (
          <div className="stats">
            <Stat
              label={translate("Awaiting review", "समीक्षा बाकी")}
              icon={Clock}
              tone="warning"
              value={
                all.filter((b) => ["SUBMITTED", "REVIEW_REQUIRED", "HOLD"].includes(b.status)).length
              }
            />
            <Stat
              label={translate("Eligible", "पात्र")}
              icon={CheckCircle2}
              value={all.filter((b) => b.status === "ELIGIBLE").length}
            />
            <Stat
              label={translate("Rejected or recalled", "अस्वीकृत या वापस बुलाए गए")}
              icon={ShieldAlert}
              tone="danger"
              value={all.filter((b) => ["REJECTED", "RECALLED"].includes(b.status)).length}
            />
          </div>
        )}
        <Toast tone="warning">
          <strong>{translate("Pilot rules ·", "पायलट नियम ·")} {ruleVersionNotice ?? safetyRules.version}</strong>
          <p>
            {translate("Software screening cannot certify safety. Review pilot defaults with a qualified food safety professional against the FSSAI Recovery and Distribution of Surplus Food Regulations, 2019. Flagged batches need reviewer approval.", "सॉफ़्टवेयर सुरक्षा प्रमाणित नहीं कर सकता। खाद्य सुरक्षा विशेषज्ञ के साथ FSSAI के अतिरिक्त भोजन वितरण नियम 2019 के अनुसार पायलट नियम जाँचें। चिह्नित बैचों के लिए समीक्षक की मंज़ूरी ज़रूरी है।")}
          </p>
        </Toast>
        {actionMsg && (
          <Toast
            tone={/invalid|failed|error|blocked/i.test(actionMsg) ? "danger" : "success"}
            onClose={() => setActionMsg(null)}
          >
            {actionMsg}
          </Toast>
        )}
        <div className="split">
          <Input
            label={translate("Search batches", "बैच खोजें")}
            type="search"
            placeholder={translate("Food, donor or batch code", "भोजन, दानदाता या बैच कोड")}
            icon={Search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select label={translate("Review status", "समीक्षा की स्थिति")} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{translate("All statuses", "सभी स्थितियाँ")}</option>
            {[...new Set(all.map((b) => b.status))].map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        </div>
        {!loading && !live.length && !local.length && (
          <EmptyState title={translate("No batches in this view", "कोई बैच नहीं मिला")}>
            {translate("Clear the filters or check again when a donor submits food.", "फ़िल्टर हटाएँ या नया दान आने पर फिर देखें।")}
          </EmptyState>
        )}
        <section className="stack">
          {live.map((sd) => {
            const hardBlocked = sd.already_served || sd.status === "REJECTED";
            return (
              <article key={sd.id} className="card stack-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold color-success">{sd.code}</span>
                      <h2>{sd.food_name}</h2>
                      <StatusPill status={sd.status as "SUBMITTED"} />
                    </div>
                    <p className="mt-1 text-xs subdued">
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
                <p className="text-xs">
                  <strong>{translate("Screening (", "जाँच (")}{sd.screening.decision}):</strong> {sd.screening.reason_summary}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={notes[sd.id] ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [sd.id]: e.target.value }))}
                    aria-label={translate("Decision or recall note", "निर्णय या वापसी का कारण")}
                    placeholder={translate("Decision or recall note", "निर्णय या वापसी का कारण")}
                    className="min-h-[40px] min-w-[200px] flex-1 rounded-xl border border-soft paper px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={hardBlocked}
                    onClick={() => {
                      void (async () => {
                        await reviewServerDonation(sd.id, "APPROVE", notes[sd.id] || "Verified");
                        setActionMsg(`Approved ${sd.code} on server.`);
                        await loadSafetyLive();
                      })().catch((err) =>
                        setActionMsg(
                          err instanceof Error ? err.message : "Could not complete the action.",
                        ),
                      );
                    }}
                    className="min-h-[40px] rounded-xl action-fill px-3 text-xs font-bold text-white disabled:tint"
                  >
                    {translate("Approve Batch", "बैच मंज़ूर करें")}
                  </button>
                  <Confirm
                    variant="danger"
                    title={translate("Reject this batch?", "बैच अस्वीकार करें?")}
                    detail="This removes the donation from matching."

                    onConfirm={() => {
                      void (async () => {
                        await reviewServerDonation(sd.id, "REJECT", notes[sd.id] || "Rejected");
                        setActionMsg(`Rejected ${sd.code} on server.`);
                        await loadSafetyLive();
                      })().catch((err) =>
                        setActionMsg(
                          err instanceof Error ? err.message : "Could not complete the action.",
                        ),
                      );
                    }}
                  >
                    {translate("Reject", "अस्वीकार करें")}
                  </Confirm>
                  <Confirm
                    variant="danger"
                    title={translate("Recall this batch?", "बैच वापस बुलाएँ?")}
                    detail="This freezes uncollected allocations and alerts receivers."

                    onConfirm={() => {
                      void (async () => {
                        await recallServerDonation(sd.id, notes[sd.id] || "Safety recall triggered");
                        setActionMsg(`Recalled ${sd.code} and froze uncollected allocations.`);
                        await loadSafetyLive();
                      })().catch((err) =>
                        setActionMsg(
                          err instanceof Error ? err.message : "Could not complete the action.",
                        ),
                      );
                    }}
                  >
                    {translate("Recall", "वापस बुलाएँ")}
                  </Confirm>
                </div>
                <div className="flex gap-2 items-center pt-3 border-t border-soft">
                  <Thermometer size={18} />
                  <input
                    type="number"
                    step="0.5"
                    value={tempInputs[sd.id] ?? ""}
                    onChange={(e) => setTempInputs((p) => ({ ...p, [sd.id]: e.target.value }))}
                    aria-label={translate("Temperature (°C)", "तापमान (°C)")}
                    placeholder={translate("Temperature (°C)", "तापमान (°C)")}
                    className="min-h-[40px] flex-1 rounded-xl border border-soft paper px-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!tempInputs[sd.id]?.trim()) {
                        setActionMsg("Enter a temperature before logging a checkpoint.");
                        return;
                      }
                      const v = Number(tempInputs[sd.id]);
                      if (!Number.isNaN(v)) {
                        void (async () => {
                          await addServerCheckpoint(
                            sd.id,
                            "PICKUP",
                            v,
                            notes[sd.id] || "Safety reading",
                          );
                          setActionMsg(`Logged ${v}°C checkpoint on ${sd.code}.`);
                        })().catch((err) =>
                          setActionMsg(
                            err instanceof Error ? err.message : "Could not complete the action.",
                          ),
                        );
                      }
                    }}
                    className="min-h-[40px] rounded-xl border border-soft paper px-3 text-xs font-semibold"
                  >
                    {translate("Log Temp", "तापमान दर्ज करें")}
                  </button>
                </div>
              </article>
            );
          })}

          {local.map((b) => {
            const hardBlocked =
              b.alreadyServedToCustomers ||
              b.screening.reasonCodes.includes("SAFE_WINDOW_EXPIRED") ||
              b.screening.reasonCodes.includes("ALREADY_SERVED_OR_PLATED");

            return (
              <article key={b.id} className="card stack-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold color-success">{b.code}</span>
                      <h2>{b.foodName}</h2>
                      <StatusPill status={b.status} />
                    </div>
                    <p className="mt-1 text-xs subdued">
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

                <div className="rounded-xl border border-soft tint p-3 text-xs space-y-1">
                  <p>
                    <strong>{translate("Engine Verdict:", "स्वचालित जाँच")}</strong> {b.screening.decision} (
                    {b.screening.reasonCodes.join(", ")})
                  </p>
                  <p>
                    <strong>{translate("Why / Next Step:", "कारण और अगला कदम")}</strong> {b.screening.reasonSummary}{" "}
                    {b.screening.blockedActionHint}
                  </p>
                  <p className="subdued">
                    <strong>{translate("Who must act:", "ज़िम्मेदारी")}</strong> {b.screening.whoMustAct}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={notes[b.id] ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [b.id]: e.target.value }))}
                    aria-label={translate("Decision or recall note", "निर्णय या वापसी का कारण")}
                    placeholder={translate("Decision or recall note", "निर्णय या वापसी का कारण")}
                    className="min-h-[44px] min-w-[220px] flex-1 rounded-xl border border-soft px-3 text-xs"
                  />

                  <button
                    type="button"
                    disabled={hardBlocked}
                    onClick={() =>
                      reviewDonationBatch(
                        b.id,
                        "APPROVE",
                        notes[b.id] || "Safety checks verified by reviewer.",
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl action-fill px-4 text-xs font-bold text-white disabled:cursor-not-allowed disabled:tint"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{translate("Approve for Matching", "मिलान की मंज़ूरी दें")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      reviewDonationBatch(
                        b.id,
                        "HOLD",
                        notes[b.id] || "Held pending additional evidence.",
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-soft tint-warning px-3 text-xs font-bold color-warning"
                  >
                    <span>{translate("Hold", "रोकें")}</span>
                  </button>

                  <Confirm
                    variant="danger"
                    title={translate("Reject this batch?", "बैच अस्वीकार करें?")}
                    detail="This removes the donation from matching."

                    onConfirm={() =>
                      reviewDonationBatch(b.id, "REJECT", notes[b.id] || "Rejected by safety reviewer.")
                    }
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{translate("Reject", "अस्वीकार करें")}</span>
                  </Confirm>

                  <Confirm
                    variant="danger"
                    title={translate("Recall this batch?", "बैच वापस बुलाएँ?")}
                    detail="This freezes uncollected allocations and alerts receivers."

                    onConfirm={() =>
                      recallDonationBatch(
                        b.id,
                        notes[b.id] || "Safety Lead triggered emergency batch recall.",
                      )
                    }
                  >
                    <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                    <span>{translate("Trigger Recall", "वापस बुलाएँ")}</span>
                  </Confirm>
                </div>

                {/* Manual Cold-Chain Temperature Checkpoint */}
                <div className="flex flex-wrap items-center gap-2 border-t border-soft pt-3">
                  <Thermometer className="h-4 w-4 subdued" aria-hidden="true" />
                  <input
                    type="number"
                    step="0.5"
                    value={tempInputs[b.id] ?? ""}
                    onChange={(e) => setTempInputs((p) => ({ ...p, [b.id]: e.target.value }))}
                    aria-label={translate("Temperature (°C)", "तापमान (°C)")}
                    placeholder={translate("Temperature (°C)", "तापमान (°C)")}
                    className="min-h-[40px] flex-1 rounded-lg border border-soft px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!tempInputs[b.id]?.trim()) {
                        setActionMsg("Enter a temperature before logging a checkpoint.");
                        return;
                      }
                      const val = Number(tempInputs[b.id]);
                      if (!Number.isNaN(val)) {
                        addTemperatureCheckpoint(b.id, "PICKUP", val, "Manual reviewer checkpoint");
                        setTempInputs((p) => ({ ...p, [b.id]: "" }));
                        setActionMsg("Checkpoint saved.");
                      }
                    }}
                    className="min-h-[40px] rounded-lg border border-soft tint px-3 text-xs font-semibold"
                  >
                    {translate("Log Manual Reading", "रीडिंग दर्ज करें")}
                  </button>
                  <span className="text-xs subdued">
                    {translate("Checkpoints logged:", "दर्ज जाँच")} {b.checkpoints.length} {translate("(manual entries; not continuous sensors)", "(हाथ से दर्ज, लगातार सेंसर निगरानी नहीं)")}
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
