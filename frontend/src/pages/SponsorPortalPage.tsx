import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Coins, ShieldCheck } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import type { SponsorFund } from "../types/annasetu";

export function SponsorPortalPage() {
  const {
    funds,
    ledgerEntries,
    jobs,
    activeRole,
    addSponsorContribution,
    approveJobPayout,
  } = useAnnaSetu();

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
      `Recorded simulated ${channel} pledge of ₹${(paise / 100).toFixed(2)}. No real money moved.`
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

      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400 bg-amber-50 p-4 text-sm font-bold text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p>Simulation: no real money moves.</p>
            <p className="mt-0.5 text-xs font-normal text-amber-900">
              Rescue-cost funding is strictly separated from platform fees. Beneficiaries never pay. No 80G tax certificates are issued for in-kind food.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h1 className="text-lg font-bold text-stone-950">
                Three Simulated Funding Channels
              </h1>
            </div>

            <form onSubmit={handlePledge} className="space-y-3">
              <label className="block text-xs font-semibold text-stone-700">
                Channel *
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SponsorFund["channel"])}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="CSR_PLEDGE">(a) CSR Partner Pledge (Eligible Implementing Partner)</option>
                  <option value="PUBLIC_CROWDFUND">(b) Public Crowdfunding Campaign</option>
                  <option value="ROUTE_BUNDLE">(c) Individual Route / Meal-Bundle Sponsorship (₹150/route)</option>
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-stone-700">
                  Sponsor / Campaign Name *
                  <input
                    type="text"
                    required
                    value={sponsorName}
                    onChange={(e) => setSponsorName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold text-stone-700">
                  Simulated Amount (INR ₹) *
                  <input
                    type="number"
                    min={10}
                    max={100000}
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(Number(e.target.value))}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
              >
                Add Simulated Pledge (No Real Money)
              </button>
            </form>

            {payoutFeedback && (
              <p className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs font-semibold text-sky-950">
                {payoutFeedback}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
              <h2 className="text-lg font-bold text-stone-950">Fund Pool Balances (Integer Paise)</h2>
            </div>

            {funds.map((f) => (
              <div key={f.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-stone-900">{f.sponsorName}</strong>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] border border-stone-200">
                    {f.channel}
                  </span>
                </div>
                <p className="text-stone-600">{f.restriction}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 font-semibold">
                  <div className="rounded-lg bg-white p-2 border border-stone-200">
                    <span className="text-[11px] text-stone-500">Available</span>
                    <p className="text-emerald-800">₹{(f.availablePaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-stone-200">
                    <span className="text-[11px] text-stone-500">Reserved</span>
                    <p className="text-amber-800">₹{(f.reservedPaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg bg-white p-2 border border-stone-200">
                    <span className="text-[11px] text-stone-500">Settled</span>
                    <p className="text-sky-900">₹{(f.settledPaise / 100).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            ))}
          </section>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
          <h2 className="text-base font-bold text-stone-950">
            Job Payout Approval (Role-Separated &amp; Single-Settlement Enforced)
          </h2>
          <p className="text-xs text-stone-600">
            Current role: <strong>{activeRole}</strong>. Drivers/volunteers cannot approve their own payouts; switch role to <strong>Admin</strong> in the header to settle completed paid transport jobs.
          </p>

          {jobs.filter((j) => j.estimatedCostPaise > 0).length === 0 ? (
            <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-600">
              No paid transport jobs pending settlement yet.
            </p>
          ) : (
            <div className="space-y-2">
              {jobs
                .filter((j) => j.estimatedCostPaise > 0)
                .map((j) => (
                  <div
                    key={j.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs"
                  >
                    <div>
                      <strong>{j.driverName}</strong> · Job {j.id} · Cost: ₹
                      {(j.estimatedCostPaise / 100).toFixed(2)} · <StatusPill status={j.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = approveJobPayout(j.id, activeRole);
                        setPayoutFeedback(res.message);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-brand-800 px-3 font-bold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Approve &amp; Settle Payout</span>
                    </button>
                  </div>
                ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-950">Append-Only Funding Ledger</h2>
          <div className="mt-3 space-y-2 text-xs">
            {ledgerEntries.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3"
              >
                <div>
                  <StatusPill status={entry.state} />{" "}
                  <strong className="ml-1">₹{(entry.amountPaise / 100).toFixed(2)}</strong>{" "}
                  <span className="text-stone-700">— {entry.note}</span>
                </div>
                <span className="font-mono text-[11px] text-stone-500">
                  key={entry.idempotencyKey}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
