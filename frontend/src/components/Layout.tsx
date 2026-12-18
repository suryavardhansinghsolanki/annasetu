import { useTranslation, hindiLabel } from "../i18n/locale";
import { useState, useEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  Search,
  ChevronRight,
  ChevronDown,
  PanelLeft,
  Ellipsis,
  House,
  Info,
  BarChart3,
  CalendarHeart,
  Coins,
  Database,
  LogOut,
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
} from "lucide-react";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

import { Brand, Preferences } from "./Brand";
import { Button, Badge, Modal, Drawer, Input, EmptyState, Toast } from "./ui";
import { StatusPill } from "./StatusPill";
import "./shell.css";

const NAV_ITEMS = [
  { to: "/", labelEn: "Home", labelHi: "होम", icon: House },
  { to: "/admin", labelEn: "Admin", labelHi: "एडमिन", icon: UserCheck },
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
  { to: "/about", labelEn: "About", labelHi: "परिचय", icon: Info },
  { to: "/impact", labelEn: "Impact", labelHi: "प्रभाव", icon: BarChart3 },
] as const;

type Panel = "profile" | "inbox" | "menu" | "search" | null;

export function Layout({ children }: { children: ReactNode }) {
  const translate = useTranslation();
  const {
    locale,
    activeRole,
    isAuthenticated,
    approvalStatus,
    currentUserName,
    currentUserEmail,
    emailVerified,
    backendConnected,
    healthLoading,
    refreshBackendHealth,
    lowDataMode,
    toggleLowDataMode,
    logout,
    auditEvents,
  } = useAnnaSetu();
  const { pathname } = useLocation(),
    navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null),
    [q, setQ] = useState(""),
    [compact, collapse] = useState(false);
  const hi = locale === "hi",
    t = (en: string, hindi: string) => (hi ? hindi : en);
  const home = getDefaultHomeForRole(activeRole);
  const allowed = NAV_ITEMS.filter((i) => canAccessPath(isAuthenticated, activeRole, i.to));
  const portal = allowed.filter((i) => !["/", "/about", "/impact"].includes(i.to));
  const publicItems = allowed.filter((i) => !portal.includes(i));
  const current = allowed.find(
    (i) => i.to === pathname || (pathname.startsWith("/passport/") && i.to === "/passport"),
  );
  const close = () => setPanel(null);
  useEffect(() => {
    setPanel(null);
    setQ("");
  }, [pathname]);
  useEffect(() => {
    if (!isAuthenticated) return;
    const shortcut = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setPanel("search");
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [isAuthenticated]);
  if (pathname === "/auth") return <>{children}</>;
  const label = (item: (typeof allowed)[number]) => t(item.labelEn, item.labelHi);
  const links = (items: typeof allowed, short = false) =>
    items.map((i) => (
      <NavLink
        key={i.to}
        end={i.to === "/"}
        to={i.to}
        onClick={close}
        title={label(i)}
        aria-label={label(i)}
      >
        <i.icon size={19} aria-hidden />
        {!short && <span>{label(i)}</span>}
      </NavLink>
    ));
  const groups = (short = false) => (
    <>
      <div className="side-label">{!short && t("Workspace", "कार्यस्थल")}</div>
      {links(portal, short)}
      <div className="side-label">{!short && t("Community", "समुदाय")}</div>
      {links(publicItems, short)}
    </>
  );
  const role = activeRole.replace("_", " ");
  const recent = auditEvents
    .filter((e) => e.actor === currentUserEmail && e.role === activeRole)
    .slice(0, 12);
  const results = allowed.filter((i) =>
    (i.labelEn + " " + i.labelHi).toLowerCase().includes(q.toLowerCase().trim()),
  );
  const signOut = async () => {
    await logout();
    close();
    navigate("/auth");
  };
  const lowData = (
    <Button
      variant="ghost"
      aria-pressed={lowDataMode}
      title={translate("Toggle low-data mode", "कम डेटा मोड बदलें")}
      onClick={toggleLowDataMode}
    >
      <WifiOff />
      {t("Low data", "कम डेटा")} · {lowDataMode ? t("On", "चालू") : t("Off", "बंद")}
    </Button>
  );
  const tabs =
    portal.length >= 4
      ? portal.slice(0, 4)
      : [...portal, ...publicItems.filter((i) => i.to === "/impact")];
  return (
    <div className={isAuthenticated ? "shell" + (compact ? " compact" : "") : "public-shell"}>
      <a href="#main" className="skip">
        {t("Skip to content", "सामग्री पर जाएँ")}
      </a>
      {isAuthenticated ? (
        <header>
          <div className="rail">
            <div className="rail-logo">
              <Brand />
            </div>
            <nav aria-label={translate("Main navigation", "मुख्य मेन्यू")}>{groups(compact)}</nav>
            <button
              className="rail-end"
              aria-label={t("Switch / Logout", "लॉग आउट")}
              onClick={signOut}
              title={translate("Switch / Logout", "खाता बदलें या लॉगआउट करें")}
            >
              <LogOut size={19} />
              {!compact && t("Logout", "लॉग आउट")}
            </button>
          </div>
          <div className="topbar">
            <Button
              className="rail-toggle"
              variant="ghost"
              aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
              onClick={() => collapse(!compact)}
            >
              <PanelLeft />
            </Button>
            <Link className="mini-logo" to={home} aria-label={translate("Dashboard", "डैशबोर्ड")}>
              <House />
            </Link>
            <button
              className="finder"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={() => setPanel("search")}
            >
              <Search size={18} />
              <span>{t("Search pages", "पेज खोजें")}</span>
              <kbd aria-hidden className="shortcut" />
            </button>
            <div className="bar-actions">
              <Preferences />
              <Button variant="ghost" aria-label={translate("Notifications", "सूचनाएँ")} onClick={() => setPanel("inbox")}>
                <Bell />
              </Button>
              <button
                className="profile"
                onClick={() => setPanel("profile")}
                aria-expanded={panel === "profile"}
              >
                <i className="sr-only">{t("Profile and settings", "प्रोफ़ाइल और सेटिंग्स")}</i>
                <b>
                  {currentUserName
                    .split(" ")
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join("")
                    .toUpperCase()}
                </b>
                <span>
                  <strong>{currentUserName.split(" ")[0]}</strong>
                  <Badge tone="success">{role}</Badge>
                </span>
                <ChevronDown size={16} />
              </button>
            </div>
          </div>
          <nav className="bottom-tabs" aria-label={translate("Mobile navigation", "मोबाइल मेन्यू")}>
            {links(tabs)}
            <button onClick={() => setPanel("menu")}>
              <Ellipsis size={20} />
              {t("More", "और")}
            </button>
          </nav>
        </header>
      ) : (
        <header className="guest-bar">
          <Brand />
          <nav aria-label={translate("Public pages", "सार्वजनिक पृष्ठ")}>{links(publicItems)}</nav>
          <div className="bar-actions">
            <Preferences />
            <Link to="/auth" className="btn primary">
              {t("Login", "लॉगिन")}
            </Link>
          </div>
        </header>
      )}
      <main id="main" className={isAuthenticated ? "workspace" : "guest-main"} tabIndex={-1}>
        {isAuthenticated && current && (
          <div className="crumb">
            <Link to={home}>{t("Workspace", "कार्यस्थल")}</Link>
            <ChevronRight size={14} />
            <span aria-current="page">{label(current)}</span>
          </div>
        )}
        {children}
      </main>
      <footer className="site-footer">
        <div>
          <ShieldCheck size={19} />
          <p>
            {hi
              ? "यह प्रणाली बैक्टीरिया की जांच नहीं करती और न ही भोजन की गुणवत्ता प्रमाणित करती है। यह जोखिम को चिह्नित करती है और अधूरे या असुरक्षित दान को रोकती है।"
              : "This system does not detect bacteria or certify food quality. It flags risk and blocks incomplete or unsafe donations."}{" "}
            {t(
              "Pre-seeded records are labelled [SYNTHETIC DEMO].",
              "पहले से भरे रिकॉर्ड [SYNTHETIC DEMO] हैं।",
            )}
          </p>
        </div>
        <div className="row">
          <small>
            {t(
              "Beneficiaries never pay. No 80G tax claims. Pilot use requires FSSAI 2019 and legal review.",
              "लाभार्थियों से कोई शुल्क नहीं। 80G का दावा नहीं। पायलट के लिए FSSAI 2019 और कानूनी समीक्षा आवश्यक है।",
            )}
          </small>
          <div className="actions">
            <Link to="/about">{t("Safety & privacy", "सुरक्षा और गोपनीयता")}</Link>
            <Link to="/impact">{t("Impact", "प्रभाव")}</Link>
            {!isAuthenticated && lowData}
          </div>
        </div>
      </footer>
      {isAuthenticated && panel === "menu" && (
        <Drawer title={t("Navigation", "नेविगेशन")} onClose={close}>
          <nav className="menu-list">{groups()}</nav>
          <Button variant="secondary" onClick={signOut}>
            {t("Log out", "लॉग आउट")}
          </Button>
        </Drawer>
      )}
      {isAuthenticated && panel === "search" && (
        <Modal title={t("Search pages", "पेज खोजें")} onClose={close}>
          <Input
            autoFocus
            label={t("Page name", "पेज का नाम")}
            icon={Search}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results.length) {
                navigate(results[0].to);
                close();
              }
            }}
          />
          {results.length ? (
            <nav className="menu-list">{links(results)}</nav>
          ) : (
            <EmptyState title={t("No pages found", "कोई पेज नहीं मिला")}>
              {t("Try a shorter name.", "छोटा नाम आज़माएँ।")}
            </EmptyState>
          )}
        </Modal>
      )}
      {isAuthenticated && panel === "profile" && (
        <Drawer title={t("Profile & settings", "प्रोफ़ाइल और सेटिंग्स")} onClose={close}>
          <div>
            <h3>{currentUserName}</h3>
            <p className="muted">{currentUserEmail}</p>
          </div>
          <div className="actions">
            <Badge tone="info">{role}</Badge>
            <StatusPill status={approvalStatus} />
            <StatusPill status={emailVerified ? "VERIFIED" : "UNVERIFIED"} />
          </div>
          <div className="row">
            <h3>{t("Preferences", "पसंद")}</h3>
            <Preferences />
          </div>
          {lowData}
          <Link to="/auth" className="btn secondary">
            {t("Account details", "खाते का विवरण")}
          </Link>
          <Button onClick={signOut}>
            <LogOut />
            {t("Log out", "लॉग आउट")}
          </Button>
        </Drawer>
      )}
      {isAuthenticated && panel === "inbox" && (
        <Drawer title={t("Notifications", "सूचनाएँ")} onClose={close}>
 <p className="muted">{t("Your latest 12 activities in this session", "इस सत्र की आपकी पिछली 12 गतिविधियाँ")}</p>
          {!backendConnected && !healthLoading && (
            <Toast tone="warning">
              {t("Server unavailable.", "सर्वर उपलब्ध नहीं है।")}{" "}
              <button className="underline" onClick={() => void refreshBackendHealth()}>
                {t("Retry", "पुनः प्रयास करें")}
              </button>
            </Toast>
          )}
          {approvalStatus !== "APPROVED" && (
            <Toast tone="warning">
              {t("Account status", "खाता स्थिति")} · {approvalStatus}
            </Toast>
          )}
          {recent.length ? (
            recent.map((e) => (
              <div className="card" key={e.id}>
                <strong>{hi ? hindiLabel(e.action) : e.action.replaceAll("_", " ")}</strong>
                <p>{e.detail}</p>
                <small>{new Date(e.timestampIso).toLocaleString(hi ? "hi-IN" : "en-IN")}</small>
              </div>
            ))
          ) : (
            <EmptyState title={t("No recent activity", "कोई नई गतिविधि नहीं")} icon={Bell}>
              {t("Your local activity will appear here.", "आपकी गतिविधि यहाँ दिखेगी।")}
            </EmptyState>
          )}
        </Drawer>
      )}
    </div>
  );
}
import "./workspace.css";
