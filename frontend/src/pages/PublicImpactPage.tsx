import { useTranslation } from "../i18n/locale";
import { useEffect, useState } from "react";
import { HandPlatter, Package, Truck, Utensils, Leaf } from "lucide-react";
import { Card, Stat, Chart, Input, Toast } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { fetchPublicImpact, type PublicImpactSummary } from "../lib/api";

export function PublicImpactPage() {
  const translate = useTranslation();
  const { demoEnabled, locale, batches, allocations, jobs } = useAnnaSetu();
  const [kgPerMeal, setKgPerMeal] = useState(0.35);
  const [co2ePerKg, setCo2ePerKg] = useState(2.5);
  const [serverImpact, setServerImpact] = useState<PublicImpactSummary | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublicImpact().then((res) => {
      if (active && res) {
        setServerImpact(res);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const useServerMetrics = !demoEnabled && serverImpact !== null;
  const offeredPortions = useServerMetrics
    ? serverImpact.offered_portions
    : batches.reduce((s, b) => s + b.totalPortions, 0);
  const allocatedPortions = useServerMetrics
    ? serverImpact.allocated_portions
    : allocations.reduce((s, a) => s + a.allocatedPortions, 0);
  const pickedUpPortions = jobs
    .filter((j) => j.status === "PICKED_UP" || j.status === "DELIVERED")
    .reduce((s, j) => {
      const alloc = allocations.find((a) => a.id === j.allocationId);
      return s + (alloc?.allocatedPortions ?? 0);
    }, 0);
  const confirmedDeliveredPortions = useServerMetrics
    ? serverImpact.confirmed_meals_saved
    : allocations
        .filter((a) => a.status === "DELIVERED")
        .reduce((s, a) => s + a.deliveredPortions, 0);

  const rejectedCount = useServerMetrics
    ? serverImpact.rejected_batches
    : batches.filter((b) => b.status === "REJECTED").length;
  const recalledCount = batches.filter((b) => b.status === "RECALLED").length;
  const kgPrevented = Number((confirmedDeliveredPortions * kgPerMeal).toFixed(1));
  const co2eAvoided = Number((kgPrevented * co2ePerKg).toFixed(1));

  const t = (en: string, hi: string) => (locale === "hi" ? hi : en);
  const stages: [string, number][] = [
    [t("Offered", "उपलब्ध"), offeredPortions],
    [t("Allocated", "आवंटित"), allocatedPortions],
    [t("Picked up", "पिकअप"), useServerMetrics ? serverImpact.confirmed_meals_saved : pickedUpPortions],
    [t("Delivered", "वितरित"), confirmedDeliveredPortions],
  ];
  return (
    <>
      <SeoHead
        title={translate("Public Impact Ledger — AnnaSetu", "सार्वजनिक प्रभाव — AnnaSetu")}
        description={translate("Aggregate verified meal deliveries, food waste prevented, and safety rejections. Beneficiary addresses and personal details are strictly redacted.", "पुष्ट डिलीवरी, बचा भोजन और अस्वीकृत बैच। निजी विवरण गोपनीय हैं।")}
        path="/impact"
        indexable={true}
      />
      <div className="public-page">
        <div className="page-head">
          <div className="eyebrow">
            {demoEnabled
              ? t("Jaipur pilot · Synthetic demo data", "जयपुर पायलट · उदाहरण के आँकड़े")
              : useServerMetrics
                ? t("Live verified network totals", "लाइव सत्यापित नेटवर्क आँकड़े")
                : t("Session totals", "सत्र के आँकड़े")}
          </div>
          <h1>{t("Our impact", "हमारा प्रभाव")}</h1>
          <p>
            {t(
              "Only meals confirmed by a receiver count as rescued. Names and addresses are private.",
              "प्राप्तकर्ता की पुष्टि के बाद ही भोजन को बचाया गया मानते हैं। नाम और पते निजी हैं।",
            )}
          </p>
        </div>
        <div className="stats">
          {stages.map(([label, n], i) => (
            <Stat
              key={label}
              icon={[HandPlatter, Package, Truck, Utensils][i]}
              label={label}
              value={n}
              tone={i === 2 ? "info" : i === 1 ? "warning" : "success"}
            />
          ))}
        </div>
        <div className="split">
          <Card className="stack">
            <Chart title={t("Meal portions by stage", "चरण के अनुसार थालियाँ")} entries={stages} />
            <Toast tone="warning">
              {rejectedCount} {t("rejected batches", "अस्वीकृत बैच")} · {recalledCount}{" "}
              {t("recalls", "वापस बुलाए गए")}
            </Toast>
          </Card>
          <Card className="stack">
            <h2 className="actions">
              <Leaf />
              {t("Estimated savings", "अनुमानित बचत")}
            </h2>
            <div className="impact-values">
              <div>
                <strong>{kgPrevented} {translate("kg", "किलो")}</strong>
                {t("Food waste prevented", "भोजन बचाया")}
              </div>
              <div>
                <strong>{co2eAvoided} {translate("kg", "किलो")}</strong>
                {t("CO₂e avoided", "CO₂e की बचत")}
              </div>
            </div>
            <p className="muted">
              {t(
                "Estimates use confirmed deliveries and pilot assumptions. Validate the factors before external reporting.",
                "अनुमान पुष्ट डिलीवरी और पायलट मान्यताओं पर आधारित हैं। बाहरी रिपोर्ट से पहले जाँचें।",
              )}
            </p>
            <Input
              label={t("Average weight per meal (kg)", "प्रति थाली औसत वज़न (किलो)")}
              type="number"
              step={0.05}
              min={0.1}
              max={2}
              value={kgPerMeal}
              onChange={(e) => setKgPerMeal(Number(e.target.value) || 0.35)}
            />
            <Input
              label={t("Emissions per kg of food (kg CO₂e)", "प्रति किलो भोजन का उत्सर्जन (किलो CO₂e)")}
              type="number"
              step={0.1}
              min={0.5}
              max={10}
              value={co2ePerKg}
              onChange={(e) => setCo2ePerKg(Number(e.target.value) || 2.5)}
            />
          </Card>
        </div>
      </div>
    </>
  );
}
