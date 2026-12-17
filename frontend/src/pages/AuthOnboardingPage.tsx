import { useState, type FormEvent } from "react";
import { KeyRound, ShieldCheck, UserPlus } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import type { StorageClass, UserRole } from "../types/annasetu";

export function AuthOnboardingPage() {
  const {
    organisations,
    currentUserEmail,
    setCurrentUserEmail,
    setActiveRole,
    registerOrganisation,
  } = useAnnaSetu();

  const [emailInput, setEmailInput] = useState(currentUserEmail);
  const [issuedMockOtp, setIssuedMockOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [authStatus, setAuthStatus] = useState<string | null>(null);

  const [orgName, setOrgName] = useState("");
  const [orgRole, setOrgRole] = useState<UserRole>("donor");
  const [orgAddress, setOrgAddress] = useState("");
  const [licenseRef, setLicenseRef] = useState("");
  const [contactName, setContactName] = useState("");
  const [isRealOrg, setIsRealOrg] = useState(true);
  const [storageCaps, setStorageCaps] = useState<StorageClass[]>(["HOT_HELD"]);
  const [onboardMsg, setOnboardMsg] = useState<string | null>(null);

  const handleRequestOtp = (e: FormEvent) => {
    e.preventDefault();
    const generated = String(100000 + Math.floor(Math.random() * 899999));
    setIssuedMockOtp(generated);
    setAuthStatus(
      `[DEV/DEMO MOCK OTP] Generated single-use OTP for ${emailInput}. In production, this sends via Resend/WhatsApp and is never displayed in UI.`
    );
  };

  const handleVerifyOtp = (e: FormEvent) => {
    e.preventDefault();
    if (!issuedMockOtp || otpInput.trim() !== issuedMockOtp) {
      setAuthStatus("Invalid or expired OTP. Single-use verification failed.");
      return;
    }
    setCurrentUserEmail(emailInput.trim());
    setIssuedMockOtp(null);
    setOtpInput("");
    setAuthStatus(`Signed in cleanly as ${emailInput.trim()}.`);
  };

  const handleOnboard = (e: FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !orgAddress.trim() || !contactName.trim()) {
      setOnboardMsg("Please fill organisation name, address, and contact person.");
      return;
    }
    const created = registerOrganisation({
      name: isRealOrg ? orgName.trim() : `${orgName.trim()} [SYNTHETIC DEMO]`,
      role: orgRole,
      address: orgAddress.trim(),
      licenseRef: licenseRef.trim() || undefined,
      contactName: contactName.trim(),
      contactEmail: currentUserEmail,
      location: { lat: 26.9124, lng: 75.7873, label: orgAddress.trim() },
      storageCapabilities: storageCaps.length > 0 ? storageCaps : ["AMBIENT"],
      dietarySupported: ["VEG"],
      normalMaxPortions: 300,
      isOpen: true,
      isSynthetic: !isRealOrg,
    });
    setActiveRole(orgRole);
    setOnboardMsg(
      `Submitted ${created.name} (status: PENDING). An Admin must verify before privileged posting or matching.`
    );
    setOrgName("");
    setOrgAddress("");
    setLicenseRef("");
    setContactName("");
  };

  const toggleStorage = (sc: StorageClass) => {
    setStorageCaps((prev) =>
      prev.includes(sc) ? prev.filter((x) => x !== sc) : [...prev, sc]
    );
  };

  return (
    <>
      <SeoHead
        title="OTP Login & Organisation Onboarding — AnnaSetu"
        description="Sign in via OTP and register food donors, verified NGOs, or transport partners."
        path="/auth"
        indexable={false}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h1 className="text-lg font-bold text-stone-950">Email / Mobile OTP Login</h1>
          </div>
          <p className="mt-1 text-xs text-stone-600">
            Active identity: <strong>{currentUserEmail}</strong>
          </p>

          <form onSubmit={handleRequestOtp} className="mt-4 space-y-3">
            <div>
              <label htmlFor="otp-email" className="block text-xs font-semibold text-stone-700">
                Email or Phone Identifier
              </label>
              <input
                id="otp-email"
                type="text"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
            >
              Send Single-Use OTP
            </button>
          </form>

          {issuedMockOtp && (
            <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
              <p className="text-xs font-semibold text-amber-950">
                Flagged Mock OTP (Local Demo Only): <code className="text-base">{issuedMockOtp}</code>
              </p>
              <input
                type="text"
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value)}
                placeholder="Enter 6-digit OTP"
                className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                className="min-h-[44px] w-full rounded-xl bg-amber-800 px-4 text-sm font-bold text-white hover:bg-amber-900"
              >
                Verify OTP &amp; Start Session
              </button>
            </form>
          )}

          {authStatus && (
            <p className="mt-3 rounded-xl bg-stone-100 p-3 text-xs text-stone-800">{authStatus}</p>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-brand-800" aria-hidden="true" />
            <h2 className="text-lg font-bold text-stone-950">Onboard Real or Demo Organisation</h2>
          </div>
          <p className="mt-1 text-xs text-stone-600">
            New organisations enter <strong>PENDING</strong> status until verified by an Admin in the verification queue.
          </p>

          <form onSubmit={handleOnboard} className="mt-4 space-y-3">
            <div>
              <label htmlFor="org-name" className="block text-xs font-semibold text-stone-700">
                Business / NGO Name *
              </label>
              <input
                id="org-name"
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g. Jaipur Seva Bhavan"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="org-role" className="block text-xs font-semibold text-stone-700">
                  Role *
                </label>
                <select
                  id="org-role"
                  value={orgRole}
                  onChange={(e) => setOrgRole(e.target.value as UserRole)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                >
                  <option value="donor">Donor (Hotel/Caterer/Event)</option>
                  <option value="receiver">Receiver (NGO/Shelter/Fridge)</option>
                  <option value="volunteer">Volunteer / Transport</option>
                </select>
              </div>
              <div>
                <label htmlFor="org-license" className="block text-xs font-semibold text-stone-700">
                  FSSAI / Registration Ref
                </label>
                <input
                  id="org-license"
                  type="text"
                  value={licenseRef}
                  onChange={(e) => setLicenseRef(e.target.value)}
                  placeholder="FSSAI or NGO Reg No."
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="org-address" className="block text-xs font-semibold text-stone-700">
                  Address / Zone *
                </label>
                <input
                  id="org-address"
                  type="text"
                  required
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                  placeholder="Zone / Street, Jaipur"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="org-contact" className="block text-xs font-semibold text-stone-700">
                  Contact Person *
                </label>
                <input
                  id="org-contact"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full name"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-stone-700">Storage Capabilities</span>
              <div className="mt-1 flex flex-wrap gap-2">
                {(["HOT_HELD", "CHILLED", "AMBIENT", "FROZEN"] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => toggleStorage(sc)}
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

            <label className="flex items-center gap-2 text-xs text-stone-700">
              <input
                type="checkbox"
                checked={isRealOrg}
                onChange={(e) => setIsRealOrg(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300"
              />
              <span>
                Mark as real pilot organisation (requires legal/FSSAI 2019 verification before live food handling)
              </span>
            </label>

            <button
              type="submit"
              className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
            >
              Submit Organisation for Admin Verification
            </button>
          </form>

          {onboardMsg && (
            <p className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
              {onboardMsg}
            </p>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
          <h2 className="text-base font-bold text-stone-950">Registered Organisations Directory</h2>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {organisations.map((org) => (
            <div key={org.id} className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-stone-900">{org.name}</strong>
                <StatusPill status={org.verificationStatus} />
              </div>
              <p className="mt-1 text-stone-600">
                Role: {org.role} · License: {org.licenseRef ?? "N/A"}
              </p>
              <p className="mt-1 text-stone-500">
                {org.isSynthetic ? "[SYNTHETIC DEMO]" : "Real Partner Record"} · Storage:{" "}
                {org.storageCapabilities.join(", ")}
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
