import { useTranslation } from "../i18n/locale";
import { useState } from "react";
import { Play, Wallet, Package, Utensils } from "lucide-react";
import { Button, Card, Stat, Select, Chart, Table, Toast, EmptyState } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function MatchingEnginePage() {
  const translate = useTranslation();
  const {
    locale,
    batches,
    funds,
    lastMatchPlan,
    matchingWeights,
    planDonationMatch,
    setFundsExhaustedDemo,
  } = useAnnaSetu();

  const eligibleBatches = batches.filter((b) => b.status === "ELIGIBLE" || b.status === "PLANNED");
  const [selectedBatchId, setSelectedBatchId] = useState(eligibleBatches[0]?.id ?? batches[0]?.id ?? "");
  const [exhaustedToggle, setExhaustedToggle] = useState(false);

  const totalAvailPaise = funds.reduce((s, f) => s + f.availablePaise, 0);

  const handleToggleExhausted = () => {
    const next = !exhaustedToggle;
    setExhaustedToggle(next);
    setFundsExhaustedDemo(next);
  };

  return (
    <>
      <SeoHead
        title={translate("Smart Matching & 500-Portion Split Engine — AnnaSetu", "भोजन मिलान — AnnaSetu")}
        description={translate("Constraint-first matching with hard dietary/storage filters, configurable scoring, and atomic quantity/funding reservations.", "आहार, भंडारण और निधि के आधार पर आवंटन।")}
        path="/matching"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "भोजन का मिलान" : translate("Match meals", "भोजन आवंटन")}</h1>
          <p>{translate("Check storage, dietary needs and time limits before reserving a delivery.", "डिलीवरी आरक्षित करने से पहले भंडारण, आहार और समय सीमा जाँचें।")}</p>
        </div>
        <div className="stats">
          <Stat label={translate("Eligible or planned", "पात्र या नियोजित")} value={eligibleBatches.length} icon={Package} />
          <Stat
            label={translate("Portions available", "उपलब्ध थालियाँ")}
            value={eligibleBatches.reduce((n, b) => n + b.remainingPortions, 0)}
            icon={Utensils}
            tone="warning"
          />
          <Stat
            tone="info"
            label={translate("Available funds · simulated", "उपलब्ध निधि · डेमो")}
            icon={Wallet}
            value={"₹" + (totalAvailPaise / 100).toLocaleString("en-IN")}
          />
        </div>
        <div className="split">
          <Card className="stack">
            <h2>{translate("Choose a donation", "दान चुनें")}</h2>
            <Select
              label={translate("Donation batch", "दान का बैच")}
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.foodName}
                </option>
              ))}
            </Select>
            {batches
              .filter((b) => b.id === selectedBatchId)
              .map((b) => (
                <div className="row" key={b.id}>
                  {b.remainingPortions} {translate("of", "में से")} {b.totalPortions} {b.unit} <StatusPill status={b.status} />
                </div>
              ))}
            <Button
              disabled={!selectedBatchId}
              onClick={() =>
                planDonationMatch(selectedBatchId, "plan-" + selectedBatchId + "-" + Date.now())
              }
            >
              <Play />
              {translate("Run Smart Match & Reserve", "मिलान करके आरक्षित करें")}
            </Button>
            <Button variant="secondary" aria-pressed={exhaustedToggle} onClick={handleToggleExhausted}>
              {exhaustedToggle ? translate("Restore demo funds", "डेमो निधि बहाल करें") : translate("Simulate zero funds", "शून्य निधि आज़माएँ")}
            </Button>
          </Card>
          <Card>
            <Chart
              title={translate("Matching weights (%)", "मिलान के भार (%)")}
              entries={Object.entries(matchingWeights).map(([key, n]) => [
                key.replace(/([A-Z])/g, " $1").toLowerCase(),
                Math.round(n * 100),
              ])}
            />
          </Card>
        </div>
        {lastMatchPlan ? (
          <Card className="stack">
            <h2>{translate("Allocation plan", "आवंटन योजना")}</h2>
            {lastMatchPlan.feasible ? (
              <Toast>
                {translate("Allocated", "आवंटित")} {lastMatchPlan.totalAllocated} {translate("portions across", "थालियाँ ·")}{" "}
                {lastMatchPlan.allocations.length} {translate("verified receivers.", "सत्यापित प्राप्तकर्ता।")}{" "}
                {lastMatchPlan.unallocatedPortions} {translate("unallocated · ₹", "शेष · ₹")}
                {(lastMatchPlan.totalReservedPaise / 100).toFixed(2)} {translate("reserved.", "आरक्षित।")}
              </Toast>
            ) : (
              <Toast tone="danger">
                {lastMatchPlan.errorCode} {translate("· No reservations made. Review the constraints and try again.", "· कोई आरक्षण नहीं हुआ। शर्तें जाँचकर फिर कोशिश करें।")}
              </Toast>
            )}
            <Table
              title={translate("receivers", "प्राप्तकर्ता")}
              empty={translate("Post receiver demand before starting a match.","मिलान से पहले माँग दर्ज करें।")}
              rows={lastMatchPlan.evaluations.map((e) => ({ ...e, id: e.demandId }))}
              filter={(e) => (e.passed ? translate("Eligible", "पात्र") : "Excluded")}
              columns={[
                { label: translate("Receiver", "प्राप्तकर्ता"), value: (e) => e.receiverName },
                {
                  label: translate("Eligibility", "पात्रता"),
                  value: (e) => (e.passed ? translate("Eligible", "पात्र") : e.exclusionReasons.join(", ")),
                  render: (e) =>
                    e.passed ? (
                      <StatusPill status="ELIGIBLE" />
                    ) : (
                      <span className="color-danger">{translate("Excluded ·", "अपात्र ·")} {e.exclusionReasons.join(", ")}</span>
                    ),
                },
                { label: translate("ETA (min)", "समय (मिनट)"), value: (e) => e.etaMinutes },
                { label: translate("Score", "अंक"), value: (e) => e.score.toFixed(3) },
                { label: translate("Portions", "थालियाँ"), value: (e) => e.allocatedPortions },
              ]}
            />
          </Card>
        ) : (
          <EmptyState title={translate("No allocation yet", "अभी कोई आवंटन नहीं")}>
            {translate("Select a batch and run Smart Match to compare receivers.", "प्राप्तकर्ताओं की तुलना के लिए बैच चुनकर मिलान करें।")}
          </EmptyState>
        )}
      </div>
    </>
  );
}
