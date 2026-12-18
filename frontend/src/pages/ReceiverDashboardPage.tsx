import { useTranslation } from "../i18n/locale";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PackageCheck, AlertOctagon, Refrigerator, Utensils } from "lucide-react";
import {
  Card,
  Table,
  Button,
  Confirm,
  Toast,
  Stat,
  EmptyState,
  Skeleton,
  Chart,
} from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  acceptServerAllocation,
  acknowledgeServerRecall,
  ApiClientError,
  createServerDemand,
  declineServerAllocation,
  deliverServerJob,
  fetchServerAllocations,
  fetchServerDemands,
  updateServerFridgeStock,
  type ServerAllocationItem,
  type ServerDemandItem,
} from "../lib/api";
import type { DietaryType, StorageClass } from "../types/annasetu";

export function ReceiverDashboardPage() {
  const translate = useTranslation();
  const {
    locale,
    activeRole,
    activeOrgId,
    demands,
    allocations,
    createReceiverDemand,
    updateFridgeStock,
    acceptAllocation,
    declineAllocation,
    acknowledgeRecall,
  } = useAnnaSetu();

  const [serverDemands, setServerDemands] = useState<ServerDemandItem[]>([]);
  const [serverAllocations, setServerAllocations] = useState<ServerAllocationItem[]>([]);
  const [qrInputs, setQrInputs] = useState<Record<string, string>>({});
  const [qtyInputs, setQtyInputs] = useState<Record<string, string>>({});

  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const loadReceiverLive = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const [dList, aList] = await Promise.all([fetchServerDemands(), fetchServerAllocations()]);
      setServerDemands(dList);
      setServerAllocations(aList);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReceiverLive();
  }, [loadReceiverLive]);

  const scopedAllocations =
    activeRole === "admin" || !activeOrgId
      ? allocations
      : allocations.filter((a) => a.receiverOrgId === activeOrgId);
  const scopedDemands =
    activeRole === "admin" || !activeOrgId
      ? demands
      : demands.filter((d) => d.receiverOrgId === activeOrgId);

  const [receiverName, setReceiverName] = useState("");
  const [requiredPortions, setRequiredPortions] = useState(80);
  const [vegOnly, setVegOnly] = useState(true);
  const [storageCaps, setStorageCaps] = useState<StorageClass[]>(["HOT_HELD"]);
  const [excludedAllergens, setExcludedAllergens] = useState("");
  const [isFridge, setIsFridge] = useState(false);
  const [fridgeNotes, setFridgeNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const acceptedDietary: DietaryType[] = vegOnly ? ["VEG"] : ["VEG", "NON_VEG"];
    const excluded = excludedAllergens
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const caps: StorageClass[] = storageCaps.length > 0 ? storageCaps : ["AMBIENT"];

    try {
      const createdServer = await createServerDemand({
        is_community_fridge: isFridge,
        accepted_dietary: acceptedDietary,
        excluded_allergens: excluded,
        storage_capabilities: caps,
        required_portions: Number(requiredPortions),
        open_until: new Date(Date.now() + 5 * 3_600_000).toISOString(),
        urgency: 0.85,
      });
      setMsg(`Demand saved on server (${createdServer.required_portions} portions).`);
      setReceiverName("");
      await loadReceiverLive();
      return;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        setMsg(`Blocked (${err.code}): ${err.message}`);
        return;
      }
    }

    if (!receiverName.trim()) return;
    const created = createReceiverDemand({
      receiverOrgId: activeOrgId ?? `org-rec-${Date.now()}`,
      receiverName: receiverName.trim(),
      isCommunityFridge: isFridge,
      acceptedDietary,
      excludedAllergens: excluded,
      storageCapabilities: caps,
      requiredPortions: Number(requiredPortions),
      openUntilIso: new Date(Date.now() + 5 * 3_600_000).toISOString(),
      urgency: 0.85,
      reliability: 0.9,
      fairnessBoost: 0.8,
      location: { lat: 26.905, lng: 75.805, label: "Jaipur Verified Zone" },
      isVerified: true,
      isOpen: true,
      isSynthetic: false,
    });
    setMsg(`Demand posted for ${created.receiverName} (${created.requiredPortions} portions).`);
    setReceiverName("");
  };

  const [pending, setPending] = useState(false);
  const requests = [
    ...serverDemands.map((d) => ({
      id: d.id,
      name: d.receiver_name,
      source: "Server",
      required: d.required_portions,
      remaining: d.remaining_portions,
      storage: d.storage_capabilities,
      accepted: d.accepted_dietary,
      fridge: d.is_community_fridge,
      note: d.fridge_stock_note,
    })),
    ...scopedDemands.map((d) => ({
      id: d.id,
      name: d.receiverName,
      source: "Local",
      required: d.requiredPortions,
      remaining: d.remainingPortions,
      storage: d.storageCapabilities,
      accepted: d.acceptedDietary,
      fridge: d.isCommunityFridge,
      note: d.fridgeStockNote,
    })),
  ];
  const hi = locale === "hi";
  const active = requests.filter((d) => d.remaining > 0);
  return (
    <>
      <SeoHead
        title={translate("Receiver / NGO Demand & Community Fridge — AnnaSetu", "भोजन की माँग और सामुदायिक फ्रिज — AnnaSetu")}
        description={translate("Post receiver meal capacity, dietary and storage limits, manage community fridges, and acknowledge recalls.", "भोजन की माँग, आहार और भंडारण की जानकारी दें।")}
        path="/receiver"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{hi ? "भोजन अनुरोध" : "Meal requests"}</h1>
          <p>
            {hi
              ? "अपनी ज़रूरत और भंडारण क्षमता साझा करें।"
              : "Tell donors what you can store and how many meals you need."}
          </p>
        </div>
        {failed && (
          <Toast tone="warning">
            {translate("Could not refresh server data. Local records are shown below.", "सर्वर से डेटा नहीं मिला। स्थानीय रिकॉर्ड दिखाए गए हैं।")}{" "}
            <button className="underline" onClick={() => void loadReceiverLive()}>
              {translate("Retry", "फिर कोशिश करें")}
            </button>
          </Toast>
        )}
        {loading ? (
          <Skeleton />
        ) : (
          <div className="stats">
            <Stat
              label={hi ? "बाकी थालियाँ" : "Portions needed"}
              value={active.reduce((n, d) => n + d.remaining, 0)}
              icon={Utensils}
            />
            <Stat
              label={hi ? "आवंटन" : "Allocations"}
              value={scopedAllocations.length + serverAllocations.length}
              icon={PackageCheck}
              tone="warning"
            />
            <Stat
              label={hi ? "सामुदायिक फ्रिज" : "Community fridges"}
              value={requests.filter((d) => d.fridge).length}
              icon={Refrigerator}
              tone="info"
            />
          </div>
        )}
        {msg && (
          <Toast
            tone={/Blocked|failed|invalid|error|expired/i.test(msg) ? "danger" : "success"}
            onClose={() => setMsg(null)}
          >
            {msg}
          </Toast>
        )}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="stack">
            <div className="flex items-center gap-2">
              <Utensils className="h-5 w-5 color-success" aria-hidden="true" />
              <h2>{translate("Post Receiver / Shelter Demand", "आश्रय की माँग दर्ज करें")}</h2>
            </div>

            <form
              onSubmit={(e) => {
                setPending(true);
                void handleSubmit(e).finally(() => setPending(false));
              }}
              className="stack-sm"
            >
              <label className="block text-xs font-semibold">
                {translate("Shelter / NGO / Community Fridge Name *", "आश्रय, संस्था या फ्रिज का नाम *")}
                <input
                  type="text"
                  required
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  placeholder={translate("e.g. Jaipur Bal Ashram", "जैसे जयपुर बाल आश्रम")}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  {translate("Meals / Portions Needed *", "आवश्यक थालियाँ *")}
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={requiredPortions}
                    onChange={(e) => setRequiredPortions(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Excluded Allergens", "एलर्जी के कारण वर्जित सामग्री")}
                  <input
                    type="text"
                    value={excludedAllergens}
                    onChange={(e) => setExcludedAllergens(e.target.value)}
                    placeholder={translate("e.g. peanuts, shellfish", "जैसे मूँगफली, शेलफिश")}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-semibold">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={vegOnly}
                    onChange={(e) => setVegOnly(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>{translate("Vegetarian Only (rejects NON_VEG)", "केवल शाकाहारी भोजन")}</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isFridge}
                    onChange={(e) => setIsFridge(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>{translate("Community Fridge (Fallback)", "सामुदायिक फ्रिज (वैकल्पिक)")}</span>
                </label>
              </div>

              <div>
                <span className="block text-xs font-semibold">{translate("Storage Available", "उपलब्ध भंडारण")}</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(["HOT_HELD", "CHILLED", "AMBIENT"] as const).map((sc) => (
                    <button
                      key={sc}
                      aria-pressed={storageCaps.includes(sc)}
                      type="button"
                      onClick={() =>
                        setStorageCaps((prev) =>
                          prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc],
                        )
                      }
                      className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                        storageCaps.includes(sc) ? "border-soft success" : "border-soft paper"
                      }`}
                    >
                      {sc.replace("_", " ").toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>

              <Button type="submit" busy={pending}>
                {hi ? "अनुरोध दर्ज करें" : "Request meals"}
              </Button>
            </form>
          </Card>

          <Card className="stack">
            <h2>{translate("Incoming deliveries", "आने वाली डिलीवरी")}</h2>
            {serverAllocations.length === 0 && scopedAllocations.length === 0 ? (
              <EmptyState title={translate("No deliveries assigned", "अभी कोई डिलीवरी नहीं")}>
                {translate("Keep your demand and storage details up to date. Matched donations will appear here.", "माँग और भंडारण अपडेट रखें। मिलान के बाद दान यहाँ दिखेंगे।")}
              </EmptyState>
            ) : (
              <div className="space-y-3">
                {serverAllocations.map((sa) => (
                  <div
                    key={sa.id}
                    className="rounded-xl border border-soft tint-success p-3 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>
                        {sa.batch_code} · {sa.food_name} ({sa.receiver_name})
                      </strong>
                      <StatusPill status={sa.status as "RESERVED"} />
                    </div>
                    <p>
                      {translate("Allocated:", "आवंटित")} <strong>{sa.allocated_portions}</strong> {translate("· Delivered:", "· वितरित")}{" "}
                      <strong>{sa.delivered_portions}</strong> {translate("· Score:", "· अंक")} {sa.score.toFixed(2)}
                    </p>
                    {(sa.status === "RESERVED" || sa.status === "ASSIGNED") && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              await acceptServerAllocation(sa.id);
                              setMsg(`Accepted ${sa.allocated_portions} portions.`);
                              await loadReceiverLive();
                            })().catch((err) =>
                              setMsg(
                                err instanceof Error ? err.message : "Could not complete the action.",
                              ),
                            );
                          }}
                          className="min-h-[36px] rounded-lg action-fill px-3 text-xs font-bold text-white"
                        >
                          {translate("Accept Allocation", "आवंटन स्वीकार करें")}
                        </button>
                        <Confirm
                          variant="danger"
                          title={translate("Release allocation?", "आवंटन छोड़ें?")}
                          detail="These portions will be available to other receivers."

                          onConfirm={() => {
                            void (async () => {
                              await declineServerAllocation(sa.id);
                              setMsg("Declined allocation & released portions back to pool.");
                              await loadReceiverLive();
                            })().catch((err) =>
                              setMsg(
                                err instanceof Error ? err.message : "Could not complete the action.",
                              ),
                            );
                          }}
                        >
                          {translate("Decline & Release", "अस्वीकार करके छोड़ें")}
                        </Confirm>
                      </div>
                    )}
                    {sa.job_id && ["ACCEPTED", "ASSIGNED", "PICKED_UP"].includes(sa.status) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <input
                          type="text"
                          value={qrInputs[sa.id] ?? ""}
                          onChange={(e) => setQrInputs((p) => ({ ...p, [sa.id]: e.target.value }))}
                          aria-label={translate("Delivery QR token", "डिलीवरी QR टोकन")}
                          placeholder={translate("Delivery QR token", "डिलीवरी QR टोकन")}
                          className="min-h-[36px] flex-1 rounded-lg border border-soft paper px-2 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          aria-label={translate("Portions received", "प्राप्त थालियाँ")}
                          max={sa.allocated_portions}
                          value={qtyInputs[sa.id] ?? String(sa.allocated_portions)}
                          onChange={(e) => setQtyInputs((p) => ({ ...p, [sa.id]: e.target.value }))}
                          className="min-h-[36px] w-20 rounded-lg border border-soft paper px-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              try {
                                await deliverServerJob(
                                  sa.job_id!,
                                  qrInputs[sa.id] ?? "",
                                  Number(qtyInputs[sa.id] ?? sa.allocated_portions),
                                );
                                setMsg("Delivery QR confirmed on server.");
                                await loadReceiverLive();
                              } catch (err) {
                                setMsg(
                                  err instanceof Error ? err.message : "Delivery verification failed.",
                                );
                              }
                            })().catch((err) =>
                              setMsg(
                                err instanceof Error ? err.message : "Could not complete the action.",
                              ),
                            );
                          }}
                          className="min-h-[36px] rounded-lg action-fill px-3 text-xs font-bold text-white"
                        >
                          {translate("Confirm Delivery QR", "डिलीवरी QR की पुष्टि करें")}
                        </button>
                      </div>
                    )}
                    {sa.status === "HELD" && !sa.recall_acknowledged && (
                      <button
                        type="button"
                        onClick={() => {
                          void (async () => {
                            await acknowledgeServerRecall(sa.id);
                            setMsg("Recall acknowledged on server.");
                            await loadReceiverLive();
                          })().catch((err) =>
                            setMsg(
                              err instanceof Error ? err.message : "Could not complete the action.",
                            ),
                          );
                        }}
                        className="min-h-[36px] rounded-lg action-fill px-3 text-xs font-bold text-white"
                      >
                        {translate("Acknowledge Recall", "वापसी सूचना स्वीकार करें")}
                      </button>
                    )}
                  </div>
                ))}
                {scopedAllocations.map((a) => (
                  <div key={a.id} className="rounded-xl border border-soft tint p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>{a.receiverName}</strong>
                      <StatusPill status={a.status} />
                    </div>
                    <p>
                      {translate("Allocated:", "आवंटित")} <strong>{a.allocatedPortions}</strong> {translate("· Delivered:", "· वितरित")}{" "}
                      <strong>{a.deliveredPortions}</strong> {translate("· Score:", "· अंक")} {a.score}
                    </p>
                    {a.status === "RESERVED" && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            acceptAllocation(a.id);
                            setMsg("Allocation accepted.");
                          }}
                          className="min-h-[36px] rounded-lg action-fill px-3 text-xs font-bold text-white"
                        >
                          {translate("Accept Allocation", "आवंटन स्वीकार करें")}
                        </button>
                        <Confirm
                          variant="danger"
                          title={translate("Release allocation?", "आवंटन छोड़ें?")}
                          detail="These portions will be available to other receivers."

                          onConfirm={() => {
                            declineAllocation(a.id, "Capacity full / declined");
                            setMsg("Allocation released.");
                          }}
                        >
                          {translate("Decline & Release", "अस्वीकार करके छोड़ें")}
                        </Confirm>
                      </div>
                    )}
                    {a.status === "HELD" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-soft tint-danger p-2.5 color-danger">
                        <span className="flex items-center gap-1.5 font-bold">
                          <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                          {translate("RECALLED / HELD — Halt distribution!", "वापस बुलाया या रोका गया। वितरण रोकें!")}
                        </span>
                        {a.recallAcknowledged ? (
                          <span className="font-bold color-success">{translate("Acknowledged", "सूचना स्वीकार की गई")}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => acknowledgeRecall(a.id)}
                            className="min-h-[36px] rounded-lg action-fill px-3 text-xs font-bold text-white"
                          >
                            {translate("Acknowledge Recall", "वापसी सूचना स्वीकार करें")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            <Chart
              title={translate("Portions by source", "स्रोत के अनुसार थालियाँ")}
              entries={["Server", "Local"].map((s) => [
                s,
                requests.filter((d) => d.source === s).reduce((n, d) => n + d.remaining, 0),
              ])}
            />
          </Card>
        </div>

        <Card className="stack">
          <h2>{translate("Requests & fridge stock", "अनुरोध और फ्रिज में भोजन")}</h2>
          <Table
            title={translate("requests", "अनुरोध")}
            rows={requests}
            empty={translate("Create a meal request to track it here.","यहाँ देखने के लिए भोजन का अनुरोध बनाएँ।")}
            filter={(d) => (d.remaining ? "Open" : "Filled")}
            columns={[
              {
                label: translate("Receiver", "प्राप्तकर्ता"),
                value: (d) => d.name,
                render: (d) => (
                  <>
                    <strong>{d.name}</strong>
                    <p className="muted">{d.source}</p>
                  </>
                ),
              },
              {
                label: translate("Remaining", "शेष"),
                value: (d) => d.remaining,
                render: (d) => d.remaining + translate("of", "में से") + " " + d.required,
              },
              {
                label: translate("Diet & storage", "आहार और भंडारण"),
                value: (d) => d.accepted.join("/") + " · " + d.storage.join(", ").replaceAll("_", " "),
              },
              {
                label: translate("Stock", "भंडार"),
                value: (d) => d.note || "",
                render: (d) =>
                  d.fridge ? (
                    <div className="stack-sm">
                      <p>{d.note || "Empty fridge"}</p>
                      <label className="field">
                        {translate("Stock note", "स्टॉक का विवरण")}
                        <input
                          value={fridgeNotes[d.id] ?? ""}
                          onChange={(e) => setFridgeNotes((p) => ({ ...p, [d.id]: e.target.value }))}
                        />
                      </label>
                      <Button
                        disabled={!fridgeNotes[d.id]?.trim()}
                        onClick={async () => {
                          const note = fridgeNotes[d.id].trim();
                          try {
                            if (d.source === "Server") {
                              await updateServerFridgeStock(d.id, note);
                              await loadReceiverLive();
                            } else updateFridgeStock(d.id, note);
                            setMsg("Fridge stock updated.");
                          } catch (err) {
                            setMsg(err instanceof Error ? err.message : "Unable to update stock.");
                          }
                        }}
                      >
                        {translate("Save", "सहेजें")}
                      </Button>
                    </div>
                  ) : (
                    "—"
                  ),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
