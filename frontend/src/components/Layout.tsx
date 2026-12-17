import { useState, type ReactNode } from "react";
import { NavLink, useNavigate, useLocation } from "react-router-dom";
import {
  AlertTriangle,
  BarChart3,
  CalendarHeart,
  Coins,
  Database,
  Languages,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  PackagePlus,
  QrCode,
  Route,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  Utensils,
  WifiOff,
  X,
} from "lucide-react";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { canAccessPath } from "../lib/rbac";

const NAV_ITEMS = [
  { to: "/", labelEn: "Home", labelHi: "होम", icon: ShieldCheck },
  { to: "/donor", labelEn: "Donor", labelHi: "दानदाता", icon: PackagePlus },
  { to: "/safety", labelEn: "Safety", labelHi: "सुरक्षा", icon: ShieldAlert },
  { to: "/receiver", labelEn: "Receiver", labelHi: "प्राप्तकर्ता", icon: Utensils },
  { to: "/matching", labelEn: "Match", labelHi: "मिलान", icon: Database },
  { to: "/volunteer", labelEn: "Transport", labelHi: "वाहन", icon: Truck },
  { to: "/routes", labelEn: "Routes", labelHi: "रूट मैप", icon: Route },
  { to: "/passport", labelEn: "Passport", labelHi: "पासपोर्ट", icon: QrCode },
  { to: "/events", labelEn: "Events", labelHi: "इवेंट", icon: CalendarHeart },
  { to: "/whatsapp", labelEn: "WhatsApp", labelHi: "व्हाट्सएप", icon: MessageCircle },
  { to: "/sponsor", labelEn: "Sponsor", labelHi: "फंडिंग", icon: Coins },
  { to: "/impact", labelEn: "Impact", labelHi: "प्रभाव", icon: BarChart3 },
  { to: "/admin", labelEn: "Admin", labelHi: "एडमिन", icon: UserCheck },
] as const;

export function Layout({ children }: { children: ReactNode }) {
  const {
    locale,
    toggleLocale,
    lowDataMode,
    toggleLowDataMode,
    isAuthenticated,
    activeRole,
    logout,
    backendConnected,
  } = useAnnaSetu();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const {pathname}=useLocation()
  if(pathname==="/auth") return <>{children}</>
  const visibleNavItems = NAV_ITEMS.filter((item) =>
    canAccessPath(isAuthenticated, activeRole, item.to)
  );

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 text-stone-900">
      <header className="sticky top-0 z-30 border-b border-emerald-900/15 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-800 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <NavLink to="/" className="flex min-h-[44px] items-center gap-2 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-800 text-emerald-100">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-base font-bold text-brand-900 sm:text-lg">
                  {locale === "hi" ? "अन्नसेतु (AnnaSetu)" : "AnnaSetu"}
                </span>
                <span className="hidden text-[11px] text-stone-500 sm:block">
                  {backendConnected ? "Local API Connected" : "Local Sandbox Mode"}
                  {isAuthenticated ? ` · Signed in: ${activeRole}` : " · Guest"}
                </span>
              </div>
            </NavLink>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {isAuthenticated ? (
              <div className="flex items-center gap-1.5">
                <span className="hidden rounded-xl border border-brand-700/30 bg-brand-50 px-2.5 py-2 text-xs font-bold text-brand-900 sm:inline-flex">
                  Role: {activeRole}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void (async () => {
                      await logout();
                      navigate("/auth");
                    })();
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Switch / Logout</span>
                </button>
              </div>
            ) : (
              <NavLink
                to="/auth"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-800 px-3 text-xs font-bold text-white hover:bg-brand-900"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Role Login</span>
              </NavLink>
            )}

            <button
              type="button"
              onClick={toggleLowDataMode}
              title="Toggle low-data mode"
              className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 text-xs font-semibold transition ${
                lowDataMode
                  ? "border-amber-400 bg-amber-50 text-amber-900"
                  : "border-stone-200 bg-stone-50 text-stone-700"
              }`}
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{lowDataMode ? "Low Data ON" : "Low Data"}</span>
            </button>

            <button
              type="button"
              onClick={toggleLocale}
              aria-label={locale === "en" ? "Switch language to Hindi" : "Switch language to English"}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-brand-800/20 bg-brand-50 px-3 text-xs font-semibold text-brand-900 hover:bg-brand-100"
            >
              <Languages className="h-4 w-4 text-brand-800" aria-hidden="true" />
              <span>{locale === "en" ? "हिंदी" : "English"}</span>
            </button>
          </div>
        </div>

        {/* Role-Scoped Desktop Nav */}
        <nav
          aria-label="Main navigation"
          className="hidden border-t border-stone-100 bg-stone-50/70 lg:block"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-1 px-4 py-1.5">
            {visibleNavItems.map(({ to, labelEn, labelHi, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-brand-800 text-white shadow-sm"
                      : "text-stone-700 hover:bg-stone-200/70"
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locale === "hi" ? labelHi : labelEn}</span>
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Role-Scoped Mobile Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-stone-200 bg-white px-3 py-3 lg:hidden"
          >
            <div className="mb-2.5 flex items-center justify-between rounded-xl bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-800">
              <span>{isAuthenticated ? `Signed in: ${activeRole}` : "Not signed in (Guest)"}</span>
              <NavLink
                to="/auth"
                onClick={() => setMobileMenuOpen(false)}
                className="font-bold text-brand-800 underline"
              >
                {isAuthenticated ? "Switch Role" : "Sign In"}
              </NavLink>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {visibleNavItems.map(({ to, labelEn, labelHi, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === "/"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-xs font-semibold ${
                      isActive
                        ? "bg-brand-800 text-white"
                        : "border border-stone-200 bg-stone-50 text-stone-800"
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{locale === "hi" ? labelHi : labelEn}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </header>

      {/* Mandatory Safety & Honesty Guardrail Bar */}
      <div className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
        <div className="mx-auto flex max-w-7xl items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="leading-snug">
            {locale === "hi"
              ? "यह प्रणाली बैक्टीरिया की जांच नहीं करती और न ही भोजन की गुणवत्ता प्रमाणित करती है। यह जोखिम को चिह्नित करती है और अधूरे या असुरक्षित दान को रोकती है। सभी प्री-सीडेड डेमो रिकॉर्ड [SYNTHETIC DEMO] हैं।"
              : "This system does not detect bacteria or certify food quality. It flags risk and blocks incomplete or unsafe donations. Pre-seeded pilot records are labelled [SYNTHETIC DEMO]."}
          </p>
        </div>
      </div>

      <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-4 sm:py-7">
        {children}
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-stone-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Beneficiaries never pay. No 80G tax exemption claims. Pilot use requires FSSAI 2019 &amp; legal review.
          </p>
          <div className="flex flex-wrap gap-3 font-medium">
            <NavLink to="/auth" className="hover:text-brand-800 underline">
              Role Login / Onboard
            </NavLink>
            <NavLink to="/impact" className="hover:text-brand-800 underline">
              Public Impact
            </NavLink>
            <NavLink to="/about" className="hover:text-brand-800 underline">
              Safety &amp; Privacy
            </NavLink>
          </div>
        </div>
      </footer>
    </div>
  );
}
