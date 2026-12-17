import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Coins, ShieldCheck } from "lucide-react";
import { Card, Confirm, Table, Toast, EmptyState, Chart } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import type { SponsorFund } from "../types/annasetu";

export function SponsorPortalPage() {
  const { locale, funds, ledgerEntries, jobs, activeRole, addSponsorContribution, approveJobPayout } =
    useAnnaSetu();

  const [sponsorName, setSponsorName] = useState("Jaipur Hospitality CSR [SYNTHETIC DEMO]");
  const [channel, setChannel] = useState<SponsorFund["channel"]>("CSR_PLEDGE");
  const [amountRupees, setAmountRupees] = useState(500);
  const [payoutFeedback, setPayoutFeedback] = useState<string | null>(null);

  const handlePledge = (e: FormEvent) => {
    e.preventDefault();
    const targetFund = funds[0]?.id ?? "fund-csr-1";
    const paise = Math.max(100, Math.round(amountRupees * 100));
    addSponsorContribution(targetFund, paise, sponsorName.trim() || "Anonymous Sponsor", channel);
    setPayoutFeedback(
      `Recorded simulated ${channel} pledge of ₹${(paise / 100).toFixed(2)}. No real money moved.`,
    );
  };

  return (
    <>
      <SeoHead
        title="Sponsor Portal & Simulated Funding Ledger — AnnaSetu"
        description="Simulated CSR pledges, crowdfunding, and route sponsorships with append-only paise ledger."
        path="/sponsor"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "प्रायोजक निधि" : "Sponsor funds"}</h1>
          <p>Track contributions, transport costs and settlement history.</p>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-soft tint-warning p-4 text-sm font-bold color-warning">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 color-warning" aria-hidden="true" />
          <div>
            <p>Simulation: no real money moves.</p>
            <p className="mt-0.5 text-xs font-normal color-warning">
              Rescue-cost funding is strictly separated from platform fees. Beneficiaries never pay. No
              80G tax certificates are issued for in-kind food.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="stack">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 color-success" aria-hidden="true" />
              <h2>Add a pledge</h2>
            </div>

            <form onSubmit={handlePledge} className="space-y-3">
              <label className="block text-xs font-semibold">
                Channel *
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SponsorFund["channel"])}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                >
                  <option value="CSR_PLEDGE">
                    (a) CSR Partner Pledge (Eligible Implementing Partner)
                  </option>
                  <option value="PUBLIC_CROWDFUND">(b) Public Crowdfunding Campaign</option>
                  <option value="ROUTE_BUNDLE">
                    (c) Individual Route / Meal-Bundle Sponsorship (₹150/route)
                  </option>
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  Sponsor / Campaign Name *
                  <input
                    type="text"
                    required
                    value={sponsorName}
                    onChange={(e) => setSponsorName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  Simulated Amount (INR ₹) *
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl action-fill px-4 text-sm font-bold text-white"
              >
                Add Simulated Pledge (No Real Money)
              </button>
            </form>

            {payoutFeedback && <Toast onClose={() => setPayoutFeedback(null)}>{payoutFeedback}</Toast>}
          </Card>

          <Card className="stack">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 color-success" aria-hidden="true" />
              <h2>Fund balances</h2>
            </div>

            <Chart
              title="Available by fund (₹)"
              entries={funds.map((f) => [f.channel.replaceAll("_", " "), f.availablePaise / 100])}
            />
            {funds.map((f) => (
              <div key={f.id} className="rounded-xl border border-soft tint p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <strong>{f.sponsorName}</strong>
                  <span className="rounded-full paper px-2 py-0.5 font-mono text-xs border border-soft">
                    {f.channel}
                  </span>
                </div>
                <p className="subdued">{f.restriction}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-semibold">
                  <div className="rounded-lg paper p-2 border border-soft">
                    <span className="text-xs subdued">Available</span>
                    <p className="color-success">₹{(f.availablePaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg paper p-2 border border-soft">
                    <span className="text-xs subdued">Reserved</span>
                    <p className="color-warning">₹{(f.reservedPaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg paper p-2 border border-soft">
                    <span className="text-xs subdued">Settled</span>
                    <p className="color-info">₹{(f.settledPaise / 100).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <Card className="stack">
          <h2>Transport payouts</h2>
          <p className="text-xs subdued">
            Only admins can settle completed transport jobs. Each job can be paid once.
          </p>

          {jobs.filter((j) => j.estimatedCostPaise > 0).length === 0 ? (
            <EmptyState title="No payouts due">Paid transport jobs will appear here.</EmptyState>
          ) : (
            <div className="space-y-2">
              {jobs
                .filter((j) => j.estimatedCostPaise > 0)
                .map((j) => (
                  <div
                    key={j.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-soft tint p-3 text-xs"
                  >
                    <div>
                      <strong>{j.driverName}</strong> · Job {j.id} · Cost: ₹
                      {(j.estimatedCostPaise / 100).toFixed(2)} · <StatusPill status={j.status} />
                    </div>
                    <Confirm
                      variant="primary"
                      title="Settle payout?"
                      detail={"Confirm the simulated payout to " + j.driverName + "."}
                      onConfirm={() => {
                        const res = approveJobPayout(j.id, activeRole);
                        setPayoutFeedback(res.message);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve &amp; Settle Payout</span>
                    </Confirm>
                  </div>
                ))}
            </div>
          )}
        </Card>

        <Card className="stack">
          <h2>Append-Only Funding Ledger</h2>
          <Table
            title="ledger entries"
            rows={ledgerEntries}
            empty="Add a simulated pledge to start the ledger."
            filter={(e) => e.state}
            columns={[
              { label: "State", value: (e) => e.state, render: (e) => <StatusPill status={e.state} /> },
              {
                label: "Amount",
                value: (e) => e.amountPaise,
                render: (e) => "₹" + (e.amountPaise / 100).toFixed(2),
              },
              { label: "Note", value: (e) => e.note },
              { label: "Reference", value: (e) => e.idempotencyKey },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
