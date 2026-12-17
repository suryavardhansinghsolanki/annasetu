import type { UserRole } from "../types/annasetu";

export interface DemoAccount {
  role: UserRole;
  label: string;
  labelHi: string;
  email: string;
  organisationId: string | null;
  organisationName: string;
  summary: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    role: "admin",
    label: "Admin / Zone Coordinator",
    labelHi: "एडमिन (पूर्ण एक्सेस)",
    email: "admin.demo@annasetu.invalid",
    organisationId: null,
    organisationName: "AnnaSetu Central Operations (Full Access)",
    summary: "Full access to all dashboards, verification queue, matching, payouts, rules, and audit trail.",
  },
  {
    role: "donor",
    label: "Donor (Hotel / Caterer)",
    labelHi: "दानदाता (होटल / केटरर)",
    email: "donor.demo@annasetu.invalid",
    organisationId: "org-donor-hotel",
    organisationName: "Pink City Heritage Hotel Kitchen [SYNTHETIC DEMO]",
    summary: "Post surplus in <60s, schedule Event Mode, use WhatsApp assistant, view own batch passports.",
  },
  {
    role: "receiver",
    label: "Receiver / NGO / Shelter",
    labelHi: "प्राप्तकर्ता (एनजीओ / आश्रय)",
    email: "kitchena.demo@annasetu.invalid",
    organisationId: "org-rec-a",
    organisationName: "Community Kitchen A — Bapu Nagar [SYNTHETIC DEMO]",
    summary: "Post meal demands, accept/decline allocations, update fridge stock, confirm delivery & recalls.",
  },
  {
    role: "volunteer",
    label: "Volunteer / Transport",
    labelHi: "स्वयंसेवक / वाहन चालक",
    email: "volunteer.demo@annasetu.invalid",
    organisationId: "drv-vol-1",
    organisationName: "Rahul S. (Volunteer EV) [SYNTHETIC DEMO]",
    summary: "Accept or cancel transport offers, view multi-pickup routes, verify pickup OTPs, track hours.",
  },
  {
    role: "safety_reviewer",
    label: "Safety Reviewer",
    labelHi: "खाद्य सुरक्षा समीक्षक",
    email: "safety.demo@annasetu.invalid",
    organisationId: null,
    organisationName: "Food Safety Review Desk [SYNTHETIC DEMO]",
    summary: "Approve, hold, or reject batches, log temperature checkpoints, and trigger batch recalls.",
  },
  {
    role: "sponsor",
    label: "Sponsor (View & Pledge)",
    labelHi: "प्रायोजक (फंडिंग)",
    email: "sponsor.demo@annasetu.invalid",
    organisationId: "fund-csr-1",
    organisationName: "Jaipur CSR Hunger Relief Pool [SYNTHETIC DEMO]",
    summary: "View simulated rescue balances and ledger entries, add simulated pledges (no payout approval).",
  },
];

const PUBLIC_PATHS = ["/", "/impact", "/about", "/auth"];

const ROLE_ALLOWED_PREFIXES: Record<UserRole, string[]> = {
  admin: [
    "/",
    "/auth",
    "/donor",
    "/safety",
    "/receiver",
    "/matching",
    "/volunteer",
    "/routes",
    "/passport",
    "/events",
    "/whatsapp",
    "/sponsor",
    "/impact",
    "/about",
    "/admin",
  ],
  donor: ["/", "/auth", "/donor", "/events", "/whatsapp", "/passport", "/impact", "/about"],
  receiver: ["/", "/auth", "/receiver", "/passport", "/impact", "/about"],
  volunteer: ["/", "/auth", "/volunteer", "/routes", "/passport", "/impact", "/about"],
  safety_reviewer: ["/", "/auth", "/safety", "/passport", "/impact", "/about"],
  sponsor: ["/", "/auth", "/sponsor", "/impact", "/about"],
};

export function getDefaultHomeForRole(role: UserRole): string {
  const map: Record<UserRole, string> = {
    admin: "/admin",
    donor: "/donor",
    receiver: "/receiver",
    volunteer: "/volunteer",
    safety_reviewer: "/safety",
    sponsor: "/sponsor",
  };
  return map[role];
}

export function canAccessPath(
  isAuthenticated: boolean,
  role: UserRole,
  pathname: string
): boolean {
  const normalized = pathname.startsWith("/passport/") ? "/passport" : pathname;
  if (PUBLIC_PATHS.includes(normalized)) {
    return true;
  }
  if (!isAuthenticated) {
    return false;
  }
  return ROLE_ALLOWED_PREFIXES[role].includes(normalized);
}
