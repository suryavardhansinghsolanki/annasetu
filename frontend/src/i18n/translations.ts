export type Locale = "en" | "hi";

export interface TranslationBundle {
  brandName: string;
  tagline: string;
  languageToggleLabel: string;
  phaseBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  safetyBannerTitle: string;
  safetyBannerBody: string;
  healthCardTitle: string;
  healthChecking: string;
  healthWaking: string;
  healthConnected: string;
  healthDegraded: string;
  healthOffline: string;
  healthRetry: string;
  healthDbLabel: string;
  healthPostgisLabel: string;
  healthEnvLabel: string;
  healthTimeIstLabel: string;
  healthRequestIdLabel: string;
  yes: string;
  no: string;
  pillarsHeading: string;
  pillars: Array<{
    title: string;
    description: string;
  }>;
  footerLegalNote: string;
  footerSyntheticNote: string;
}

export const TRANSLATIONS: Record<Locale, TranslationBundle> = {
  en: {
    brandName: "AnnaSetu",
    tagline: "Surplus food to verified shelters inside safe time windows",
    languageToggleLabel: "हिंदी",
    phaseBadge: "Phase 0 Live Foundation",
    heroTitle: "Bridge surplus plates to verified shelters before food spoils.",
    heroSubtitle:
      "Hotels, wedding hosts, caterers, and corporate cafeterias coordinate safe surplus food with nearby verified NGOs and community fridges — with spoilage timers, constraint-first matching, and OTP/QR handover.",
    safetyBannerTitle: "Food Safety & Honesty Guardrail",
    safetyBannerBody:
      "This system does not detect bacteria or certify food quality. It flags risk and blocks incomplete or unsafe donations. Beneficiaries never pay, and no real money moves in simulation mode.",
    healthCardTitle: "Live System & Database Health",
    healthChecking: "Checking API and database connectivity...",
    healthWaking: "Waking free-tier backend service (this can take up to 60 seconds)...",
    healthConnected: "Operational",
    healthDegraded: "Degraded (Database / PostGIS issue)",
    healthOffline: "Backend Unreachable",
    healthRetry: "Retry Check",
    healthDbLabel: "Database",
    healthPostgisLabel: "PostGIS Spatial Engine",
    healthEnvLabel: "Environment",
    healthTimeIstLabel: "Server Time (IST)",
    healthRequestIdLabel: "Request ID",
    yes: "Ready",
    no: "Not enabled",
    pillarsHeading: "Core Coordination Architecture",
    pillars: [
      {
        title: "Spoilage-Window Timer",
        description:
          "Server-authoritative countdown from cooking time (4h cooked staples, 2h high-risk, 12h bakery, 24h sealed) blocks expired batches.",
      },
      {
        title: "Constraint-First Matching",
        description:
          "Hard filters verify open capacity, veg/non-veg separation, storage fit, and deadline slack before splitting quantities cleanly.",
      },
      {
        title: "Multi-Pickup Routing",
        description:
          "Optimizes multi-donor pickups and shelter drops inside tight expiry windows, with automatic reassignment on cancellation.",
      },
      {
        title: "OTP / QR Food Passport",
        description:
          "Single-use pickup OTPs, signed delivery QR codes, and append-only Digital Food Passports prove custody without charging beneficiaries.",
      },
    ],
    footerLegalNote:
      "Pilot operations require partner & legal review under FSSAI Recovery and Distribution of Surplus Food Regulations, 2019 and applicable data-protection laws.",
    footerSyntheticNote:
      "All pre-seeded demo partners and simulations are clearly labelled [SYNTHETIC DEMO]. Impact counts only confirmed receiver-acknowledged deliveries.",
  },
  hi: {
    brandName: "अन्नसेतु (AnnaSetu)",
    tagline: "सुरक्षित समय सीमा के भीतर अधिशेष भोजन को सत्यापित आश्रयों तक पहुंचाएं",
    languageToggleLabel: "English",
    phaseBadge: "चरण 0 लाइव नींव",
    heroTitle: "भोजन खराब होने से पहले अतिरिक्त थालियों को सत्यापित आश्रयों तक पहुंचाएं।",
    heroSubtitle:
      "होटल, शादी आयोजक, केटरर्स और कॉर्पोरेट कैंटीन सुरक्षित समय-सीमा के भीतर अतिरिक्त भोजन को नजदीकी सत्यापित एनजीओ और कम्युनिटी फ्रिज से जोड़ते हैं — टाइमर, स्मार्ट मिलान और OTP/QR हैंडओवर के साथ।",
    safetyBannerTitle: "खाद्य सुरक्षा और पारदर्शिता चेतावनी",
    safetyBannerBody:
      "यह प्रणाली बैक्टीरिया की जांच नहीं करती और न ही भोजन की गुणवत्ता प्रमाणित करती है। यह जोखिम को चिह्नित करती है और अधूरे या असुरक्षित दान को रोकती है। लाभार्थियों से कभी कोई शुल्क नहीं लिया जाता।",
    healthCardTitle: "लाइव सिस्टम और डेटाबेस स्थिति",
    healthChecking: "API और डेटाबेस कनेक्शन की जांच हो रही है...",
    healthWaking: "मुफ्त सर्वर शुरू हो रहा है (इसमें 60 सेकंड तक लग सकते हैं)...",
    healthConnected: "सक्रिय (Operational)",
    healthDegraded: "आंशिक बाधा (डेटाबेस / PostGIS जांचें)",
    healthOffline: "बैकएंड उपलब्ध नहीं है",
    healthRetry: "पुनः जांचें",
    healthDbLabel: "डेटाबेस",
    healthPostgisLabel: "PostGIS लोकेशन इंजन",
    healthEnvLabel: "एनवायरनमेंट",
    healthTimeIstLabel: "सर्वर समय (IST)",
    healthRequestIdLabel: "रिक्वेस्ट आईडी",
    yes: "तैयार",
    no: "सक्रिय नहीं",
    pillarsHeading: "मुख्य समन्वय प्रणाली",
    pillars: [
      {
        title: "खराब होने से पहले का टाइमर",
        description:
          "खाना बनने के समय से काउंटडाउन (पका भोजन 4 घंटे, उच्च जोखिम 2 घंटे, बेकरी 12 घंटे, सील्ड 24 घंटे) समय समाप्त होने पर वितरण रोक देता है।",
      },
      {
        title: "नियम-आधारित स्मार्ट मिलान",
        description:
          "शाकाहारी/मांसाहारी अलगाव, भंडारण क्षमता और समय-सीमा की जांच के बाद ही भोजन को कई आश्रयों में बांटा जाता है।",
      },
      {
        title: "मल्टी-पिकअप रूट",
        description:
          "एक ही रूट में कई दानदाताओं से पिकअप और समय-सीमा के भीतर डिलीवरी, रद्द होने पर तुरंत वैकल्पिक व्यवस्था के साथ।",
      },
      {
        title: "OTP / QR डिजिटल फूड पासपोर्ट",
        description:
          "एक बार उपयोग होने वाला पिकअप OTP, QR डिलीवरी पुष्टि और सुरक्षित डिजिटल रिकॉर्ड बिना किसी शुल्क के जवाबदेही सुनिश्चित करता है।",
      },
    ],
    footerLegalNote:
      "वास्तविक पायलट संचालन से पहले FSSAI नियम 2019 और डेटा सुरक्षा कानूनों की कानूनी समीक्षा अनिवार्य है।",
    footerSyntheticNote:
      "सभी डेमो रिकॉर्ड स्पष्ट रूप से [SYNTHETIC DEMO] चिह्नित हैं। प्रभाव आंकड़ों में केवल पुष्टि की गई डिलीवरी ही गिनी जाती है।",
  },
};
