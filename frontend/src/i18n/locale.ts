import { useAnnaSetu } from "../context/AnnaSetuContext";

const hindi = (_english: string, translation: string) => translation;
const english = (source: string) => source;

export function useTranslation() {
  return useAnnaSetu().locale === "hi" ? hindi : english;
}

const labels: Record<string, string> = {
 ELIGIBLE:"पात्र", VERIFIED:"सत्यापित", DELIVERED:"वितरित", APPROVED:"मंज़ूर", AVAILABLE:"उपलब्ध", COMPLETED:"पूरा", SETTLED:"भुगतान हुआ", ACTIVE:"सक्रिय", REJECTED:"अस्वीकृत", RECALLED:"वापस बुलाया", SUSPENDED:"निलंबित", EXPIRED:"समय समाप्त", HELD:"रोका गया", HOLD:"रोक", DISPUTED:"विवादित", PENDING:"लंबित", OFFERED:"प्रस्तावित", SUBMITTED:"दर्ज", PARTIALLY_DELIVERED:"आंशिक वितरण", RESERVED:"आरक्षित", REVIEW_REQUIRED:"समीक्षा ज़रूरी", MANUAL_REVIEW:"मानवीय समीक्षा", ACCEPTED:"स्वीकृत", PICKED_UP:"पिकअप हुआ", ASSIGNED:"सौंपा गया", PLANNED:"नियोजित", ALLOCATED:"आवंटित", CANCELLED:"रद्द", PENDING_APPROVAL:"मंज़ूरी बाकी", PENDING_REVIEW:"समीक्षा बाकी", UNVERIFIED:"असत्यापित", MATCHED:"मिलान हुआ", IN_TRANSIT:"रास्ते में", OPEN:"खुला", FILLED:"पूरा", EXCLUDED:"अपात्र", ADMIN:"प्रशासक", SAFETY_REVIEWER:"सुरक्षा समीक्षक", DONOR:"दानदाता", RECEIVER:"प्राप्तकर्ता", VOLUNTEER:"स्वयंसेवक", HOT_HELD:"गर्म", CHILLED:"ठंडा", FROZEN:"जमा हुआ", AMBIENT:"कमरे का तापमान", VEG:"शाकाहारी", NON_VEG:"मांसाहारी", DEMO_ROLE_LOGIN:"डेमो लॉगिन"
};

export function hindiLabel(value:string) {
  return labels[value.toUpperCase().replaceAll(" ","_")] ?? value;
}
