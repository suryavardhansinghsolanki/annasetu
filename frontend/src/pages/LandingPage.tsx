import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CalendarHeart,
  Coins,
  LogIn,
  MessageCircle,
  PackagePlus,
  QrCode,
  Route,
  ShieldAlert,
  Truck,
  UserCheck,
  Utensils,
} from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { SystemHealthCard } from "../components/SystemHealthCard";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { TRANSLATIONS } from "../i18n/translations";
import { DEMO_ACCOUNTS, canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

export function LandingPage() {
  const {
    locale,
    isAuthenticated,
    activeRole,
    demoEnabled,
    loginAsDemoRole,
    backendHealth,
    healthLoading,
    refreshBackendHealth,
    resetDemoSeed,
  } = useAnnaSetu();
  const [resetToast, setResetToast] = useState(false);
  const navigate = useNavigate();
  const t = TRANSLATIONS[locale];

  const healthCardState = healthLoading
    ? { kind: "loading" as const, slowWake: false }
    : backendHealth
      ? { kind: "loaded" as const, data: backendHealth }
      : {
          kind: "error" as const,
          message:
            "Local FastAPI server not detected on VITE_API_BASE_URL yet. Interactive local sandbox workflows are active.",
        };

  const quickFlows = [
    {
      to: "/donor",
      title: locale === "hi" ? "1. दानदाता (60 सेकंड पोस्ट)" : "1. Donor (<60s Surplus Post)",
      desc: "Templates, mandatory safety declarations, duplicate photo check, spoilage countdown.",
      icon: PackagePlus,
    },
    {
      to: "/safety",
      title: locale === "hi" ? "2. सुरक्षा समीक्षा कतार" : "2. Safety Screening & Review",
      desc: "Fail-closed rule engine, manual review queue, temperature logs, and batch recall.",
      icon: ShieldAlert,
    },
    {
      to: "/matching",
      title: locale === "hi" ? "3. स्मार्ट मिलान (500 थाली टेस्ट)" : "3. Smart Match & 500-Portion Split",
      desc: "Hard dietary/storage/window filters + configurable 6-factor scoring & reservations.",
      icon: Utensils,
    },
    {
      to: "/volunteer",
      title: locale === "hi" ? "4. वाहन व रिप्लान" : "4. Transport Jobs & Replan",
      desc: "Offer accept/cancel with automatic fallback reassignment & service-hour certificates.",
      icon: Truck,
    },
    {
      to: "/routes",
      title: locale === "hi" ? "5. मल्टी-पिकअप रूट मैप" : "5. Multi-Pickup Leaflet Map",
      desc: "Up to 3 donors to 2 shelters on Jaipur OpenStreetMap coordinates.",
      icon: Route,
    },
    {
      to: "/passport",
      title: locale === "hi" ? "6. OTP / QR व फूड पासपोर्ट" : "6. OTP / QR & Food Passport",
      desc: "Single-use pickup OTP, delivery QR verification, partial drop & immutable audit trace.",
      icon: QrCode,
    },
    {
      to: "/whatsapp",
      title: locale === "hi" ? "7. व्हाट्सएप रेस्क्यू असिस्टेंट" : "7. WhatsApp Hinglish Assistant",
      desc: "Extracts food details from natural Hinglish/English chat and asks missing safety fields.",
      icon: MessageCircle,
    },
    {
      to: "/events",
      title: locale === "hi" ? "8. वेडिंग / इवेंट मोड" : "8. Wedding & Event Mode",
      desc: "Pre-commit shelters at T-24h, pre-position volunteers at T-2h, one-tap Food Ready.",
      icon: CalendarHeart,
    },
    {
      to: "/sponsor",
      title: locale === "hi" ? "9. सिम्युलेटेड फंडिंग लेजर" : "9. Simulated Sponsor Ledger",
      desc: "CSR pledges, crowdfunding, route sponsorship & double-settlement protection.",
      icon: Coins,
    },
    {
      to: "/admin",
      title: locale === "hi" ? "10. एडमिन मास्टर कंसोल" : "10. Admin Master Console",
      desc: "Full visibility across all donors, NGOs, drivers, funds, rules & audit logs.",
      icon: UserCheck,
    },
  ];

  const permittedFlows = quickFlows.filter((item) =>
    canAccessPath(isAuthenticated, activeRole, item.to)
  );

  return (
    <>
      <SeoHead
        title="AnnaSetu — Hyperlocal Surplus Food Rescue & Safe Redistribution Network"
        description="Coordinate surplus food from weddings, hotels, and cafeterias to verified shelters inside safe spoilage windows with OTP/QR handover and Digital Food Passports."
        path="/"
        indexable={true}
      />

      <div className="space-y-8">
        <section className="rounded-3xl border border-emerald-900/15 bg-gradient-to-br from-brand-900 via-brand-800 to-emerald-800 p-6 text-white shadow-md sm:p-8">
          <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-100">
            EN2-47 · Jaipur Pilot Architecture · Mobile-First PWA
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
            {t.heroTitle}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-emerald-100 sm:text-base">
            {t.heroSubtitle}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {isAuthenticated ? (
              <Link
                to={getDefaultHomeForRole(activeRole)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand-900 shadow-sm transition hover:bg-emerald-50"
              >
                <span>Open My {activeRole.toUpperCase()} Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                to="/auth"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand-900 shadow-sm transition hover:bg-emerald-50"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Demo Role Login</span>
              </Link>
            )}
            <Link
              to="/impact"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-950/40 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-950/60"
            >
              <span>Public Impact Ledger</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                resetDemoSeed();
                setResetToast(true);
                window.setTimeout(() => setResetToast(false), 3000);
              }}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-white/25 px-4 py-2.5 text-sm font-medium text-emerald-100 hover:bg-white/10"
            >
              {resetToast ? "Jaipur Demo Seed Reset!" : "Reset Synthetic Jaipur Seed"}
            </button>
          </div>
        </section>

        {!isAuthenticated ? (
          <section aria-labelledby="demo-login-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="demo-login-heading" className="text-xl font-bold text-stone-950">
                {locale === "hi"
                  ? "भूमिका-आधारित लॉगिन (Role-Based Access)"
                  : "Sign In by Role (Server-Enforced RBAC)"}
              </h2>
              <Link to="/auth" className="rounded-xl bg-brand-800 px-4 py-2 text-xs font-bold text-white hover:bg-brand-900">
                Sign In / Sign Up →
              </Link>
            </div>
            {demoEnabled && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.role}
                  type="button"
                  onClick={() => {
                    void (async () => {
                      const u = await loginAsDemoRole(acc.role);
                      if (u) navigate(getDefaultHomeForRole(u.role));
                    })();
                  }}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 text-left shadow-sm transition hover:border-brand-700 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-stone-950">
                      <LogIn className="h-4 w-4 text-brand-800" aria-hidden="true" />
                      <span>{locale === "hi" ? acc.labelHi : acc.label}</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-stone-600">{acc.summary}</p>
                  </div>
                  <span className="mt-3 text-xs font-bold text-brand-800">
                    Sign in &amp; open dashboard →
                  </span>
                </button>
              ))}
            </div>
            )}
          </section>
        ) : (
          <section aria-labelledby="guided-workflows-heading" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="guided-workflows-heading" className="text-xl font-bold text-stone-950">
                {locale === "hi"
                  ? `आपकी भूमिका के कार्य (${activeRole})`
                  : `Authorised Workflows for Role: ${activeRole.toUpperCase()}`}
              </h2>
              <Link
                to="/auth"
                className="text-xs font-semibold text-brand-800 underline hover:text-brand-900"
              >
                Switch Role / Onboard Org →
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {permittedFlows.map(({ to, title, desc, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="group flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition hover:border-brand-600 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800 group-hover:bg-brand-800 group-hover:text-white transition">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-bold text-stone-900">{title}</h3>
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-stone-600">{desc}</p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-brand-800">
                    <span>Open screen</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <SystemHealthCard
          state={healthCardState}
          t={t}
          onRetry={() => void refreshBackendHealth()}
        />
      </div>
    </>
  );
}
