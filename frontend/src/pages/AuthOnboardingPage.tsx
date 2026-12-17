import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { DEMO_ACCOUNTS, getDefaultHomeForRole } from "../lib/rbac";
import type { StorageClass, UserRole } from "../types/annasetu";

export function AuthOnboardingPage() {
  const {
    organisations,
    isAuthenticated,
    activeRole,
    currentUserEmail,
    setCurrentUserEmail,
    setActiveRole,
    loginAsDemoRole,
    logout,
    registerOrganisation,
  } = useAnnaSetu();
  const navigate = useNavigate();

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

      <div className="space-y-6">
        <section className="rounded-2xl border border-emerald-900/15 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-stone-950">
                Demo Role-Based Access Login
              </h1>
              <p className="text-xs text-stone-600">
                Select a role below to test strict role-scoped navigation &amp; dashboards locally.{" "}
                <strong>Admin</strong> has full access to all screens and records.
              </p>
            </div>
            {isAuthenticated && (
              <button
                type="button"
                onClick={logout}
                className="min-h-[40px] rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-stone-800 hover:bg-stone-100"
              >
                Sign Out ({activeRole})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEMO_ACCOUNTS.map((acc) => {
              const isActive = isAuthenticated && activeRole === acc.role;
              return (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => {
                    loginAsDemoRole(acc.role);
                    navigate(getDefaultHomeForRole(acc.role));
                  }}
                  className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                    isActive
                      ? "border-brand-800 bg-brand-50 ring-2 ring-brand-700/20"
                      : "border-stone-200 bg-stone-50 hover:border-brand-700 hover:bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-stone-950">
                        <LogIn className="h-4 w-4 text-brand-800" aria-hidden="true" />
                        {acc.label}
                      </span>
                      {isActive && (
                        <span className="rounded-full bg-brand-800 px-2 py-0.5 text-[10px] font-bold text-white">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] font-mono text-stone-500">{acc.email}</p>
                    <p className="mt-2 text-xs leading-relaxed text-stone-700">{acc.summary}</p>
                  </div>
                  <span className="mt-3 text-xs font-bold text-brand-800">
                    Sign in as {acc.role} →
                  </span>
                </button>
              );
            })}
          </div>
        </section>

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
