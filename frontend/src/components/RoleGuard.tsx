import { useTranslation } from "../i18n/locale";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Clock, Lock, ShieldAlert } from "lucide-react";
import { DemoAccounts } from "./Brand";
import { Skeleton } from "./ui";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

export function RoleGuard({ children }: { children: ReactNode }) {
  const translate = useTranslation();
  const { isAuthenticated, activeRole, approvalStatus, authLoading, logout } = useAnnaSetu();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const normalized = pathname.startsWith("/passport/") ? "/passport" : pathname;
  const isPublic = ["/", "/impact", "/about", "/auth"].includes(normalized);

  if (canAccessPath(isAuthenticated, activeRole, pathname)) {
    if (
      isAuthenticated &&
      !isPublic &&
      ["receiver", "volunteer", "safety_reviewer"].includes(activeRole) &&
      approvalStatus !== "APPROVED"
    ) {
      return (
        <section className="mx-auto max-w-xl card stack">
          <div className="flex items-center gap-2.5 color-warning">
            <Clock className="h-6 w-6 shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-bold">
              {approvalStatus === "SUSPENDED" || approvalStatus === "REJECTED"
                ? `Account ${approvalStatus}`
                : "Account Awaiting Admin Approval (403)"}
            </h1>
          </div>
          <p className="muted">
            {translate("Your role (", "आपकी भूमिका (")}<strong>{activeRole}</strong>{translate(") currently has status", ") की स्थिति है")}{" "}
            <strong>{approvalStatus}</strong>{translate(". Operational access to", "। इस पृष्ठ की पहुँच")} <code>{pathname}</code> {translate("unlocks automatically once an Administrator approves your account.", "प्रशासक की मंज़ूरी के बाद मिलेगी।")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/auth" className="btn primary">
              {translate("View Account Status", "खाते की स्थिति देखें")}
            </Link>
            <button
              type="button"
              onClick={() => {
                void logout();
                navigate("/auth");
              }}
              className="btn secondary"
            >
              {translate("Sign Out", "लॉगआउट करें")}
            </button>
          </div>
        </section>
      );
    }
    return <>{children}</>;
  }

  if (authLoading) return <Skeleton />;
  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-3xl card stack">
        <div className="flex items-center gap-2.5 color-success">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-lg font-bold">{translate("Sign in to continue", "जारी रखने के लिए लॉगिन करें")}</h1>
        </div>
        <p className="muted">
          {translate("Sign in with your verified account or create a role account to open this portal.", "सत्यापित खाते से लॉगिन करें या नया खाता बनाएँ।")}
        </p>

        <div className="flex flex-wrap gap-3">
          <Link to="/auth" className="btn primary">
            {translate("Sign In / Sign Up →", "लॉगिन या पंजीकरण →")}
          </Link>
        </div>

        <DemoAccounts />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-xl card stack">
      <div className="flex items-center gap-2.5 color-danger">
        <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
        <h1 className="text-lg font-bold">{translate("403 — Access Restricted for Role:", "403 — इस भूमिका की पहुँच सीमित है")} {activeRole}</h1>
      </div>
      <p className="muted">
        {translate("Your current role (", "आपकी भूमिका (")}<strong>{activeRole}</strong>{translate(") does not have permission to view", ") को इस पृष्ठ की अनुमति नहीं है")}{" "}
        <code>{pathname}</code>{translate(". Only authorised roles (or Admin) can open this screen.", "। केवल अधिकृत भूमिकाएँ या प्रशासक इसे खोल सकते हैं।")}
      </p>
      <div className="flex flex-wrap gap-3">
        <Link to={getDefaultHomeForRole(activeRole)} className="btn primary">
          {translate("Go to My Dashboard", "डैशबोर्ड पर जाएँ")}
        </Link>
        <Link to="/auth" className="btn secondary">
          {translate("Switch Account", "खाता बदलें")}
        </Link>
      </div>
    </section>
  );
}
