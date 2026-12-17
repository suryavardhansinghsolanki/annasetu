import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound, Lock, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  ApiClientError,
  forgotPasswordRequest,
  loginWithPassword,
  requestLoginOtp,
  resetPasswordWithOtp,
  signupAccount,
  verifyEmailOtp,
  verifyLoginOtp,
} from "../lib/api";
import { DEMO_ACCOUNTS, getDefaultHomeForRole } from "../lib/rbac";
import type { UserRole } from "../types/annasetu";

type AuthTab = "login" | "signup" | "forgot";

export function AuthOnboardingPage() {
  const {
    isAuthenticated,
    activeRole,
    currentUserEmail,
    currentUserName,
    approvalStatus,
    emailVerified,
    demoEnabled,
    applyAuthUser,
    loginAsDemoRole,
    logout,
  } = useAnnaSetu();
  const navigate = useNavigate();

  const [tab, setTab] = useState<AuthTab>("login");
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password");

  // Login state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginOtpCode, setLoginOtpCode] = useState("");
  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginMockOtp, setLoginMockOtp] = useState<string | null>(null);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Signup state (admin is never selectable!)
  const [signupRole, setSignupRole] = useState<Exclude<UserRole, "admin">>("donor");
  const [fullName, setFullName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [orgName, setOrgName] = useState("");
  const [orgAddress, setOrgAddress] = useState("");
  const [licenseRef, setLicenseRef] = useState("");
  const [vehicleType, setVehicleType] = useState("Two-Wheeler / EV");
  const [serviceArea, setServiceArea] = useState("Jaipur");

  // Email verification step after signup
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyMockPreview, setVerifyMockPreview] = useState<string | null>(null);

  // Forgot/Reset password state
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetOtp, setResetOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetMockOtp, setResetMockOtp] = useState<string | null>(null);

  const handlePasswordLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    setSubmitting(true);
    try {
      const res = await loginWithPassword(loginEmail, loginPassword);
      applyAuthUser(res.user);
      navigate(getDefaultHomeForRole(res.user.role));
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : "Unable to sign in.";
      setAuthError(msg);
      if (err instanceof ApiClientError && err.code === "EMAIL_NOT_VERIFIED") {
        setPendingVerifyEmail(loginEmail.trim().toLowerCase());
        setTab("signup");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestLoginOtp = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    setSubmitting(true);
    try {
      const res = await requestLoginOtp(loginEmail);
      setLoginOtpSent(true);
      setLoginMockOtp(res.mock_otp_preview ?? null);
      setAuthMsg(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Unable to send OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyLoginOtp = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await verifyLoginOtp(loginEmail, loginOtpCode);
      applyAuthUser(res.user);
      navigate(getDefaultHomeForRole(res.user.role));
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Invalid or expired OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    setSubmitting(true);
    try {
      const res = await signupAccount({
        full_name: fullName,
        email: signupEmail,
        password: signupPassword,
        role: signupRole,
        phone: phone || undefined,
        organisation_name:
          signupRole === "donor" || signupRole === "receiver" ? orgName : undefined,
        address: signupRole === "donor" || signupRole === "receiver" ? orgAddress : undefined,
        license_ref: licenseRef || undefined,
        vehicle_type: signupRole === "volunteer" ? vehicleType : undefined,
        service_area: signupRole === "volunteer" ? serviceArea : undefined,
      });
      setPendingVerifyEmail(signupEmail.trim().toLowerCase());
      setVerifyMockPreview(res.mock_otp_preview ?? null);
      setAuthMsg(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Signup failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingVerifyEmail) return;
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await verifyEmailOtp(pendingVerifyEmail, verifyCode);
      applyAuthUser(res.user);
      setPendingVerifyEmail(null);
      setVerifyCode("");
      navigate(getDefaultHomeForRole(res.user.role));
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Email verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await forgotPasswordRequest(forgotEmail);
      setResetOtpSent(true);
      setResetMockOtp(res.mock_otp_preview ?? null);
      setAuthMsg(res.message);
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Could not request reset.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await resetPasswordWithOtp(forgotEmail, resetOtp, newPassword);
      setAuthMsg(res.message);
      setResetOtpSent(false);
      setResetOtp("");
      setNewPassword("");
      setTab("login");
      setLoginEmail(forgotEmail);
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Password reset failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SeoHead
        title="Sign In & Role Registration — AnnaSetu"
        description="Sign in via password or email OTP and register Donor, Receiver, Volunteer, or Safety Reviewer accounts."
        path="/auth"
        indexable={false}
      />

      <div className="space-y-6">
        {isAuthenticated && (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-brand-800" aria-hidden="true" />
                  <h2 className="text-base font-bold text-stone-950">
                    Signed in as {currentUserName} ({activeRole})
                  </h2>
                  <StatusPill status={approvalStatus} />
                </div>
                <p className="text-xs text-stone-700">
                  Email: <strong>{currentUserEmail}</strong> · Verified:{" "}
                  <strong>{emailVerified ? "Yes" : "No"}</strong> · Role enforced by server
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(getDefaultHomeForRole(activeRole))}
                  className="min-h-[42px] rounded-xl bg-brand-800 px-4 text-xs font-bold text-white"
                >
                  Open My Portal →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                  }}
                  className="min-h-[42px] rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-800"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
            <div>
              <h1 className="text-xl font-bold text-stone-950">
                AnnaSetu Account Access &amp; Onboarding
              </h1>
              <p className="text-xs text-stone-600">
                Role permissions and approvals are enforced strictly by the server. Admin accounts cannot self-register.
              </p>
            </div>
            <div className="flex gap-2">
              {(
                [
                  { id: "login", label: "Sign In" },
                  { id: "signup", label: "Sign Up" },
                  { id: "forgot", label: "Reset Password" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setAuthError(null);
                    setAuthMsg(null);
                  }}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs font-bold transition ${
                    tab === item.id
                      ? "bg-brand-800 text-white"
                      : "border border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {authError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-900">
              {authError}
            </div>
          )}
          {authMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950">
              {authMsg}
            </div>
          )}

          {tab === "login" && (
            <div className="space-y-4">
              <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setLoginMethod("password")}
                  className={`rounded-lg px-3 py-1.5 ${
                    loginMethod === "password" ? "bg-white text-brand-900 shadow-sm" : "text-stone-600"
                  }`}
                >
                  <Lock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  Email + Password
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMethod("otp")}
                  className={`rounded-lg px-3 py-1.5 ${
                    loginMethod === "otp" ? "bg-white text-brand-900 shadow-sm" : "text-stone-600"
                  }`}
                >
                  <KeyRound className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  6-Digit Email OTP
                </button>
              </div>

              {loginMethod === "password" ? (
                <form onSubmit={(e) => void handlePasswordLogin(e)} className="max-w-md space-y-3">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-stone-700">
                      Email *
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-stone-700">
                      Password *
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900 disabled:opacity-60"
                  >
                    Sign In with Password
                  </button>
                </form>
              ) : (
                <div className="max-w-md space-y-4">
                  <form onSubmit={(e) => void handleRequestLoginOtp(e)} className="space-y-3">
                    <div>
                      <label htmlFor="otp-email" className="block text-xs font-semibold text-stone-700">
                        Registered Email *
                      </label>
                      <input
                        id="otp-email"
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
                    >
                      Send 6-Digit Login OTP (Valid 5 min)
                    </button>
                  </form>

                  {loginOtpSent && (
                    <form onSubmit={(e) => void handleVerifyLoginOtp(e)} className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
                      {loginMockOtp && (
                        <p className="text-xs font-semibold text-amber-950">
                          [LOCAL MOCK OTP]: <code className="text-base">{loginMockOtp}</code>
                        </p>
                      )}
                      <input
                        type="text"
                        required
                        value={loginOtpCode}
                        onChange={(e) => setLoginOtpCode(e.target.value)}
                        placeholder="Enter 6-digit OTP"
                        className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={submitting}
                        className="min-h-[44px] w-full rounded-xl bg-amber-800 px-4 text-sm font-bold text-white"
                      >
                        Verify OTP &amp; Sign In
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === "signup" && !pendingVerifyEmail && (
            <form onSubmit={(e) => void handleSignup(e)} className="max-w-xl space-y-4">
              <div>
                <span className="block text-xs font-semibold text-stone-700">Select Your Role *</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(
                    [
                      { id: "donor", label: "Donor" },
                      { id: "receiver", label: "Receiver / NGO" },
                      { id: "volunteer", label: "Volunteer" },
                      { id: "safety_reviewer", label: "Safety Reviewer" },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSignupRole(r.id)}
                      className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold ${
                        signupRole === r.id
                          ? "border-brand-800 bg-brand-50 text-brand-950"
                          : "border-stone-300 bg-white text-stone-700"
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {signupRole !== "donor" && (
                  <p className="mt-1.5 text-[11px] text-amber-800">
                    Note: Receiver, Volunteer, and Safety Reviewer accounts require Admin approval after email verification.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-name" className="block text-xs font-semibold text-stone-700">
                    Full Name *
                  </label>
                  <input
                    id="su-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="su-email" className="block text-xs font-semibold text-stone-700">
                    Email *
                  </label>
                  <input
                    id="su-email"
                    type="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="su-pw" className="block text-xs font-semibold text-stone-700">
                    Password (min 8 chars) *
                  </label>
                  <input
                    id="su-pw"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="su-phone" className="block text-xs font-semibold text-stone-700">
                    Mobile Phone (optional)
                  </label>
                  <input
                    id="su-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91..."
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
              </div>

              {(signupRole === "donor" || signupRole === "receiver") && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="su-org" className="block text-xs font-semibold text-stone-700">
                      Organisation / Kitchen Name *
                    </label>
                    <input
                      id="su-org"
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="su-addr" className="block text-xs font-semibold text-stone-700">
                      City / Zone Address *
                    </label>
                    <input
                      id="su-addr"
                      type="text"
                      required
                      value={orgAddress}
                      onChange={(e) => setOrgAddress(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                </div>
              )}

              {signupRole === "volunteer" && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="su-veh" className="block text-xs font-semibold text-stone-700">
                      Vehicle Type
                    </label>
                    <input
                      id="su-veh"
                      type="text"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="su-area" className="block text-xs font-semibold text-stone-700">
                      Service Area
                    </label>
                    <input
                      id="su-area"
                      type="text"
                      value={serviceArea}
                      onChange={(e) => setServiceArea(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="su-lic" className="block text-xs font-semibold text-stone-700">
                  {signupRole === "safety_reviewer"
                    ? "Food Safety Qualification / Ref"
                    : "FSSAI / NGO / ID Reference (optional)"}
                </label>
                <input
                  id="su-lic"
                  type="text"
                  value={licenseRef}
                  onChange={(e) => setLicenseRef(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-800 px-4 text-sm font-bold text-white hover:bg-brand-900"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Create {signupRole} Account &amp; Verify Email
              </button>
            </form>
          )}

          {tab === "signup" && pendingVerifyEmail && (
            <form onSubmit={(e) => void handleVerifyEmail(e)} className="max-w-md space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
              <h2 className="text-sm font-bold text-amber-950">
                Verify Email: {pendingVerifyEmail}
              </h2>
              {verifyMockPreview && (
                <p className="text-xs font-semibold text-amber-900">
                  [LOCAL MOCK VERIFICATION OTP]: <code className="text-base">{verifyMockPreview}</code>
                </p>
              )}
              <input
                type="text"
                required
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="Enter 6-digit email verification code"
                className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-white px-3 text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-xl bg-amber-800 px-4 text-sm font-bold text-white"
              >
                Confirm Email Code
              </button>
            </form>
          )}

          {tab === "forgot" && (
            <div className="max-w-md space-y-4">
              <form onSubmit={(e) => void handleForgotPassword(e)} className="space-y-3">
                <div>
                  <label htmlFor="fg-email" className="block text-xs font-semibold text-stone-700">
                    Registered Email *
                  </label>
                  <input
                    id="fg-email"
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white"
                >
                  Send Password Reset OTP
                </button>
              </form>

              {resetOtpSent && (
                <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
                  {resetMockOtp && (
                    <p className="text-xs font-semibold text-amber-900">
                      [LOCAL MOCK RESET OTP]: <code>{resetMockOtp}</code>
                    </p>
                  )}
                  <input
                    type="text"
                    required
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value)}
                    placeholder="6-digit reset OTP"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 8 chars)"
                    className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white px-3 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-xl bg-brand-800 px-4 text-sm font-bold text-white"
                  >
                    Reset Password
                  </button>
                </form>
              )}
            </div>
          )}
        </section>

        {demoEnabled && (
          <section className="rounded-2xl border border-amber-300 bg-amber-50/40 p-5 shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-bold text-stone-950">
                Local-Only Demo Accounts (Disabled in Production)
              </h2>
              <p className="text-xs text-stone-600">
                Quick sign-in against the local server for each of the 5 roles ([LOCAL DEMO ONLY]). Automatically hidden and disabled when running in production.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEMO_ACCOUNTS.map((acc) => {
                const isActive = isAuthenticated && activeRole === acc.role;
                return (
                  <button
                    key={acc.role}
                    type="button"
                    onClick={() => {
                      void (async () => {
                        const u = await loginAsDemoRole(acc.role);
                        if (u) navigate(getDefaultHomeForRole(u.role));
                      })();
                    }}
                    className={`flex flex-col justify-between rounded-xl border p-4 text-left transition ${
                      isActive
                        ? "border-brand-800 bg-brand-50 ring-2 ring-brand-700/20"
                        : "border-stone-200 bg-white hover:border-brand-700"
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
        )}
      </div>
    </>
  );
}
