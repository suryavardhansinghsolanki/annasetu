import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AlertOctagon, Refrigerator, Utensils } from "lucide-react";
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
  const {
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

  const loadReceiverLive = useCallback(async () => {
    try {
      const [dList, aList] = await Promise.all([fetchServerDemands(), fetchServerAllocations()]);
      setServerDemands(dList);
      setServerAllocations(aList);
    } catch {
      // Optional offline fallback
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

  return (
    <>
      <SeoHead
        title="Receiver / NGO Demand & Community Fridge — AnnaSetu"
        description="Post receiver meal capacity, dietary and storage limits, manage community fridges, and acknowledge recalls."
        path="/receiver"
        indexable={false}
      />

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Utensils className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h1 className="text-lg font-bold text-stone-950">Post Receiver / Shelter Demand</h1>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-stone-700">
                Shelter / NGO / Community Fridge Name *
                <input
                  type="text"
                  required
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  placeholder="e.g. Jaipur Bal Ashram"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Meals / Portions Needed *
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    value={requiredPortions}
                    onChange={(e) => setRequiredPortions(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Excluded Allergens
                  <input
                    type="text"
                    value={excludedAllergens}
                    onChange={(e) => setExcludedAllergens(e.target.value)}
                    placeholder="e.g. peanuts, shellfish"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-3 text-xs font-semibold text-stone-800">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={vegOnly}
                    onChange={(e) => setVegOnly(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Vegetarian Only (rejects NON_VEG)</span>
                </label>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isFridge}
                    onChange={(e) => setIsFridge(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Community Fridge (Fallback)</span>
                </label>
              </div>

              <div>
                <span className="block text-xs font-semibold text-stone-700">Storage Available</span>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(["HOT_HELD", "CHILLED", "AMBIENT"] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() =>
                        setStorageCaps((prev) =>
                          prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]
                        )
                      }
                      className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                        storageCaps.includes(sc)
                          ? "border-brand-700 bg-brand-50 text-brand-900"
                          : "border-stone-300 bg-white text-stone-700"
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
              >
                Open Receiver Demand
              </button>
            </form>

            {msg && (
              <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
                {msg}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-stone-950">
              Incoming Allocations &amp; Delivery Confirmation
            </h2>
            {serverAllocations.length === 0 && scopedAllocations.length === 0 ? (
              <p className="rounded-xl bg-stone-50 p-4 text-xs text-stone-600">
                No allocations assigned for your receiver organisation yet.
              </p>
            ) : (
              <div className="space-y-3">
                {serverAllocations.map((sa) => (
                  <div key={sa.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-stone-900">
                        {sa.batch_code} · {sa.food_name} ({sa.receiver_name})
                      </strong>
                      <StatusPill status={sa.status as "RESERVED"} />
                    </div>
                    <p className="text-stone-700">
                      Allocated: <strong>{sa.allocated_portions}</strong> · Delivered:{" "}
                      <strong>{sa.delivered_portions}</strong> · Score: {sa.score.toFixed(2)}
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
                            })();
                          }}
                          className="min-h-[36px] rounded-lg bg-brand-800 px-3 text-xs font-bold text-white"
                        >
                          Accept Allocation
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              await declineServerAllocation(sa.id);
                              setMsg("Declined allocation & released portions back to pool.");
                              await loadReceiverLive();
                            })();
                          }}
                          className="min-h-[36px] rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900"
                        >
                          Decline &amp; Release
                        </button>
                      </div>
                    )}
                    {sa.job_id && ["ACCEPTED", "ASSIGNED", "PICKED_UP"].includes(sa.status) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <input
                          type="text"
                          value={qrInputs[sa.id] ?? ""}
                          onChange={(e) => setQrInputs((p) => ({ ...p, [sa.id]: e.target.value }))}
                          placeholder="Delivery QR token..."
                          className="min-h-[36px] flex-1 rounded-lg border border-stone-300 bg-white px-2 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          max={sa.allocated_portions}
                          value={qtyInputs[sa.id] ?? String(sa.allocated_portions)}
                          onChange={(e) => setQtyInputs((p) => ({ ...p, [sa.id]: e.target.value }))}
                          className="min-h-[36px] w-20 rounded-lg border border-stone-300 bg-white px-2 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void (async () => {
                              try {
                                await deliverServerJob(
                                  sa.job_id!,
                                  qrInputs[sa.id] ?? "",
                                  Number(qtyInputs[sa.id] ?? sa.allocated_portions)
                                );
                                setMsg("Delivery QR confirmed on server.");
                                await loadReceiverLive();
                              } catch (err) {
                                setMsg(err instanceof Error ? err.message : "Delivery verification failed.");
                              }
                            })();
                          }}
                          className="min-h-[36px] rounded-lg bg-emerald-800 px-3 text-xs font-bold text-white"
                        >
                          Confirm Delivery QR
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
                          })();
                        }}
                        className="min-h-[36px] rounded-lg bg-red-700 px-3 text-xs font-bold text-white"
                      >
                        Acknowledge Recall
                      </button>
                    )}
                  </div>
                ))}
                {scopedAllocations.map((a) => (
                  <div key={a.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-stone-900">{a.receiverName}</strong>
                      <StatusPill status={a.status} />
                    </div>
                    <p className="text-stone-700">
                      Allocated: <strong>{a.allocatedPortions}</strong> · Delivered:{" "}
                      <strong>{a.deliveredPortions}</strong> · Score: {a.score}
                    </p>
                    {a.status === "RESERVED" && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => acceptAllocation(a.id)}
                          className="min-h-[36px] rounded-lg bg-brand-800 px-3 text-xs font-bold text-white"
                        >
                          Accept Allocation
                        </button>
                        <button
                          type="button"
                          onClick={() => declineAllocation(a.id, "Capacity full / declined")}
                          className="min-h-[36px] rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-bold text-red-900"
                        >
                          Decline &amp; Release
                        </button>
                      </div>
                    )}
                    {a.status === "HELD" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-300 bg-red-50 p-2.5 text-red-900">
                        <span className="flex items-center gap-1.5 font-bold">
                          <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                          RECALLED / HELD — Halt distribution!
                        </span>
                        {a.recallAcknowledged ? (
                          <span className="font-bold text-emerald-800">Acknowledged</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => acknowledgeRecall(a.id)}
                            className="min-h-[36px] rounded-lg bg-red-700 px-3 text-xs font-bold text-white"
                          >
                            Acknowledge Recall
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Own Receiver Demands &amp; Community Fridges</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {serverDemands.map((sd) => (
              <div key={sd.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-stone-900">{sd.receiver_name}</strong>
                  <span className="rounded-full bg-white px-2 py-0.5 font-bold text-stone-800 border border-stone-200">
                    {sd.remaining_portions}/{sd.required_portions}
                  </span>
                </div>
                <p className="text-stone-600">
                  Dietary: {sd.accepted_dietary.join("/")} · Storage: {sd.storage_capabilities.join(", ")}
                </p>
                {sd.is_community_fridge && (
                  <div className="space-y-1.5 border-t border-stone-200 pt-2">
                    <p className="font-semibold text-brand-900">Fridge Stock: {sd.fridge_stock_note ?? "Empty"}</p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={fridgeNotes[sd.id] ?? ""}
                        onChange={(e) => setFridgeNotes((p) => ({ ...p, [sd.id]: e.target.value }))}
                        placeholder="Update fridge stock..."
                        className="min-h-[36px] flex-1 rounded-lg border border-stone-300 bg-white px-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = fridgeNotes[sd.id]?.trim();
                          if (txt) {
                            void (async () => {
                              await updateServerFridgeStock(sd.id, txt);
                              setMsg("Updated community fridge stock on server.");
                              await loadReceiverLive();
                            })();
                          }
                        }}
                        className="min-h-[36px] rounded-lg bg-brand-800 px-2.5 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {scopedDemands.map((d) => (
              <div key={d.id} className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-stone-900">{d.receiverName}</strong>
                  <span className="rounded-full bg-white px-2 py-0.5 font-bold text-stone-800 border border-stone-200">
                    {d.remainingPortions}/{d.requiredPortions}
                  </span>
                </div>
                <p className="text-stone-600">
                  Dietary: {d.acceptedDietary.join("/")} · Storage: {d.storageCapabilities.join(", ")}
                </p>
                {d.isCommunityFridge && (
                  <div className="space-y-1.5 border-t border-stone-200 pt-2">
                    <p className="flex items-center gap-1 font-semibold text-brand-900">
                      <Refrigerator className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Fridge Stock: {d.fridgeStockNote ?? "Empty"}</span>
                    </p>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={fridgeNotes[d.id] ?? ""}
                        onChange={(e) => setFridgeNotes((p) => ({ ...p, [d.id]: e.target.value }))}
                        placeholder="Update fridge stock..."
                        className="min-h-[36px] flex-1 rounded-lg border border-stone-300 bg-white px-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (fridgeNotes[d.id]?.trim()) {
                            updateFridgeStock(d.id, fridgeNotes[d.id].trim());
                          }
                        }}
                        className="min-h-[36px] rounded-lg bg-brand-800 px-2.5 text-xs font-bold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
