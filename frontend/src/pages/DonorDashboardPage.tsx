import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Download, PackagePlus, Sparkles, Upload } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { SpoilageTimerBadge } from "../components/SpoilageTimerBadge";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  ApiClientError,
  createServerDonation,
  fetchDonorImpact,
  fetchServerDonations,
  uploadDonationEvidence,
  type DonorImpactSummary,
  type ServerDonationItem,
} from "../lib/api";
import { simpleDeterministicHash } from "../lib/engines";
import type { DietaryType, FoodCategory, StorageClass } from "../types/annasetu";

const QUICK_TEMPLATES: Array<{
  label: string;
  foodName: string;
  category: FoodCategory;
  dietary: DietaryType;
  portions: number;
  storageClass: StorageClass;
  temp: number;
}> = [
  {
    label: "Hotel Dinner Staples (100)",
    foodName: "Dal Tadka, Jeera Rice & Phulka",
    category: "COOKED_STAPLES",
    dietary: "VEG",
    portions: 100,
    storageClass: "HOT_HELD",
    temp: 66,
  },
  {
    label: "Banquet 500-Portion Test",
    foodName: "Banquet Veg Thali (Dal, Sabzi, Rice, Roti)",
    category: "COOKED_STAPLES",
    dietary: "VEG",
    portions: 500,
    storageClass: "HOT_HELD",
    temp: 68,
  },
  {
    label: "High-Risk Paneer / Kheer (60)",
    foodName: "Paneer Butter Masala & Kheer",
    category: "HIGH_RISK_COOKED",
    dietary: "VEG",
    portions: 60,
    storageClass: "CHILLED",
    temp: 4,
  },
];

