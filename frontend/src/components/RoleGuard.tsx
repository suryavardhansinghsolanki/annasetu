import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Clock, Lock, ShieldAlert } from "lucide-react";
import { DemoAccounts } from "./Brand";
import { Skeleton } from "./ui";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

export function RoleGuard({ children }: { children: ReactNode }) {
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
          <div className="flex items-center gap-2.5 text-amber-950">
            <Clock className="h-6 w-6 shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-bold">
              {approvalStatus === "SUSPENDED" || approvalStatus === "REJECTED"
                ? `Account ${approvalStatus}`
                : "Account Awaiting Admin Approval (403)"}
            </h1>
          </div>
          <p className="muted">
            Your role (<strong>{activeRole}</strong>) currently has status{" "}
            <strong>{approvalStatus}</strong>. Operational access to <code>{pathname}</code> unlocks
            automatically once an Administrator approves your account.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/auth" className="btn primary">
              View Account Status
            </Link>
            <button
              type="button"
              onClick={() => {
                void logout();
                navigate("/auth");
              }}
              className="btn secondary"
            >
              Sign Out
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
        <div className="flex items-center gap-2.5 text-brand-900">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-lg font-bold">Sign in to continue</h1>
        </div>
        <p className="muted">
          Sign in with your verified account or create a role account to open this portal.
        </p>

        <div className="flex flex-wrap gap-3">
          <Link to="/auth" className="btn primary">
            Sign In / Sign Up →
          </Link>
        </div>

        <DemoAccounts />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-xl card stack">
      <div className="flex items-center gap-2.5 text-red-900">
        <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
        <h1 className="text-lg font-bold">403 — Access Restricted for Role: {activeRole}</h1>
      </div>
      <p className="muted">
        Your current role (<strong>{activeRole}</strong>) does not have permission to view{" "}
        <code>{pathname}</code>. Only authorised roles (or Admin) can open this screen.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link to={getDefaultHomeForRole(activeRole)} className="btn primary">
          Go to My Dashboard
        </Link>
        <Link to="/auth" className="btn secondary">
          Switch Account
        </Link>
      </div>
    </section>
  );
}
