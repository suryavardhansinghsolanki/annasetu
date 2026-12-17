import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Lock, LogIn, ShieldAlert } from "lucide-react";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { DEMO_ACCOUNTS, canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

export function RoleGuard({ children }: { children: ReactNode }) {
  const { isAuthenticated, activeRole, loginAsDemoRole } = useAnnaSetu();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (canAccessPath(isAuthenticated, activeRole, pathname)) {
    return <>{children}</>;
  }

  if (!isAuthenticated) {
    return (
      <section className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 text-brand-900">
          <Lock className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-lg font-bold">Sign In Required (Role-Based Access)</h1>
        </div>
        <p className="text-sm text-stone-600">
          Choose a demo role below to sign in locally and view the authorised dashboard for that role.
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <button
              key={acc.role}
              type="button"
              onClick={() => {
                loginAsDemoRole(acc.role);
                navigate(getDefaultHomeForRole(acc.role));
              }}
              className="flex flex-col items-start rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-left transition hover:border-brand-700 hover:bg-brand-50"
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
                <LogIn className="h-4 w-4 text-brand-800" aria-hidden="true" />
                {acc.label}
              </span>
              <span className="mt-1 text-[11px] text-stone-600">{acc.summary}</span>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-red-200 bg-red-50 p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2.5 text-red-900">
        <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
        <h1 className="text-lg font-bold">403 — Access Restricted for Role: {activeRole}</h1>
      </div>
      <p className="text-sm text-red-950">
        Your current role (<strong>{activeRole}</strong>) does not have permission to view{" "}
        <code>{pathname}</code>. Only authorised roles (or Admin) can open this screen.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link
          to={getDefaultHomeForRole(activeRole)}
          className="inline-flex min-h-[44px] items-center rounded-xl bg-brand-800 px-4 text-xs font-bold text-white"
        >
          Go to My Dashboard
        </Link>
        <Link
          to="/auth"
          className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-300 bg-white px-4 text-xs font-bold text-stone-800"
        >
          Switch Demo Role
        </Link>
      </div>
    </section>
  );
}
