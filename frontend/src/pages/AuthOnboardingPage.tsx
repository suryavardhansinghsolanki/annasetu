import { useTranslation } from "../i18n/locale";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  KeyRound,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  HandPlatter,
  Building2,
  Bike,
  ShieldCheck,
} from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { StatusPill } from "../components/StatusPill";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import {
  ApiClientError,
  forgotPasswordRequest,
  loginWithPassword,
  requestLoginOtp,
  resendVerificationOtp,
  resetPasswordWithOtp,
  signupAccount,
  verifyEmailOtp,
  verifyLoginOtp,
} from "../lib/api";
import { getDefaultHomeForRole } from "../lib/rbac";
import type { UserRole } from "../types/annasetu";

import { Brand, BridgeScene, DemoAccounts, ImpactCount, Preferences } from "../components/Brand";
import { Button, Input, Toast, Tabs, Card } from "../components/ui";
import "./auth.css";

function CodeBoxes({
  value,
  set,
  hi,
  placeholder,
}: {
  value: string;
  set: (s: string) => void;
  hi: boolean;
  placeholder: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const put = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 6);
    if (!digits && raw) return;
    const i = digits.length === 6 ? 0 : index;
    const next = value.padEnd(6, " ").split("");
    if (!digits) next[i] = " ";
    else for (let j = 0; j < digits.length && i + j < 6; j++) next[i + j] = digits[j];
    set(next.join("").trimEnd());
    refs.current[Math.min(i + digits.length, 5)]?.focus();
  };
  return (
    <fieldset>
      <legend>{hi ? "6 अंकों का कोड" : "6-digit code"}</legend>
      <div className="code-boxes">
        {Array.from({ length: 6 }, (_, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-label={(hi ? "अंक " : "Digit ") + (i + 1)}
            placeholder={i === 0 ? placeholder : undefined}
            autoFocus={!i}
            inputMode="numeric"
            autoComplete={i ? "off" : "one-time-code"}
            required
            pattern="[0-9]"
            value={value[i]?.trim() || ""}
            onFocus={(e) => e.currentTarget.select()}
            onPaste={(e) => {
              e.preventDefault();
              put(i, e.clipboardData.getData("text"));
            }}
            onChange={(e) =>
              put(i, e.target.value.length === 2 ? e.target.value.slice(-1) : e.target.value)
            }
            onKeyDown={(e) => {
              if ((e.key === "Backspace" && !value[i]?.trim()) || e.key === "ArrowLeft")
                refs.current[i - 1]?.focus();
              if (e.key === "ArrowRight") refs.current[i + 1]?.focus();
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}
function Password({
  value,
  set,
  hi,
  fresh = false,
}: {
  value: string;
  set: (v: string) => void;
  hi: boolean;
  fresh?: boolean;
}) {
  const translate = useTranslation();
  const [visible, show] = useState(false);
  const strength =
    value.length < 8
      ? 1
      : 2 +
        Number(/[A-Z]/.test(value) && /[a-z]/.test(value)) +
        Number(/\d/.test(value) && /[^a-zA-Z0-9]/.test(value));
  return (
    <div>
      <Input
        icon={Lock}
        label={
          hi
            ? fresh
              ? "पासवर्ड (कम से कम 8 अक्षर) *"
              : "पासवर्ड *"
            : fresh
              ? "Password (min 8 chars) *"
              : "Password *"
        }
        required
        minLength={fresh ? 8 : undefined}
        type={visible ? "text" : "password"}
        placeholder={hi ? "अपना पासवर्ड दर्ज करें" : "Enter your password"}
        value={value}
        onChange={(e) => set(e.target.value)}
        autoComplete={fresh ? "new-password" : "current-password"}
        suffix={
          <Button
            variant="ghost"
            aria-label={
              hi ? (visible ? "पासवर्ड छिपाएँ" : "पासवर्ड देखें") : visible ? "Hide password" : "Show password"
            }
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        }
      />
      {fresh && value && (
        <div className="strength" role="status">
          <meter
            min={0}
            max={4}
            low={2}
            high={3}
            optimum={4}
            value={strength}
            aria-label={translate("Password strength", "पासवर्ड की मज़बूती")}
          />
          {
            (hi
              ? ["", "बहुत छोटा", "सामान्य", "अच्छा", "मज़बूत"]
              : ["", "Too short", "Fair", "Good", "Strong"])[strength]
          }
        </div>
      )}
    </div>
  );
}
const roles = [
  ["donor", HandPlatter, "Donor", "दानदाता", "Share surplus meals", "अतिरिक्त भोजन दें"],
  ["receiver", Building2, "Receiver", "प्राप्तकर्ता", "Request meals", "भोजन माँगें"],
  ["volunteer", Bike, "Volunteer", "स्वयंसेवक", "Deliver food", "भोजन पहुँचाएँ"],
  [
    "safety_reviewer",
    ShieldCheck,
    "Safety Reviewer",
    "सुरक्षा समीक्षक",
    "Review food safety",
    "सुरक्षा की समीक्षा करें",
  ],
] as const;
type AuthTab = "login" | "signup" | "forgot";

export function AuthOnboardingPage() {
  const translate = useTranslation();
  const {
    isAuthenticated,
    activeRole,
    currentUserEmail,
    currentUserName,
    approvalStatus,
    emailVerified,
    locale,
    applyAuthUser,
    demoEnabled,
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
      setSeconds(60);
      setLoginOtpCode("");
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
        organisation_name: signupRole === "donor" || signupRole === "receiver" ? orgName : undefined,
        address: signupRole === "donor" || signupRole === "receiver" ? orgAddress : undefined,
        license_ref: licenseRef || undefined,
        vehicle_type: signupRole === "volunteer" ? vehicleType : undefined,
        service_area: signupRole === "volunteer" ? serviceArea : undefined,
      });
      setPendingVerifyEmail(signupEmail.trim().toLowerCase());
      setSeconds(60);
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

  const handleResendVerifyEmail = async () => {
    if (!pendingVerifyEmail) return;
    setAuthError(null);
    setAuthMsg(null);
    setSubmitting(true);
    try {
      const res = await resendVerificationOtp(pendingVerifyEmail);
      setSeconds(60);
      setVerifyCode("");
      setVerifyMockPreview(res.mock_otp_preview ?? null);
      if (res.delivered) {
        setAuthMsg(res.message);
      } else {
        setAuthError(res.message);
      }
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : "Could not resend verification code.");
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
      setSeconds(60);
      setResetOtp("");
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

  const hi = locale === "hi";
  const t = (en: string, hindi: string) => (hi ? hindi : en);
  const [seconds, setSeconds] = useState(0),
    [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  const login = tab === "login",
    signup = tab === "signup",
    forgot = tab === "forgot",
    otp = login && loginMethod === "otp";
  const verifying = signup && !!pendingVerifyEmail;
  const checkCode = verifying || (otp && loginOtpSent) || (forgot && resetOtpSent);
  const email = login ? loginEmail : forgot ? forgotEmail : pendingVerifyEmail || signupEmail;
  const setEmail = login ? setLoginEmail : forgot ? setForgotEmail : setSignupEmail;
  const preview = verifying ? verifyMockPreview : forgot ? resetMockOtp : loginMockOtp;
  const send = verifying
    ? handleResendVerifyEmail
    : forgot
      ? handleForgotPassword
      : handleRequestLoginOtp;
  const change = (v: AuthTab) => {
    setTab(v);
    setAuthError(null);
    setAuthMsg(null);
    setInvalid(false);
    setLoginOtpSent(false);
    setResetOtpSent(false);
    setLoginMethod("password");
    setPendingVerifyEmail(null);
    setVerifyCode("");
    setVerifyMockPreview(null);
  };
  const title = isAuthenticated
    ? t("Your account", "आपका खाता")
    : checkCode
      ? t("Check your inbox", "अपना इनबॉक्स देखें")
      : forgot
        ? t("Reset password", "पासवर्ड बदलें")
        : signup
          ? t("Join AnnaSetu", "अन्नसेतु से जुड़ें")
          : otp
            ? t("Login with OTP", "ओटीपी से लॉगिन करें")
            : t("Welcome back", "फिर से स्वागत है");
  const button = verifying
    ? t("Confirm Email Code", "ईमेल कोड की पुष्टि करें")
    : signup
      ? t(
          "Create " + signupRole.replace("_", " ") + " account & verify email",
          "खाता बनाएँ और ईमेल सत्यापित करें",
        )
      : checkCode
        ? forgot
          ? t("Reset password", "पासवर्ड बदलें")
          : t("Verify & log in", "पुष्टि करें और लॉगिन करें")
        : forgot || otp
          ? t("Send 6-digit OTP", "6 अंकों का ओटीपी भेजें")
          : t("Sign in with password", "लॉगिन करें");
  return (
    <main className="auth">
      <SeoHead
        title={translate("Login & Sign up — AnnaSetu", "लॉगिन और पंजीकरण — AnnaSetu")}
        description={translate("Join the AnnaSetu food rescue network.", "भोजन बचाने के लिए अन्नसेतु से जुड़ें।")}
        path="/auth"
        indexable={false}
      />
      <aside className="auth-story">
        <Brand />
        <div className="story-copy">
          <p className="display">
            {t("Good food,", "अच्छा भोजन,")}
            <br />
            <em>{t("shared with care.", "सबके लिए।")}</em>
          </p>
          <p>
            {t(
              "Connecting surplus meals with people who need them, one delivery at a time.",
              "हर अतिरिक्त थाली को ज़रूरतमंदों तक पहुँचाने का सेतु।",
            )}
          </p>
          <ImpactCount />
          <small>
            {demoEnabled
              ? t("Jaipur pilot · Synthetic demo data", "जयपुर पायलट · उदाहरण के आँकड़े")
              : t("Confirmed deliveries · This session", "पुष्ट डिलीवरी · इस सत्र में")}
          </small>
        </div>
        <BridgeScene />
      </aside>
      <div className="auth-area">
        <div className="auth-tools">
          <Preferences />
        </div>
        <div className="auth-content">
          <Card className="auth-card">
            {!isAuthenticated && !forgot && !checkCode && (
              <Tabs<AuthTab>
                label={translate("Account", "खाता")}
                options={[
                  ["login", t("Login", "लॉगिन")],
                  ["signup", t("Sign up", "साइन अप")],
                ]}
                value={tab}
                onChange={change}
                disabled={submitting}
              />
            )}
            <div>
              <h1>{title}</h1>
              <p className="muted">
                {isAuthenticated
                  ? currentUserName
                  : checkCode
                    ? t("Enter the code sent to ", "यहाँ भेजा कोड दर्ज करें ") + email
                    : forgot || otp
                      ? t("We'll send a one-time code to your email.", "आपके ईमेल पर एक कोड भेजा जाएगा।")
                      : signup
                        ? t("Choose how you’d like to help.", "अपनी भूमिका चुनें।")
                        : t("Log in to your AnnaSetu account.", "अपने अन्नसेतु खाते में लॉगिन करें।")}
              </p>
            </div>
            {authError && <Toast tone="danger">{authError}</Toast>}
            {authMsg && !checkCode && <Toast>{authMsg}</Toast>}
            {isAuthenticated ? (
              <>
                <p>
                  {currentUserEmail} · {activeRole.replace("_", " ")} ·{" "}
                  {emailVerified ? t("Verified", "सत्यापित") : t("Unverified", "असत्यापित")}
                </p>
                <div>
                  <StatusPill status={approvalStatus} />
                </div>
                <Button onClick={() => navigate(getDefaultHomeForRole(activeRole))}>
                  {t("Open dashboard", "डैशबोर्ड देखें")}
                  <ArrowRight />
                </Button>
                <Button variant="secondary" onClick={() => void logout()}>
                  {t("Sign out", "लॉग आउट")}
                </Button>
              </>
            ) : (
              <>
                <form
                  className="auth-fields"
                  onSubmit={
                    verifying
                      ? handleVerifyEmail
                      : signup
                        ? handleSignup
                        : forgot
                          ? resetOtpSent
                            ? handleResetPassword
                            : handleForgotPassword
                          : otp
                            ? loginOtpSent
                              ? handleVerifyLoginOtp
                              : handleRequestLoginOtp
                            : handlePasswordLogin
                  }
                >
                  {checkCode ? (
                    <>
                      {preview && (
                        <Toast tone="warning">
                          <span>
                            {verifying
                              ? "[LOCAL MOCK VERIFICATION OTP]:"
                              : forgot
                                ? "[LOCAL MOCK RESET OTP]:"
                                : "[LOCAL MOCK OTP]:"}
                          </span>{" "}
                          <code>{preview}</code>
                        </Toast>
                      )}
                      <CodeBoxes
                        hi={hi}
                        value={verifying ? verifyCode : forgot ? resetOtp : loginOtpCode}
                        set={verifying ? setVerifyCode : forgot ? setResetOtp : setLoginOtpCode}
                        placeholder={
                          verifying ? "Enter 6-digit email verification code" : "Enter 6-digit OTP"
                        }
                      />
                      {forgot && <Password hi={hi} value={newPassword} set={setNewPassword} fresh />}
                      <button
                        className="text-link"
                        type="button"
                        disabled={seconds > 0 || submitting}
                        onClick={send}
                      >
                        {t("Resend code", "फिर भेजें")}
                        {seconds > 0 && " (" + seconds + "s)"}
                      </button>
                    </>
                  ) : (
                    <>
                      {signup && (
                        <>
                          <div className="role-grid">
                            {roles.map(([role, Icon, en, hindi, desc, descHi]) => (
                              <div key={role} className="role-choice">
                                <button
                                  type="button"
                                  aria-describedby={"role-" + role}
                                  aria-pressed={role === signupRole}
                                  onClick={() => setSignupRole(role)}
                                >
                                  <Icon aria-hidden size={21} />
                                  <strong>{t(en, hindi)}</strong>
                                </button>
                                <small id={"role-" + role}>{t(desc, descHi)}</small>
                              </div>
                            ))}
                          </div>
                          <Input
                            label={t("Full Name *", "पूरा नाम *")}
                            value={fullName}
                            autoComplete="name"
                            required
                            onChange={(e) => setFullName(e.target.value)}
                          />
                        </>
                      )}
                      <Input
                        label={t("Email *", "ईमेल *")}
                        icon={Mail}
                        required
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onBlur={(e) => setInvalid(!e.target.validity.valid)}
                        onInvalid={() => setInvalid(true)}
                        onChange={(e) => {
                          setInvalid(false);
                          setEmail(e.target.value);
                        }}
                        error={
                          invalid ? t("Enter a valid email address.", "सही ईमेल दर्ज करें।") : undefined
                        }
                      />
                      {!forgot && !otp && (
                        <Password
                          hi={hi}
                          fresh={signup}
                          value={signup ? signupPassword : loginPassword}
                          set={signup ? setSignupPassword : setLoginPassword}
                        />
                      )}
                      {signup && (
                        <>
                          <Input
                            label={t("Phone (optional)", "फ़ोन (वैकल्पिक)")}
                            type="tel"
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                          />
                          {(signupRole === "donor" || signupRole === "receiver") && (
                            <>
                              <Input
                                label={t("Organisation name *", "संस्था का नाम *")}
                                required
                                value={orgName}
                                onChange={(e) => setOrgName(e.target.value)}
                              />
                              <Input
                                label={t("Address *", "पता *")}
                                required
                                value={orgAddress}
                                onChange={(e) => setOrgAddress(e.target.value)}
                              />
                            </>
                          )}
                          {signupRole === "volunteer" && (
                            <div className="role-grid">
                              <Input
                                label={t("Vehicle type", "वाहन")}
                                value={vehicleType}
                                onChange={(e) => setVehicleType(e.target.value)}
                              />
                              <Input
                                label={t("Service area", "सेवा क्षेत्र")}
                                value={serviceArea}
                                onChange={(e) => setServiceArea(e.target.value)}
                              />
                            </div>
                          )}
                          <Input
                            label={
                              signupRole === "safety_reviewer"
                                ? t("Food safety qualification / reference", "खाद्य सुरक्षा योग्यता")
                                : t(
                                    "FSSAI / NGO / ID reference (optional)",
                                    "FSSAI / एनजीओ / आईडी (वैकल्पिक)",
                                  )
                            }
                            value={licenseRef}
                            onChange={(e) => setLicenseRef(e.target.value)}
                          />
                          {signupRole !== "donor" && (
                            <small>
                              {t(
                                "Your account needs admin approval after email verification.",
                                "ईमेल सत्यापन के बाद एडमिन की मंज़ूरी आवश्यक है।",
                              )}
                            </small>
                          )}
                        </>
                      )}
                      {login && !otp && (
                        <button
                          type="button"
                          className="text-link forgot"
                          onClick={() => {
                            change("forgot");
                            setForgotEmail(loginEmail);
                          }}
                        >
                          {t("Forgot password?", "पासवर्ड भूल गए?")}
                        </button>
                      )}
                    </>
                  )}
                  <Button
                    busy={submitting}
                    type="submit"
                    aria-label={
                      hi
                        ? undefined
                        : login && !otp
                          ? "Sign In with Password"
                          : signup && !verifying
                            ? "Create " + signupRole.replace("_", " ") + " Account & Verify Email"
                            : undefined
                    }
                  >
                    {button}
                    <ArrowRight aria-hidden />
                  </Button>
                </form>
                {login && !otp ? (
                  <>
                    <div className="divider">{t("or", "या")}</div>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        change("login");
                        setLoginMethod("otp");
                      }}
                    >
                      <KeyRound />
                      {t("Login with 6-digit OTP", "6 अंकों के ओटीपी से लॉगिन")}
                    </Button>
                  </>
                ) : (
                  (!signup || verifying) && (
                    <Button variant="ghost" disabled={submitting} onClick={() => change("login")}>
                      {t("Back to login", "लॉगिन पर वापस जाएँ")}
                    </Button>
                  )
                )}
              </>
            )}
          </Card>
          {login && !otp && !isAuthenticated && <DemoAccounts />}
        </div>
      </div>
    </main>
  );
}
