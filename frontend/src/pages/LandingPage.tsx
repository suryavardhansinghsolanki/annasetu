import { useTranslation } from "../i18n/locale";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarHeart,
  Coins,
  Sprout,
  HandPlatter,
  ShieldCheck,
  Bike,
  MessageCircle,
  PackagePlus,
  QrCode,
  Route,
  ShieldAlert,
  Truck,
  UserCheck,
  Utensils,
} from "lucide-react";
import { BridgeScene, DemoAccounts } from "../components/Brand";
import { Toast, Confirm, Card } from "../components/ui";
import "./public.css";
import { SeoHead } from "../components/SeoHead";
import { SystemHealthCard } from "../components/SystemHealthCard";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { TRANSLATIONS } from "../i18n/translations";
import { canAccessPath, getDefaultHomeForRole } from "../lib/rbac";

export function LandingPage() {
  const translate = useTranslation();
  const {
    locale,
    isAuthenticated,
    activeRole,
    demoEnabled,
    backendHealth,
    healthLoading,
    refreshBackendHealth,
    resetDemoSeed,
  } = useAnnaSetu();
  const [resetToast, setResetToast] = useState(false);
  const hi = locale === "hi";
  const tr = (en: string, hindi: string) => (hi ? hindi : en);
  const t = TRANSLATIONS[locale];

  const healthCardState = healthLoading
    ? { kind: "loading" as const, slowWake: false }
    : backendHealth
      ? { kind: "loaded" as const, data: backendHealth }
      : {
          kind: "error" as const,
          message: tr(
            "The service is unavailable. You can still explore the local demo.",
            "सेवा उपलब्ध नहीं है। स्थानीय डेमो अभी भी देख सकते हैं।",
          ),
        };

  const quickFlows = [
    {
      to: "/receiver",
      title: tr("Meal requests", "भोजन अनुरोध"),
      desc: "Share storage limits, accept allocations and confirm delivery.",
      icon: HandPlatter,
    },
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
    canAccessPath(isAuthenticated, activeRole, item.to),
  );

  return (
    <>
      <SeoHead
        title={translate("AnnaSetu — Hyperlocal Surplus Food Rescue & Safe Redistribution Network", "अन्नसेतु — सुरक्षित भोजन वितरण")}
        description={translate("AnnaSetu connects kitchens and volunteers with verified shelters in Jaipur. Coordinate food rescue, verify handovers and track each donation.", "जयपुर में रसोइयों, स्वयंसेवकों और आश्रयों को जोड़ें।")}
        path="/"
        indexable={true}
      />
      <div className="public-page">
        <section className="welcome">
          <div className="welcome-intro">
            <div className="eyebrow">
              <Sprout size={18} />
              {tr("Jaipur food rescue network", "जयपुर भोजन बचाव नेटवर्क")}
            </div>
            <h1>
              {tr("Bridge surplus plates", "अतिरिक्त भोजन से")}{" "}
              <em>{tr("to people in need.", "भरें किसी की थाली।")}</em>
            </h1>
            <p>
              {tr(
                "AnnaSetu connects kitchens with nearby shelters and volunteers so good food reaches people before it spoils.",
                "अन्नसेतु रसोइयों को आसपास के आश्रयों और स्वयंसेवकों से जोड़ता है ताकि भोजन समय पर लोगों तक पहुँचे।",
              )}
            </p>
            <div className="actions">
              <Link
                className="btn primary"
                to={isAuthenticated ? getDefaultHomeForRole(activeRole) : "/auth"}
              >
                {isAuthenticated ? tr("Open dashboard", "डैशबोर्ड खोलें") : tr("Get started", "शुरू करें")}{" "}
                <ArrowRight />
              </Link>
              <Link to="/impact" className="btn secondary">
                {tr("Explore impact", "प्रभाव देखें")}
              </Link>
            </div>
          </div>
          <div className="skyline">
            <BridgeScene />
          </div>
        </section>
        <section className="how">
          <div className="row">
            <h2 className="display">{tr("From kitchen to community", "रसोई से समुदाय तक")}</h2>
            <Link to="/about" className="text-link actions">
              {tr("Safety & privacy", "सुरक्षा और गोपनीयता")}
              <ArrowRight size={16} />
            </Link>
          </div>
          <div className="how-grid">
            {(
              [
                [
                  HandPlatter,
                  tr("Share surplus food", "अतिरिक्त भोजन दें"),
                  tr(
                    "Kitchens list portions, preparation time and storage details.",
                    "रसोई मात्रा, पकाने का समय और भंडारण का विवरण देती है।",
                  ),
                ],
                [
                  ShieldCheck,
                  tr("Review and match", "समीक्षा और मिलान"),
                  tr(
                    "Reviewers check each batch before it is matched to a suitable shelter.",
                    "समीक्षक हर बैच को उचित आश्रय से जोड़ने से पहले जाँचते हैं।",
                  ),
                ],
                [
                  Bike,
                  tr("Deliver with care", "ध्यान से पहुँचाएँ"),
                  tr(
                    "Volunteers collect meals and verify delivery with the receiver.",
                    "स्वयंसेवक भोजन लेकर प्राप्तकर्ता के साथ डिलीवरी की पुष्टि करते हैं।",
                  ),
                ],
              ] as const
            ).map(([Icon, title, detail], i) => (
              <Card key={title}>
                <div className="row">
                  <div className={"stamp " + ["success", "warning", "info"][i]}>
                    <Icon />
                  </div>
                  <span aria-hidden>0{i + 1}</span>
                </div>
                <h3>{title}</h3>
                <p>{detail}</p>
              </Card>
            ))}
          </div>
        </section>
        {isAuthenticated && (
          <section className="stack">
            <div className="row">
              <h2>{tr("Your workspace", "आपका कार्यस्थल")}</h2>
              <Link to="/auth" className="text-link">
                {tr("Account details", "खाते का विवरण")}
              </Link>
            </div>
            <div className="how-grid">
              {permittedFlows.map(({ to, title, desc, icon: Icon }) => (
                <Link key={to} className="card" to={to}>
                  <div className="actions">
                    <Icon size={20} />
                    <h3>{title.replace(/^\d+\. /, "")}</h3>
                  </div>
                  <p>{desc}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
        {demoEnabled && (
          <div className="row">
            {!isAuthenticated && <DemoAccounts />}
            <Confirm
              title={tr("Reset the Jaipur demo?", "डेमो रीसेट करें?")}
              detail={tr(
                "This replaces local demo activity with the original Jaipur records.",
                "यह स्थानीय गतिविधि को मूल जयपुर रिकॉर्ड से बदल देगा।",
              )}
              onConfirm={() => {
                resetDemoSeed();
                setResetToast(true);
              }}
              variant="secondary"
            >
              {tr("Reset demo data", "डेमो रीसेट करें")}
            </Confirm>
          </div>
        )}
        {resetToast && (
          <Toast onClose={() => setResetToast(false)}>
            {tr("Jaipur demo restored.", "जयपुर डेमो रीसेट हुआ।")}
          </Toast>
        )}
        <SystemHealthCard state={healthCardState} t={t} onRetry={() => void refreshBackendHealth()} />
      </div>
    </>
  );
}
