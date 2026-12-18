import { useTranslation } from "../i18n/locale";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Download, PackagePlus, Utensils, Sprout, Sparkles, Upload } from "lucide-react";
import { Button, Card, Table, Chart, Stat, Toast, Skeleton } from "../components/ui";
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
    label: "Hotel dinner · 100",
    foodName: "Dal Tadka, Jeera Rice & Phulka",
    category: "COOKED_STAPLES",
    dietary: "VEG",
    portions: 100,
    storageClass: "HOT_HELD",
    temp: 66,
  },
  {
    label: "Banquet · 500",
    foodName: "Banquet Veg Thali (Dal, Sabzi, Rice, Roti)",
    category: "COOKED_STAPLES",
    dietary: "VEG",
    portions: 500,
    storageClass: "HOT_HELD",
    temp: 68,
  },
  {
    label: "Paneer & kheer · 60",
    foodName: "Paneer Butter Masala & Kheer",
    category: "HIGH_RISK_COOKED",
    dietary: "VEG",
    portions: 60,
    storageClass: "CHILLED",
    temp: 4,
  },
];

export function DonorDashboardPage() {
  const translate = useTranslation();
  const { locale, activeRole, activeOrgId, organisations, batches, allocations, createDonationBatch } =
    useAnnaSetu();
  const donorOrgs = organisations.filter((o) => o.role === "donor");
  const [serverDonations, setServerDonations] = useState<ServerDonationItem[]>([]);
  const [serverImpact, setServerImpact] = useState<DonorImpactSummary | null>(null);
  const [photoStorageKey, setPhotoStorageKey] = useState<string | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);

  const [offline, setOffline] = useState(false),
    [sending, setSending] = useState(false);
  const loadDonorLive = useCallback(async () => {
    setLoadingLive(true);
    try {
      const [donList, imp] = await Promise.all([fetchServerDonations(), fetchDonorImpact()]);
      setServerDonations(donList);
      setServerImpact(imp);
      setOffline(false);
    } catch {
      setOffline(true);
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
    "Kept covered in sanitized steel cambros; never placed on guest buffet.",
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
    setSubmitFeedback(
      `Loaded template "${tpl.label}". Review mandatory safety checks before submitting.`,
    );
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
        `Saved to server (${serverCreated.code}) -> Status: ${serverCreated.status} (${serverCreated.screening.reason_summary})`,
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
        `Batch ${created.code} created -> Status: ${created.status} (${created.screening.reasonSummary})`,
      );
    }
  };

  const scopedLocalBatches =
    activeRole === "admin" || !activeOrgId
      ? batches
      : batches.filter((b) => b.donorOrgId === activeOrgId);

  const confirmedMealsForDonor =
    serverImpact?.confirmed_meals_delivered ??
    allocations.filter((a) => a.status === "DELIVERED").reduce((sum, a) => sum + a.deliveredPortions, 0);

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

  const history = [
    ...serverDonations.map((d) => ({
      id: d.id,
      name: d.food_name,
      code: d.code,
      status: d.status,
      portions: d.remaining_portions + "/" + d.total_portions + " " + d.unit,
      storage: d.dietary + " · " + d.storage_class,
      prep: d.prep_at,
      end: d.declared_use_by,
      category: d.category as FoodCategory,
      note: "Server",
    })),
    ...scopedLocalBatches.map((b) => ({
      id: b.id,
      name: b.foodName,
      code: b.code,
      status: b.status,
      portions: b.remainingPortions + "/" + b.totalPortions + " " + b.unit,
      storage: b.dietary + " · " + b.storageClass,
      prep: b.prepAtIso,
      end: b.declaredUseByIso,
      category: b.category,
      note: b.screening.reasonSummary + " · " + b.screening.whoMustAct,
    })),
  ];
  const hi = locale === "hi";
  return (
    <>
      <SeoHead
        title={translate("Donor Dashboard (<60s Surplus Post) — AnnaSetu", "दानदाता डैशबोर्ड — AnnaSetu")}
        description={translate("Post surplus food with saved templates, mandatory safety declarations, and live spoilage countdown.", "भोजन की जानकारी, सुरक्षा घोषणा और बचा समय देखें।")}
        path="/donor"
        indexable={false}
      />
      <div className="stack">
        <div className="row page-head">
          <div>
            <h1>{hi ? "भोजन दान" : "Food donations"}</h1>
            <p>
              {hi
                ? "अतिरिक्त भोजन दर्ज करें और पिकअप देखें।"
                : "Share surplus food and track the time left for pickup."}
            </p>
          </div>
          <a className="btn secondary" href="#donations">
            {hi ? "दान देखें" : "View donations"}
          </a>
        </div>
        {offline && (
          <Toast tone="warning">
            {translate("Could not load server records. Showing local data.", "सर्वर से रिकॉर्ड नहीं मिले। स्थानीय डेटा दिखाया गया है।")}{" "}
            <button onClick={() => void loadDonorLive()} className="underline">
              {translate("Retry", "फिर कोशिश करें")}
            </button>
          </Toast>
        )}
        {loadingLive ? (
          <Skeleton />
        ) : (
          <div className="stats">
            <Stat
              icon={PackagePlus}
              label={hi ? "दान बैच" : "Batches posted"}
              value={serverImpact?.total_batches ?? scopedLocalBatches.length}
            />
            <Stat
              icon={Utensils}
              label={hi ? "परोसी गई थालियाँ" : "Portions offered"}
              value={
                serverImpact?.offered_portions ??
                scopedLocalBatches.reduce((n, b) => n + b.totalPortions, 0)
              }
              tone="warning"
            />
            <Stat
              icon={Sprout}
              label={hi ? "पुष्ट भोजन" : "Meals delivered"}
              value={confirmedMealsForDonor}
            />
          </div>
        )}
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Card className="stack xl:col-span-2">
            <div className="row">
              <h2>{hi ? "नया दान" : "New donation"}</h2>
              {selectedDonor && <StatusPill status={selectedDonor.verificationStatus} />}
            </div>
            <div>
              <small>{hi ? "टेम्पलेट चुनें या नीचे भरें" : "Use a template or fill in the details below"}</small>
              <div className="mt-3 flex flex-wrap gap-2">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-soft tint-success px-3 text-xs font-semibold color-success"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <form
              onSubmit={(e) => {
                setSending(true);
                void handleSubmit(e).finally(() => setSending(false));
              }}
              className="stack"
            >
              <h3>{hi ? "भोजन का विवरण" : "Food details"}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  {translate("Donor Organisation", "दानदाता संस्था")}
                  <select
                    value={donorOrgId}
                    onChange={(e) => setDonorOrgId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                  >
                    {donorOrgs.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.verificationStatus})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Food Item / Dish Name *", "व्यंजन का नाम *")}
                  <input
                    type="text"
                    required
                    value={foodName}
                    onChange={(e) => setFoodName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block text-xs font-semibold">
                  {translate("Food Category *", "भोजन की श्रेणी *")}
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as FoodCategory)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                  >
                    <option value="COOKED_STAPLES">{translate("Cooked Staples (4h)", "पका भोजन (4 घंटे)")}</option>
                    <option value="HIGH_RISK_COOKED">{translate("High-Risk Dairy/Meat/Egg (2h)", "दूध, मांस या अंडे (2 घंटे)")}</option>
                    <option value="BAKERY_DRY">{translate("Bakery / Dry Snacks (12h)", "बेकरी या सूखा नाश्ता (12 घंटे)")}</option>
                    <option value="PACKAGED_SEALED">{translate("Packaged Sealed (24h)", "सीलबंद पैकेट (24 घंटे)")}</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Dietary Type *", "आहार *")}
                  <select
                    value={dietary}
                    onChange={(e) => setDietary(e.target.value as DietaryType)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                  >
                    <option value="VEG">{translate("Vegetarian (VEG)", "शाकाहारी")}</option>
                    <option value="NON_VEG">{translate("Non-Vegetarian (NON_VEG)", "मांसाहारी")}</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Portions / Meals *", "थालियाँ *")}
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={totalPortions}
                    onChange={(e) => setTotalPortions(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>
              <h3>{hi ? "समय और भंडारण" : "Timing & storage"}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  {translate("Cooked (mins ago) *", "कितने मिनट पहले पकाया *")}
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={minutesSinceCooked}
                    onChange={(e) => setMinutesSinceCooked(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Declared Use-By (hrs)", "उपयोग की समय सीमा (घंटे)")}
                  <input
                    type="number"
                    min={1}
                    max={48}
                    value={useByHoursFromNow}
                    onChange={(e) => setUseByHoursFromNow(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Storage Condition *", "भंडारण *")}
                  <select
                    value={storageClass}
                    onChange={(e) => setStorageClass(e.target.value as StorageClass)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                  >
                    <option value="HOT_HELD">{translate("Hot-Held (>60°C)", "गर्म रखा (>60°C)")}</option>
                    <option value="CHILLED">{translate("Chilled (<5°C)", "ठंडा रखा (<5°C)")}</option>
                    <option value="AMBIENT">{translate("Ambient Room Temp", "कमरे का तापमान")}</option>
                    <option value="FROZEN">{translate("Frozen", "जमा हुआ")}</option>
                  </select>
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Manual Temp (°C)", "दर्ज तापमान (°C)")}
                  <input
                    type="number"
                    step="0.5"
                    value={temperatureCelsius}
                    onChange={(e) => setTemperatureCelsius(e.target.value)}
                    placeholder={translate("Optional", "वैकल्पिक")}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  {translate("Handling History *", "रखरखाव का विवरण *")}
                  <textarea
                    rows={3}
                    required
                    value={handlingHistory}
                    onChange={(e) => setHandlingHistory(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Declared Allergens (comma-separated)", "एलर्जी के कारक (अल्पविराम से अलग करें)")}
                  <input
                    type="text"
                    value={allergensText}
                    onChange={(e) => setAllergensText(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>
              <h3>{hi ? "सुरक्षा जाँच" : "Safety checks"}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="relative flex min-h-[44px] cursor-pointer items-center gap-2 overflow-hidden rounded-xl border border-dashed border-soft tint px-3 py-2 text-xs font-semibold">
                  <Upload className="h-4 w-4 color-success" aria-hidden="true" />
                  <span>{translate("Evidence Photo:", "प्रमाण के लिए फ़ोटो")} {photoName || "Upload JPEG/PNG"}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handlePhotoUpload(e)}
                    className="sr-only left-0 top-0"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Photo Hash (Duplicate Check)", "फ़ोटो हैश (दोहराव की जाँच)")}
                  <input
                    type="text"
                    value={photoHash}
                    onChange={(e) => setPhotoHash(e.target.value)}
                    placeholder={translate("Leave blank to test PHOTO_EVIDENCE_MISSING", "फ़ोटो न होने का परीक्षण करने के लिए खाली छोड़ें")}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-xs font-mono"
                  />
                </label>
              </div>

              <div className="space-y-2 rounded-xl border border-soft tint p-3 text-xs">
                <label className="flex items-center gap-2 font-semibold color-danger">
                  <input
                    type="checkbox"
                    checked={alreadyServed}
                    onChange={(e) => setAlreadyServed(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>{translate("Food was already served or plated to customers (triggers REJECTED)", "भोजन पहले ही परोसा गया था (दान अस्वीकार होगा)")}</span>
                </label>

                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={allergensDeclared}
                    onChange={(e) => setAllergensDeclared(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>{translate("Known allergens are accurately declared above", "एलर्जी के ज्ञात कारक सही बताए गए हैं")}</span>
                </label>

                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={declarationAccepted}
                    onChange={(e) => setDeclarationAccepted(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <span>
                    {translate("Donor declaration: surplus is genuine, unserved, and stored hygienically until pickup", "मैं पुष्टि करता हूँ कि यह अतिरिक्त भोजन परोसा नहीं गया और पिकअप तक स्वच्छ रखा जाएगा")}
                  </span>
                </label>
              </div>
              <Button busy={sending} type="submit">
                {hi ? "दान जमा करें और सुरक्षा जाँच करें" : "Submit Surplus & Run Safety Screening"}
              </Button>
            </form>
            {submitFeedback && (
              <Toast
                tone={/Blocked|Invalid|exceeds|REJECTED/.test(submitFeedback) ? "danger" : "success"}
                onClose={() => setSubmitFeedback(null)}
              >
                {submitFeedback}{" "}
                {activeRole === "admin" && (
                  <Link to="/safety" className="text-link">
                    {translate("Safety queue", "सुरक्षा समीक्षा")}
                  </Link>
                )}
              </Toast>
            )}
          </Card>
          <aside className="space-y-4">
            {selectedDonor && (
              <Card className="stack">
                <h2>{translate("Donor Trust Indicator", "दानदाता की विश्वसनीयता")}</h2>
                <p className="text-xs subdued">{selectedDonor.name}</p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl tint p-2.5">
                    <span className="subdued">{translate("Status", "स्थिति")}</span>
                    <p className="font-bold">{selectedDonor.verificationStatus}</p>
                  </div>
                  <div className="rounded-xl tint p-2.5">
                    <span className="subdued">{translate("Violations", "उल्लंघन")}</span>
                    <p className="font-bold">{selectedDonor.violationsCount}</p>
                  </div>
                  <div className="rounded-xl tint p-2.5">
                    <span className="subdued">{translate("Accuracy", "सटीकता")}</span>
                    <p className="font-bold">{Math.round(selectedDonor.reliabilityScore * 100)}%</p>
                  </div>
                  <div className="rounded-xl tint p-2.5">
                    <span className="subdued">{translate("Normal Max", "सामान्य अधिकतम")}</span>
                    <p className="font-bold">{selectedDonor.normalMaxPortions} {translate("portions", "थालियाँ")}</p>
                  </div>
                </div>
                <p className="text-xs subdued">
                  {translate("Trust indicator routes risky donors to manual review; it never ranks or promotes food.", "जोखिम होने पर मानवीय समीक्षा होती है। इस संकेतक से भोजन को प्राथमिकता नहीं मिलती।")}
                </p>
              </Card>
            )}

            <Card className="stack">
              <h2>{translate("Monthly Impact Statement (Non-Tax)", "मासिक प्रभाव विवरण (कर प्रमाण नहीं)")}</h2>
              <p className="text-xs subdued">
                {translate("Confirmed delivered meals:", "पुष्ट डिलीवरी की थालियाँ")} <strong>{confirmedMealsForDonor}</strong>{translate(". Section 80G excludes in-kind food donations.", "। वस्तु के रूप में भोजन दान पर धारा 80G लागू नहीं होती।")}
              </p>
              <Chart
                title={translate("Local portions by category", "श्रेणी के अनुसार स्थानीय थालियाँ")}
                entries={["COOKED_STAPLES", "HIGH_RISK_COOKED", "BAKERY_DRY", "PACKAGED_SEALED"].map(
                  (cat) => [
                    cat.replaceAll("_", " ").toLowerCase(),
                    scopedLocalBatches
                      .filter((b) => b.category === cat)
                      .reduce((n, b) => n + b.totalPortions, 0),
                  ],
                )}
              />
              <button
                type="button"
                onClick={exportStatement}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-soft tint px-3 text-xs font-bold"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{translate("Download statement (JSON)", "विवरण डाउनलोड करें (JSON)")}</span>
              </button>
            </Card>
          </aside>
        </div>
        <Card className="stack" id="donations">
          <h2>{hi ? "दान और समय सीमा" : "Donation history & time remaining"}</h2>
          <Table
            rows={history}
            title={translate("donations", "दान")}
            empty={translate("Submit a surplus donation to start tracking your first batch.","पहला बैच देखने के लिए अतिरिक्त भोजन का दान दर्ज करें।")}
            filter={(b) => b.status}
            columns={[
              {
                label: translate("Batch", "बैच"),
                value: (b) => b.name + " " + b.code,
                render: (b) => (
                  <>
                    <strong>{b.name}</strong>
                    <p>{b.code}</p>
                    <small>{b.note}</small>
                  </>
                ),
              },
              {
                label: translate("Remaining", "शेष"),
                value: (b) => b.portions,
                render: (b) => (
                  <>
                    {b.portions}
                    <p>{b.storage}</p>
                  </>
                ),
              },
              {
                label: translate("Status", "स्थिति"),
                value: (b) => b.status,
                render: (b) => <StatusPill status={b.status} />,
              },
              {
                label: translate("Use by", "उपयोग की सीमा"),
                value: (b) => b.end,
                render: (b) => (
                  <SpoilageTimerBadge
                    prepAtIso={b.prep}
                    declaredUseByIso={b.end}
                    category={b.category}
                  />
                ),
              },
              {
                label: translate("Details", "विवरण"),
                value: () => "",
                render: (b) => (
                  <Link className="text-link" to={"/passport/" + b.id}>
                    {translate("Passport", "पासपोर्ट")}
                  </Link>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
