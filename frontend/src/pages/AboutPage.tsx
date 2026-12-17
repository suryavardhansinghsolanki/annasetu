import { FileCheck2, Lock, ShieldCheck } from "lucide-react";
import { SeoHead } from "../components/SeoHead";

export function AboutPage() {
  return (
    <>
      <SeoHead
        title="Safety, Privacy & Legal Governance — AnnaSetu"
        description="AnnaSetu food safety boundaries, OWASP ASVS security architecture, data minimisation, and FSSAI 2019 alignment checklist."
        path="/about"
        indexable={true}
      />

      <div className="space-y-6">
        <article className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-brand-800" aria-hidden="true" />
            <h1 className="text-xl font-bold text-stone-950">
              Safety, Privacy &amp; Governance Principles
            </h1>
          </div>

          <p className="text-sm leading-relaxed text-stone-700">
            AnnaSetu is a 100% software coordination and traceability layer. It does not build custom IoT hardware, does not claim continuous sensor telemetry, and never certifies food safety from photos or timers alone.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                <FileCheck2 className="h-4 w-4 text-brand-800" aria-hidden="true" />
                <span>Food Safety Gate</span>
              </div>
              <ul className="list-disc pl-5 text-xs leading-relaxed text-stone-700 space-y-1">
                <li>Food already served or plated to customers is strictly rejected.</li>
                <li>Rule engine defaults (4h cooked staples, 2h high-risk, 12h bakery, 24h sealed) are pilot defaults requiring FSSAI 2019 review.</li>
                <li>Every eligible batch still requires human Safety Reviewer approval (fail-closed) before dispatch.</li>
              </ul>
            </section>

            <section className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-stone-900">
                <Lock className="h-4 w-4 text-brand-800" aria-hidden="true" />
                <span>Privacy &amp; OWASP Security</span>
              </div>
              <ul className="list-disc pl-5 text-xs leading-relaxed text-stone-700 space-y-1">
                <li>Beneficiaries never pay; no 80G tax-exemption certificates are issued for in-kind food.</li>
                <li>Private beneficiary addresses and photos are hidden from public views and search crawlers.</li>
                <li>Pickup OTPs and delivery QR tokens are purpose-bound, expiring, single-use, and hashed at rest.</li>
              </ul>
            </section>
          </div>
        </article>
      </div>
    </>
  );
}
