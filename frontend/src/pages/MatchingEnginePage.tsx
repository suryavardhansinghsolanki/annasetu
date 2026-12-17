import { useState } from "react";
import { Play, Wallet, Package, Utensils } from "lucide-react";
import { Button, Card, Stat, Select, Chart, Table, Toast, EmptyState } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";

export function MatchingEnginePage() {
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
        title="Smart Matching & 500-Portion Split Engine — AnnaSetu"
        description="Constraint-first matching with hard dietary/storage filters, configurable scoring, and atomic quantity/funding reservations."
        path="/matching"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "भोजन का मिलान" : "Match meals"}</h1>
          <p>Check storage, dietary needs and time limits before reserving a delivery.</p>
        </div>
        <div className="stats">
          <Stat label="Eligible or planned" value={eligibleBatches.length} icon={Package} />
          <Stat
            label="Portions available"
            value={eligibleBatches.reduce((n, b) => n + b.remainingPortions, 0)}
            icon={Utensils}
            tone="warning"
          />
          <Stat
            tone="info"
            label="Available funds · simulated"
            icon={Wallet}
            value={"₹" + (totalAvailPaise / 100).toLocaleString("en-IN")}
          />
        </div>
        <div className="split">
          <Card className="stack">
            <h2>Choose a donation</h2>
            <Select
              label="Donation batch"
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
                  {b.remainingPortions} of {b.totalPortions} {b.unit} <StatusPill status={b.status} />
                </div>
              ))}
            <Button
              disabled={!selectedBatchId}
              onClick={() =>
                planDonationMatch(selectedBatchId, "plan-" + selectedBatchId + "-" + Date.now())
              }
            >
              <Play />
              Run Smart Match &amp; Reserve
            </Button>
            <Button variant="secondary" aria-pressed={exhaustedToggle} onClick={handleToggleExhausted}>
              {exhaustedToggle ? "Restore demo funds" : "Simulate zero funds"}
            </Button>
          </Card>
          <Card>
            <Chart
              title="Matching weights (%)"
              entries={Object.entries(matchingWeights).map(([key, n]) => [
                key.replace(/([A-Z])/g, " $1").toLowerCase(),
                Math.round(n * 100),
              ])}
            />
          </Card>
        </div>
        {lastMatchPlan ? (
          <Card className="stack">
            <h2>Allocation plan</h2>
            {lastMatchPlan.feasible ? (
              <Toast>
                Allocated {lastMatchPlan.totalAllocated} portions across{" "}
                {lastMatchPlan.allocations.length} verified receivers.{" "}
                {lastMatchPlan.unallocatedPortions} unallocated · ₹
                {(lastMatchPlan.totalReservedPaise / 100).toFixed(2)} reserved.
              </Toast>
            ) : (
              <Toast tone="danger">
                {lastMatchPlan.errorCode} · No reservations made. Review the constraints and try again.
              </Toast>
            )}
            <Table
              title="receivers"
              empty="Post receiver demand before starting a match."
              rows={lastMatchPlan.evaluations.map((e) => ({ ...e, id: e.demandId }))}
              filter={(e) => (e.passed ? "Eligible" : "Excluded")}
              columns={[
                { label: "Receiver", value: (e) => e.receiverName },
                {
                  label: "Eligibility",
                  value: (e) => (e.passed ? "Eligible" : e.exclusionReasons.join(", ")),
                  render: (e) =>
                    e.passed ? (
                      <StatusPill status="ELIGIBLE" />
                    ) : (
                      <span className="color-danger">Excluded · {e.exclusionReasons.join(", ")}</span>
                    ),
                },
                { label: "ETA (min)", value: (e) => e.etaMinutes },
                { label: "Score", value: (e) => e.score.toFixed(3) },
                { label: "Portions", value: (e) => e.allocatedPortions },
              ]}
            />
          </Card>
        ) : (
          <EmptyState title="No allocation yet">
            Select a batch and run Smart Match to compare receivers.
          </EmptyState>
        )}
      </div>
    </>
  );
}
