import { useTranslation } from "../i18n/locale";
import { useState, type FormEvent } from "react";
import { AlertTriangle, CheckCircle2, Coins, ShieldCheck } from "lucide-react";
import { Card, Confirm, Table, Toast, EmptyState, Chart } from "../components/ui";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import type { SponsorFund } from "../types/annasetu";

export function SponsorPortalPage() {
  const translate = useTranslation();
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
        title={translate("Sponsor Portal & Simulated Funding Ledger — AnnaSetu", "प्रायोजक और निधि विवरण — AnnaSetu")}
        description={translate("Simulated CSR pledges, crowdfunding, and route sponsorships with append-only paise ledger.", "CSR, जन सहयोग और मार्ग प्रायोजन का डेमो बहीखाता।")}
        path="/sponsor"
        indexable={false}
      />

      <div className="stack">
        <div className="page-head">
          <h1>{locale === "hi" ? "प्रायोजक निधि" : "Sponsor funds"}</h1>
          <p>{translate("Track contributions, transport costs and settlement history.", "योगदान, परिवहन खर्च और भुगतान देखें।")}</p>
        </div>
        <div className="flex items-start gap-3 rounded-2xl border border-soft tint-warning p-4 text-sm font-bold color-warning">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 color-warning" aria-hidden="true" />
          <div>
            <p>{translate("Simulation: no real money moves.", "डेमो में वास्तविक लेनदेन नहीं होता।")}</p>
            <p className="mt-0.5 text-xs font-normal color-warning">
              {translate("Rescue-cost funding is strictly separated from platform fees. Beneficiaries never pay. No 80G tax certificates are issued for in-kind food.", "वितरण निधि और प्लेटफ़ॉर्म शुल्क अलग हैं। लाभार्थियों से शुल्क नहीं लिया जाता। भोजन दान का 80G प्रमाणपत्र नहीं मिलता।")}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="stack">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 color-success" aria-hidden="true" />
              <h2>{translate("Add a pledge", "योगदान का वादा दर्ज करें")}</h2>
            </div>

            <form onSubmit={handlePledge} className="space-y-3">
              <label className="block text-xs font-semibold">
                {translate("Channel *", "माध्यम *")}
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as SponsorFund["channel"])}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-soft paper px-3 text-sm"
                >
                  <option value="CSR_PLEDGE">
                    {translate("(a) CSR Partner Pledge (Eligible Implementing Partner)", "CSR भागीदार का योगदान")}
                  </option>
                  <option value="PUBLIC_CROWDFUND">{translate("(b) Public Crowdfunding Campaign", "सार्वजनिक जन सहयोग")}</option>
                  <option value="ROUTE_BUNDLE">
                    {translate("(c) Individual Route / Meal-Bundle Sponsorship (₹150/route)", "मार्ग या भोजन प्रायोजन (₹150 प्रति मार्ग)")}
                  </option>
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">
                  {translate("Sponsor / Campaign Name *", "प्रायोजक या अभियान का नाम *")}
                  <input
                    type="text"
                    required
                    value={sponsorName}
                    onChange={(e) => setSponsorName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-soft px-3 text-sm"
                  />
                </label>

                <label className="block text-xs font-semibold">
                  {translate("Simulated Amount (INR ₹) *", "डेमो राशि (₹) *")}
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
                {translate("Add Simulated Pledge (No Real Money)", "डेमो योगदान जोड़ें (वास्तविक धन नहीं)")}
              </button>
            </form>

            {payoutFeedback && <Toast onClose={() => setPayoutFeedback(null)}>{payoutFeedback}</Toast>}
          </Card>

          <Card className="stack">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 color-success" aria-hidden="true" />
              <h2>{translate("Fund balances", "निधि का शेष")}</h2>
            </div>

            <Chart
              title={translate("Available by fund (₹)", "उपलब्ध निधि (₹)")}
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
                    <span className="text-xs subdued">{translate("Available", "उपलब्ध")}</span>
                    <p className="color-success">₹{(f.availablePaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg paper p-2 border border-soft">
                    <span className="text-xs subdued">{translate("Reserved", "आरक्षित")}</span>
                    <p className="color-warning">₹{(f.reservedPaise / 100).toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg paper p-2 border border-soft">
                    <span className="text-xs subdued">{translate("Settled", "भुगतान हुआ")}</span>
                    <p className="color-info">₹{(f.settledPaise / 100).toFixed(2)}</p>
                  </div>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <Card className="stack">
          <h2>{translate("Transport payouts", "परिवहन भुगतान")}</h2>
          <p className="text-xs subdued">
            {translate("Only admins can settle completed transport jobs. Each job can be paid once.", "केवल प्रशासक पूरे हुए काम का एक बार भुगतान कर सकते हैं।")}
          </p>

          {jobs.filter((j) => j.estimatedCostPaise > 0).length === 0 ? (
            <EmptyState title={translate("No payouts due", "कोई भुगतान बाकी नहीं")}>{translate("Paid transport jobs will appear here.", "सशुल्क परिवहन कार्य यहाँ दिखेंगे।")}</EmptyState>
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
                      <strong>{j.driverName}</strong> {translate("· Job", "· कार्य")} {j.id} {translate("· Cost: ₹", "· लागत ₹")}
                      {(j.estimatedCostPaise / 100).toFixed(2)} · <StatusPill status={j.status} />
                    </div>
                    <Confirm
                      variant="primary"
                      title={translate("Settle payout?", "भुगतान करें?")}
                      detail={"Confirm the simulated payout to " + j.driverName + "."}
                      onConfirm={() => {
                        const res = approveJobPayout(j.id, activeRole);
                        setPayoutFeedback(res.message);
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{translate("Approve & Settle Payout", "भुगतान मंज़ूर करें")}</span>
                    </Confirm>
                  </div>
                ))}
            </div>
          )}
        </Card>

        <Card className="stack">
          <h2>{translate("Append-Only Funding Ledger", "निधि का स्थायी बहीखाता")}</h2>
          <Table
            title={translate("ledger entries", "प्रविष्टियाँ")}
            rows={ledgerEntries}
            empty={translate("Add a simulated pledge to start the ledger.","बहीखाता शुरू करने के लिए डेमो योगदान जोड़ें।")}
            filter={(e) => e.state}
            columns={[
              { label: translate("State", "स्थिति"), value: (e) => e.state, render: (e) => <StatusPill status={e.state} /> },
              {
                label: translate("Amount", "राशि"),
                value: (e) => e.amountPaise,
                render: (e) => "₹" + (e.amountPaise / 100).toFixed(2),
              },
              { label: translate("Note", "टिप्पणी"), value: (e) => e.note },
              { label: translate("Reference", "संदर्भ"), value: (e) => e.idempotencyKey },
            ]}
          />
        </Card>
      </div>
    </>
  );
}