export function DonorDashboardPage() {
  const { activeRole, activeOrgId, organisations, batches, allocations, createDonationBatch } = useAnnaSetu();
  const donorOrgs = organisations.filter((o) => o.role === "donor");
  const [serverDonations, setServerDonations] = useState<ServerDonationItem[]>([]);
  const [serverImpact, setServerImpact] = useState<DonorImpactSummary | null>(null);
  const [photoStorageKey, setPhotoStorageKey] = useState<string | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const loadDonorLive = useCallback(async () => {
    setLoadingLive(true);
    try {
      const [donList, imp] = await Promise.all([fetchServerDonations(), fetchDonorImpact()]);
      setServerDonations(donList);
      setServerImpact(imp);
    } catch {
      // Fallback to local seed view when backend offline
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    void loadDonorLive();
  }, [loadDonorLive]);

  const [donorOrgId, setDonorOrgId] = useState(donorOrgs[0]?.id ?? "");
  const [foodName, setFoodName] = useState("Dal Tadka, Rice & Roti");
  const [category, setCategory] = useState<FoodCategory>("COOKED_STAPLES");
  const [dietary, setDietary] = useState<DietaryType>("VEG");
  const [totalPortions, setTotalPortions] = useState(100);
  const [minutesSinceCooked, setMinutesSinceCooked] = useState(20);
  const [useByHoursFromNow, setUseByHoursFromNow] = useState(4);
  const [storageClass, setStorageClass] = useState<StorageClass>("HOT_HELD");
  const [handlingHistory, setHandlingHistory] = useState(
    "Kept covered in sanitized steel cambros; never placed on guest buffet."
  );
  const [alreadyServed, setAlreadyServed] = useState(false);
  const [allergensDeclared, setAllergensDeclared] = useState(true);
  const [allergensText, setAllergensText] = useState("gluten, dairy");
  const [temperatureCelsius, setTemperatureCelsius] = useState<string>("66");
  const [photoHash, setPhotoHash] = useState<string>("photo-fresh-01");
  const [photoName, setPhotoName] = useState<string>("cambro-preview-demo.jpg");
  const [declarationAccepted, setDeclarationAccepted] = useState(true);
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);

  const selectedDonor = donorOrgs.find((o) => o.id === donorOrgId) ?? donorOrgs[0];

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setFoodName(tpl.foodName);
    setCategory(tpl.category);
    setDietary(tpl.dietary);
    setTotalPortions(tpl.portions);
    setStorageClass(tpl.storageClass);
    setTemperatureCelsius(String(tpl.temp));
    setPhotoHash(`tpl-${tpl.portions}-${Date.now()}`);
    setSubmitFeedback(`Loaded template "${tpl.label}". Review mandatory safety checks before submitting.`);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setSubmitFeedback("Invalid file type. Only JPEG, PNG, or WEBP photos are permitted.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setSubmitFeedback("Photo exceeds 5 MB limit.");
      return;
    }
    const buf = await file.slice(0, 64_000).arrayBuffer();
    const bytes = new Uint8Array(buf);
    const sig = Array.from(bytes.slice(0, 128)).join(",");
    setPhotoHash(simpleDeterministicHash(`${file.name}:${file.size}:${sig}`));
    setPhotoName(file.name);
    try {
      const uploaded = await uploadDonationEvidence(file);
      setPhotoStorageKey(uploaded.storage_key);
      setPhotoHash(uploaded.sha256_hash);
      setSubmitFeedback(`Photo "${file.name}" uploaded to private storage (SHA-256 verified).`);
    } catch {
      setSubmitFeedback(`Photo "${file.name}" hashed locally for duplicate-image detection.`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    const prepAtIso = new Date(now - minutesSinceCooked * 60_000).toISOString();
    const declaredUseByIso = new Date(now + useByHoursFromNow * 3_600_000).toISOString();
    const pickupWindowEndIso = new Date(now + 90 * 60_000).toISOString();
    const parsedAllergens = allergensText
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);

    try {
      const serverCreated = await createServerDonation({
        food_name: foodName,
        category,
        dietary,
        total_portions: Number(totalPortions),
        unit: "portions",
        prep_at: prepAtIso,
        declared_use_by: declaredUseByIso,
        pickup_window_end: pickupWindowEndIso,
        storage_class: storageClass,
        handling_history: handlingHistory,
        already_served: alreadyServed,
        allergens_declared: allergensDeclared,
        allergens_list: parsedAllergens,
        temperature_celsius: temperatureCelsius.trim() ? Number(temperatureCelsius) : null,
        photo_storage_key: photoStorageKey,
        photo_hash: photoHash.trim() || null,
        donor_declaration: declarationAccepted,
      });
      setSubmitFeedback(
        `Saved to server (${serverCreated.code}) -> Status: ${serverCreated.status} (${serverCreated.screening.reason_summary})`
      );
      await loadDonorLive();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 403) {
        setSubmitFeedback(`Blocked (${err.code}): ${err.message}`);
        return;
      }
      const created = createDonationBatch({
        donorOrgId: selectedDonor?.id ?? donorOrgId,
        foodName,
        category,
        dietary,
        totalPortions: Number(totalPortions),
        unit: "portions",
        prepAtIso,
        declaredUseByIso,
        pickupWindowEndIso,
        storageClass,
        handlingHistory,
        alreadyServedToCustomers: alreadyServed,
        allergensDeclared,
        allergensList: parsedAllergens,
        temperatureCelsius: temperatureCelsius.trim() ? Number(temperatureCelsius) : null,
        photoHash: photoHash.trim() || null,
        donorDeclarationAccepted: declarationAccepted,
      });

      setSubmitFeedback(
        `Batch ${created.code} created -> Status: ${created.status} (${created.screening.reasonSummary})`
      );
    }
  };

  const scopedLocalBatches =
    activeRole === "admin" || !activeOrgId
      ? batches
      : batches.filter((b) => b.donorOrgId === activeOrgId);

  const confirmedMealsForDonor =
    serverImpact?.confirmed_meals_delivered ??
    allocations
      .filter((a) => a.status === "DELIVERED")
      .reduce((sum, a) => sum + a.deliveredPortions, 0);

  const exportStatement = () => {
    const payload = {
      statementType: "OPERATIONAL_IMPACT_ACKNOWLEDGEMENT_NOT_A_TAX_RECEIPT",
      note: "Section 80G excludes in-kind food donations. Confirmed delivered meals only.",
      donor: selectedDonor?.name ?? "Donor",
      confirmedDeliveredMeals: confirmedMealsForDonor,
      batchesCount: batches.length,
      generatedAtUtc: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "annasetu-impact-statement.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <SeoHead
        title="Donor Dashboard (<60s Surplus Post) — AnnaSetu"
        description="Post surplus food with saved templates, mandatory safety declarations, and live spoilage countdown."
        path="/donor"
        indexable={false}
      />

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PackagePlus className="h-5 w-5 text-brand-800" aria-hidden="true" />
                <h1 className="text-lg font-bold text-stone-950">
                  60-Second Surplus Donation (Templates + Mandatory Safety Gate)
                </h1>
              </div>
              {selectedDonor && <StatusPill status={selectedDonor.verificationStatus} />}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-brand-700/30 bg-brand-50 px-3 text-xs font-semibold text-brand-900 hover:bg-brand-100"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tpl.label}</span>
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Donor Organisation
                  <select
                    value={donorOrgId}
                    onChange={(e) => setDonorOrgId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    {donorOrgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.verificationStatus})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Food Item / Dish Name *
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-stone-700">
                  Food Category *
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as FoodCategory)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="COOKED_STAPLES">Cooked Staples (4h)</option>
                    <option value="HIGH_RISK_COOKED">High-Risk Dairy/Meat/Egg (2h)</option>
                    <option value="BAKERY_DRY">Bakery / Dry Snacks (12h)</option>
                    <option value="PACKAGED_SEALED">Packaged Sealed (24h)</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Dietary Type *
                  <select
                    value={dietary}
                    onChange={(e) => setDietary(e.target.value as DietaryType)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="VEG">Vegetarian (VEG)</option>
                    <option value="NON_VEG">Non-Vegetarian (NON_VEG)</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Portions / Meals *
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={totalPortions}
                    onChange={(e) => setTotalPortions(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="block text-xs font-semibold text-stone-700">
                  Cooked (mins ago) *
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={minutesSinceCooked}
                    onChange={(e) => setMinutesSinceCooked(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Declared Use-By (hrs)
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={useByHoursFromNow}
                    onChange={(e) => setUseByHoursFromNow(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Storage Condition *
                  <select
                    value={storageClass}
                    onChange={(e) => setStorageClass(e.target.value as StorageClass)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  >
                    <option value="HOT_HELD">Hot-Held (&gt;60°C)</option>
                    <option value="CHILLED">Chilled (&lt;5°C)</option>
                    <option value="AMBIENT">Ambient Room Temp</option>
                    <option value="FROZEN">Frozen</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Manual Temp (°C)
                  <input
                    type="number"
                    step="0.5"
                    value={temperatureCelsius}
                    onChange={(e) => setTemperatureCelsius(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Handling History *
                  <input
                    type="text"
                    required
                    value={handlingHistory}
                    onChange={(e) => setHandlingHistory(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Declared Allergens (comma-separated)
                  <input
                    type="text"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-dashed border-stone-400 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800">
                  <Upload className="h-4 w-4 text-brand-800" aria-hidden="true" />
                  <span className="truncate">Evidence Photo: {photoName || "Upload JPEG/PNG"}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void handlePhotoUpload(e)} className="sr-only" />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Photo Hash (Duplicate Check)
                  <input
                    type="text"
                    value={photoHash}
                    onChange={(e) => setPhotoHash(e.target.value)}
                    placeholder="Leave blank to test PHOTO_EVIDENCE_MISSING"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-xs font-mono"
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
                <label className="flex items-center gap-2 font-semibold text-red-900">
                  <input
                    type="checkbox"
                    checked={alreadyServed}
                    onChange={(e) => setAlreadyServed(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Food was already served or plated to customers (triggers REJECTED)</span>
                </label>

                <label className="flex items-center gap-2 font-semibold text-stone-800">
                  <input
                    type="checkbox"
                    checked={allergensDeclared}
                    onChange={(e) => setAllergensDeclared(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>Known allergens are accurately declared above</span>
                </label>

                <label className="flex items-center gap-2 font-semibold text-stone-900">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>
                    Donor declaration: surplus is genuine, unserved, and stored hygienically until pickup
                  </span>
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[48px] w-full rounded-xl bg-brand-800 px-5 text-sm font-bold text-white shadow-sm hover:bg-brand-900"
              >
                Submit Surplus &amp; Run Safety Screening
              </button>
            </form>

            {submitFeedback && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-950">
                <span>{submitFeedback}</span>
                <Link to="/safety" className="font-bold text-brand-900 underline">
                  Go to Safety Queue →
                </Link>
              </div>
            )}
          </section>

          <aside className="space-y-4">
            {selectedDonor && (
              <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-2">
                <h2 className="text-sm font-bold text-stone-950">Donor Trust Indicator</h2>
                <p className="text-xs text-stone-600">{selectedDonor.name}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-stone-50 p-2.5">
                    <span className="text-stone-500">Status</span>
                    <p className="font-bold">{selectedDonor.verificationStatus}</p>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-2.5">
                    <span className="text-stone-500">Violations</span>
                    <p className="font-bold">{selectedDonor.violationsCount}</p>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-2.5">
                    <span className="text-stone-500">Accuracy</span>
                    <p className="font-bold">{Math.round(selectedDonor.reliabilityScore * 100)}%</p>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-2.5">
                    <span className="text-stone-500">Normal Max</span>
                    <p className="font-bold">{selectedDonor.normalMaxPortions} portions</p>
                  </div>
                </div>
                <p className="text-[11px] text-stone-500">
                  Trust indicator routes risky donors to manual review; it never ranks or promotes food.
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-stone-950">
                Monthly Impact Statement (Non-Tax)
              </h2>
              <p className="text-xs text-stone-600">
                Confirmed delivered meals: <strong>{confirmedMealsForDonor}</strong>. Section 80G excludes in-kind food donations.
              </p>
              <div className="rounded-xl bg-stone-50 p-2.5 text-[11px] text-stone-700 space-y-1">
                <strong className="block text-stone-900">Surplus Analytics by Category</strong>
                {(["COOKED_STAPLES", "HIGH_RISK_COOKED", "BAKERY_DRY", "PACKAGED_SEALED"] as const).map(
                  (cat) => {
                    const count = batches
                      .filter((b) => b.category === cat)
                      .reduce((s, b) => s + b.totalPortions, 0);
                    return (
                      <div key={cat} className="flex justify-between">
                        <span>{cat}</span>
                        <strong>{count} portions</strong>
                      </div>
                    );
                  }
                )}
              </div>
              <button
                type="button"
                onClick={exportStatement}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-stone-800 hover:bg-stone-100"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download CSR/ESG Handover JSON</span>
              </button>
            </section>
          </aside>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-stone-950">
              Own Organisation Donations &amp; Live Spoilage Timers
            </h2>
            <span className="text-xs text-stone-500">
              {loadingLive ? "Syncing server batches..." : `${serverDonations.length} server batch(es)`}
            </span>
          </div>
          <div className="mt-3 space-y-3">
            {serverDonations.map((d) => (
              <div key={d.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-bold text-brand-900">{d.code}</span>{" "}
                    <strong className="text-sm text-stone-900">{d.food_name}</strong>
                    <span className="ml-2 text-xs text-stone-600">
                      ({d.remaining_portions}/{d.total_portions} {d.unit} · {d.dietary} · {d.storage_class})
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/passport/${d.id}`}
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800"
                    >
                      Passport
                    </Link>
                    <StatusPill status={d.status as "SUBMITTED"} />
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <SpoilageTimerBadge
                    prepAtIso={d.prep_at}
                    declaredUseByIso={d.declared_use_by}
                    category={d.category as FoodCategory}
                  />
                  <span className="text-xs text-stone-600">{d.screening.reason_summary}</span>
                </div>
              </div>
            ))}
            {scopedLocalBatches.map((b) => (
              <div key={b.id} className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-mono font-bold text-brand-900">{b.code}</span>{" "}
                    <strong className="text-sm text-stone-900">{b.foodName}</strong>
                    <span className="ml-2 text-xs text-stone-600">
                      ({b.remainingPortions}/{b.totalPortions} {b.unit} · {b.dietary} · {b.storageClass})
                    </span>
                  </div>
                  <StatusPill status={b.status} />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <SpoilageTimerBadge
                    prepAtIso={b.prepAtIso}
                    declaredUseByIso={b.declaredUseByIso}
                    category={b.category}
                  />
                  <span className="text-xs text-stone-600">
                    {b.screening.reasonSummary} — <strong>Next:</strong> {b.screening.whoMustAct}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
