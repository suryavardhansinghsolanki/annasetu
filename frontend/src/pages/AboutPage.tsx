import { useTranslation } from "../i18n/locale";
import { FileCheck2, Lock, ShieldCheck } from "lucide-react";
import { useAnnaSetu } from "../context/AnnaSetuContext";
import { Card } from "../components/ui";
import { Link } from "react-router-dom";
import { SeoHead } from "../components/SeoHead";

export function AboutPage() {
  const translate = useTranslation();
  const { locale } = useAnnaSetu();
  const t = (en: string, hi: string) => (locale === "hi" ? hi : en);
  return (
    <>
      <SeoHead
        title={translate("Safety, Privacy & Legal Governance — AnnaSetu", "सुरक्षा और गोपनीयता — AnnaSetu")}
        description={translate("AnnaSetu food safety boundaries, OWASP ASVS security architecture, data minimisation, and FSSAI 2019 alignment checklist.", "खाद्य सुरक्षा, गोपनीयता और FSSAI 2019 के दिशा-निर्देश।")}
        path="/about"
        indexable={true}
      />
      <div className="public-page">
        <div className="page-head">
          <div className="eyebrow">AnnaSetu · अन्नसेतु</div>
          <h1>{t("Safety & privacy", "सुरक्षा और गोपनीयता")}</h1>
          <p>
            {t(
              "AnnaSetu coordinates food rescue and records each handover. Photos and countdowns cannot certify food safety. Temperature readings are entered manually.",
              "अन्नसेतु भोजन वितरण और हर हस्तांतरण का रिकॉर्ड रखता है। तस्वीरें और टाइमर सुरक्षा प्रमाणित नहीं करते। तापमान मैन्युअल रूप से दर्ज होता है।",
            )}
          </p>
        </div>
        <div className="split principles">
          <Card className="stack">
            <h2 className="actions">
              <ShieldCheck />
              {t("Food safety", "खाद्य सुरक्षा")}
            </h2>
            <p>
              {t(
                "We reject food already served or plated for customers. A safety reviewer must approve each eligible batch before dispatch.",
                "पहले परोसा गया भोजन अस्वीकार होता है। भेजने से पहले हर पात्र बैच के लिए समीक्षक की मंज़ूरी ज़रूरी है।",
              )}
            </p>
            <p className="muted">
              {t(
                "The pilot uses default time windows of 4 hours for cooked staples, 2 for high-risk food, 12 for bakery items and 24 for sealed food. These settings require FSSAI 2019 review.",
                "पायलट में पके भोजन के लिए 4 घंटे, उच्च जोखिम के लिए 2, बेकरी के लिए 12 और सीलबंद भोजन के लिए 24 घंटे रखे गए हैं। FSSAI 2019 की समीक्षा ज़रूरी है।",
              )}
            </p>
          </Card>
          <Card className="stack">
            <h2 className="actions">
              <Lock />
              {t("Privacy at handover", "हस्तांतरण में गोपनीयता")}
            </h2>
            <p>
              {t(
                "Public reports omit private addresses and photos. Pickup codes and delivery QR tokens expire and can only be used once for their intended step.",
                "सार्वजनिक रिपोर्ट में निजी पते और फ़ोटो नहीं हैं। पिकअप कोड और डिलीवरी क्यूआर सीमित समय के लिए एक बार काम करते हैं।",
              )}
            </p>
            <p className="muted">
              {t(
                "Beneficiaries never pay. AnnaSetu does not issue 80G tax certificates for in-kind food donations.",
                "लाभार्थी कभी भुगतान नहीं करते। भोजन दान के लिए 80G प्रमाणपत्र जारी नहीं होते।",
              )}
            </p>
          </Card>
        </div>
        <Link to="/impact" className="text-link actions">
          <FileCheck2 size={20} />
          {t("Explore the public impact report", "सार्वजनिक प्रभाव रिपोर्ट देखें")}
        </Link>
      </div>
    </>
  );
}
