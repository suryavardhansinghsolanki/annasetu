import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { buildInitialJaipurSeed } from "../data/syntheticJaipurSeed";
import {
  fetchCurrentUser,
  fetchDemoAccounts,
  fetchHealthStatus,
  demoLoginRole,
  logoutSession,
  type AuthUserProfile,
  type HealthResponse,
} from "../lib/api";
import {
  DEFAULT_MATCHING_WEIGHTS,
  DEFAULT_SAFETY_RULES,
  runSmartMatching,
  screenDonationBatch,
  simpleDeterministicHash,
} from "../lib/engines";
import type {
  AllocationRecord,
  ApprovalStatus,
  AuditEvent,
  DonationBatch,
  FoodCategory,
  LedgerEntry,
  MatchingPlanResult,
  MatchingWeights,
  Organisation,
  PassportEvent,
  ReceiverDemand,
  SafetyRuleConfig,
  SponsorFund,
  StorageClass,
  TransportJob,
  TransportPartner,
  UserRole,
  WeddingEventPlan,
} from "../types/annasetu";
import { DEMO_ACCOUNTS } from "../lib/rbac";
import type { Locale } from "../i18n/translations";

export interface CreateBatchInput {
  donorOrgId: string;
  foodName: string;
  category: FoodCategory;
  dietary: "VEG" | "NON_VEG";
  totalPortions: number;
  unit: string;
  prepAtIso: string;
  declaredUseByIso: string;
  pickupWindowEndIso: string;
  storageClass: StorageClass;
  handlingHistory: string;
  alreadyServedToCustomers: boolean;
  allergensDeclared: boolean;
  allergensList: string[];
  temperatureCelsius?: number | null;
  photoDataUrl?: string | null;
  photoHash?: string | null;
  donorDeclarationAccepted: boolean;
  isSynthetic?: boolean;
}

interface AnnaSetuContextValue {
  locale: Locale;
  toggleLocale: () => void;
  lowDataMode: boolean;
  toggleLowDataMode: () => void;
  isAuthenticated: boolean;
  activeRole: UserRole;
  activeOrgId: string | null;
  approvalStatus: ApprovalStatus;
  emailVerified: boolean;
  demoEnabled: boolean;
  authLoading: boolean;
  currentUserName: string;
  applyAuthUser: (user: AuthUserProfile) => void;
  refreshAuthSession: () => Promise<void>;
  loginAsDemoRole: (role: UserRole) => Promise<AuthUserProfile | null>;
  logout: () => Promise<void>;
  currentUserEmail: string;
  backendHealth: HealthResponse | null;
  backendConnected: boolean;
  healthLoading: boolean;
  refreshBackendHealth: () => Promise<void>;

  organisations: Organisation[];
  demands: ReceiverDemand[];
  transports: TransportPartner[];
  funds: SponsorFund[];
  ledgerEntries: LedgerEntry[];
  batches: DonationBatch[];
  allocations: AllocationRecord[];
  jobs: TransportJob[];
  passportEvents: PassportEvent[];
  auditEvents: AuditEvent[];
  events: WeddingEventPlan[];
  safetyRules: SafetyRuleConfig;
  matchingWeights: MatchingWeights;
  lastMatchPlan: MatchingPlanResult | null;

  resetDemoSeed: () => void;
  registerOrganisation: (org: Omit<Organisation, "id" | "verificationStatus" | "reliabilityScore" | "violationsCount">) => Organisation;
  verifyOrganisation: (orgId: string, status: "VERIFIED" | "SUSPENDED") => void;
  createDonationBatch: (input: CreateBatchInput) => DonationBatch;
  reviewDonationBatch: (batchId: string, decision: "APPROVE" | "REJECT" | "HOLD", note: string) => void;
  recallDonationBatch: (batchId: string, reason: string) => void;
  acknowledgeRecall: (allocationId: string) => void;
  addTemperatureCheckpoint: (
    batchId: string,
    stage: "PICKUP" | "TRANSIT" | "DELIVERY",
    tempCelsius: number,
    note: string
  ) => void;
  createReceiverDemand: (demand: Omit<ReceiverDemand, "id" | "remainingPortions">) => ReceiverDemand;
  updateFridgeStock: (demandId: string, stockNote: string) => void;
  planDonationMatch: (batchId: string, idempotencyKey?: string) => MatchingPlanResult;
  acceptAllocation: (allocationId: string) => void;
  declineAllocation: (allocationId: string, reason?: string) => void;
  acceptJobOffer: (jobId: string) => void;
  cancelJobOfferAndReplan: (jobId: string, reason: string) => { replanned: boolean; message: string };
  verifyPickupOtp: (jobId: string, otpInput: string) => { ok: boolean; message: string };
  verifyDeliveryQr: (
    jobId: string,
    qrInput: string,
    actualDeliveredPortions: number,
    residualReason?: string
  ) => { ok: boolean; message: string };
  addSponsorContribution: (
    fundId: string,
    amountPaise: number,
    sponsorName: string,
    channel: SponsorFund["channel"]
  ) => void;
  setFundsExhaustedDemo: (exhausted: boolean) => void;
  approveJobPayout: (jobId: string, approverRole: UserRole) => { ok: boolean; message: string };
  scheduleWeddingEvent: (
    plan: Omit<WeddingEventPlan, "id" | "status" | "preCommittedReceiverIds" | "prePositionedVolunteerIds">
  ) => WeddingEventPlan;
  triggerWeddingFoodReady: (eventId: string, actualPortions: number) => DonationBatch | null;
  updateSafetyRules: (rules: SafetyRuleConfig) => void;
  updateMatchingWeights: (weights: MatchingWeights) => void;
  toggleVolunteerShift: (driverId: string) => void;
}

const AnnaSetuContext = createContext<AnnaSetuContextValue | null>(null);
const STORAGE_KEY = "annasetu_local_state_v1";

interface PersistedState {
  locale?: Locale;
  lowDataMode?: boolean;
  organisations?: Organisation[];
  demands?: ReceiverDemand[];
  transports?: TransportPartner[];
  funds?: SponsorFund[];
  ledgerEntries?: LedgerEntry[];
  batches?: DonationBatch[];
  allocations?: AllocationRecord[];
  jobs?: TransportJob[];
  passportEvents?: PassportEvent[];
  auditEvents?: AuditEvent[];
  events?: WeddingEventPlan[];
  safetyRules?: SafetyRuleConfig;
  matchingWeights?: MatchingWeights;
}

const IS_PROD_MODE = import.meta.env.VITE_APP_ENV === "production";

function loadPersistedState(): PersistedState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    if (IS_PROD_MODE) {
      // Production strictly uses live API data — never hydrate cached synthetic/demo records.
      return { locale: parsed.locale, lowDataMode: parsed.lowDataMode };
    }
    return parsed;
  } catch {
    return null;
  }
}

export function AnnaSetuProvider({ children }: { children: ReactNode }) {
  const saved = loadPersistedState();
  const [locale, setLocale] = useState<Locale>(
    saved?.locale ?? (import.meta.env.VITE_DEFAULT_LOCALE === "hi" ? "hi" : "en")
  );
  const [lowDataMode, setLowDataMode] = useState(saved?.lowDataMode ?? false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>("donor");
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [currentUserEmail, setCurrentUserEmail] = useState("guest@annasetu.invalid");
  const [currentUserName, setCurrentUserName] = useState("Guest");
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>("PENDING");
  const [emailVerified, setEmailVerified] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(
    !IS_PROD_MODE && import.meta.env.VITE_SHOW_DEMO_BANNER !== "false"
  );
  const [authLoading, setAuthLoading] = useState(true);
  const authGenerationRef = useRef(0);
  const [backendHealth, setBackendHealth] = useState<HealthResponse | null>(null);
  const [backendConnected, setBackendConnected] = useState(false);
  const [healthLoading, setHealthLoading] = useState(true);

  const initialSeed = IS_PROD_MODE ? null : buildInitialJaipurSeed();
  const [organisations, setOrganisations] = useState<Organisation[]>(
    saved?.organisations ?? initialSeed?.organisations ?? []
  );
  const [demands, setDemands] = useState<ReceiverDemand[]>(
    saved?.demands ?? initialSeed?.demands ?? []
  );
  const [transports, setTransports] = useState<TransportPartner[]>(
    saved?.transports ?? initialSeed?.transports ?? []
  );
  const [funds, setFunds] = useState<SponsorFund[]>(saved?.funds ?? initialSeed?.funds ?? []);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(
    saved?.ledgerEntries ??
      (IS_PROD_MODE
        ? []
        : [
            {
              id: "led-init-1",
              fundId: "fund-csr-1",
              state: "AVAILABLE",
              amountPaise: 150_000,
              idempotencyKey: "seed-fund-csr-1",
              note: "Initial simulated CSR hunger relief pledge [SYNTHETIC DEMO]",
              actor: "Sponsor Portal Seed",
              timestampIso: new Date().toISOString(),
            },
          ])
  );
  const [batches, setBatches] = useState<DonationBatch[]>(saved?.batches ?? initialSeed?.batches ?? []);
  const [allocations, setAllocations] = useState<AllocationRecord[]>(saved?.allocations ?? []);
  const [jobs, setJobs] = useState<TransportJob[]>(saved?.jobs ?? []);
  const [passportEvents, setPassportEvents] = useState<PassportEvent[]>(
    saved?.passportEvents ??
      (IS_PROD_MODE
        ? []
        : [
            {
              id: "pe-seed-1",
              batchId: "batch-500-demo",
              eventType: "BATCH_SUBMITTED_AND_APPROVED",
              actor: "Safety Lead [SYNTHETIC DEMO]",
              summary: "500 veg portions verified under pilot rules; ready for matching split test.",
              timestampIso: new Date().toISOString(),
            },
          ])
  );
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(
    saved?.auditEvents ??
      (IS_PROD_MODE
        ? []
        : [
            {
              id: "aud-seed-1",
              actor: "System Seed",
              role: "admin",
              action: "SEED_INITIALIZED",
              entityType: "system",
              entityId: "jaipur-demo",
              detail: "Initialized synthetic Jaipur pilot dataset [SYNTHETIC DEMO].",
              timestampIso: new Date().toISOString(),
            },
          ])
  );
  const [events, setEvents] = useState<WeddingEventPlan[]>(saved?.events ?? initialSeed?.events ?? []);
  const [safetyRules, setSafetyRules] = useState<SafetyRuleConfig>(
    saved?.safetyRules ?? DEFAULT_SAFETY_RULES
  );
  const [matchingWeights, setMatchingWeights] = useState<MatchingWeights>(
    saved?.matchingWeights ?? DEFAULT_MATCHING_WEIGHTS
  );
  const [lastMatchPlan, setLastMatchPlan] = useState<MatchingPlanResult | null>(null);
  const [usedIdempotencyKeys, setUsedIdempotencyKeys] = useState<Record<string, MatchingPlanResult>>({});

  const appendAudit = useCallback(
    (entry: Omit<AuditEvent, "id" | "timestampIso">) => {
      setAuditEvents((prev) => [
        {
          ...entry,
          id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestampIso: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const appendPassport = useCallback(
    (batchId: string, eventType: string, actor: string, summary: string) => {
      setPassportEvents((prev) => [
        ...prev,
        {
          id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          batchId,
          eventType,
          actor,
          summary,
          timestampIso: new Date().toISOString(),
        },
      ]);
    },
    []
  );

  const refreshBackendHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const data = await fetchHealthStatus();
      setBackendHealth(data);
      setBackendConnected(data.database.connected);
    } catch {
      setBackendConnected(false);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const applyAuthUser = useCallback((user: AuthUserProfile) => {
    authGenerationRef.current += 1;
    const mappedOrg =
      DEMO_ACCOUNTS.find((a) => a.email === user.email)?.organisationId ??
      user.organisation_id ??
      null;
    setIsAuthenticated(true);
    setActiveRole(user.role);
    setActiveOrgId(mappedOrg);
    setCurrentUserEmail(user.email);
    setCurrentUserName(user.full_name || user.email);
    setApprovalStatus(user.approval_status);
    setEmailVerified(user.email_verified);
    if (typeof user.demo_enabled === "boolean") {
      setDemoEnabled(user.demo_enabled);
    }
  }, []);

  const refreshAuthSession = useCallback(async () => {
    const gen = authGenerationRef.current;
    setAuthLoading(true);
    try {
      const [me, demoInfo] = await Promise.all([fetchCurrentUser(), fetchDemoAccounts()]);
      const liveDemoAllowed =
        demoInfo.demo_enabled &&
        !IS_PROD_MODE &&
        import.meta.env.VITE_SHOW_DEMO_BANNER !== "false";
      setDemoEnabled(liveDemoAllowed);
      if (demoInfo.demo_enabled === false) {
        // Production backend explicitly disables demo mode -> purge synthetic records cleanly.
        setOrganisations((prev) => prev.filter((o) => !o.isSynthetic));
        setDemands((prev) => prev.filter((d) => !d.isSynthetic));
        setTransports((prev) => prev.filter((tr) => !tr.isSynthetic));
        setFunds((prev) => prev.filter((f) => !f.isSynthetic));
        setBatches((prev) => prev.filter((b) => !b.isSynthetic));
        setEvents((prev) => prev.filter((ev) => !ev.isSynthetic));
        setLedgerEntries((prev) => prev.filter((l) => !l.note.includes("[SYNTHETIC DEMO]")));
        setPassportEvents((prev) => prev.filter((pe) => !pe.actor.includes("[SYNTHETIC DEMO]")));
        setAuditEvents((prev) => prev.filter((au) => !au.detail.includes("[SYNTHETIC DEMO]")));
      }
      if (authGenerationRef.current !== gen) {
        return;
      }
      if (me) {
        applyAuthUser(me);
      } else {
        setIsAuthenticated(false);
        setActiveOrgId(null);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [applyAuthUser]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    void refreshBackendHealth();
    void refreshAuthSession();
  }, [refreshBackendHealth, refreshAuthSession]);

  useEffect(() => {
    try {
      const payload: PersistedState = IS_PROD_MODE
        ? { locale, lowDataMode }
        : {
            locale,
            lowDataMode,
            organisations,
            demands,
            transports,
            funds,
            ledgerEntries,
            batches,
            allocations,
            jobs,
            passportEvents,
            auditEvents,
            events,
            safetyRules,
            matchingWeights,
          };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in private browsing
    }
  }, [
    locale,
    lowDataMode,
    organisations,
    demands,
    transports,
    funds,
    ledgerEntries,
    batches,
    allocations,
    jobs,
    passportEvents,
    auditEvents,
    events,
    safetyRules,
    matchingWeights,
  ]);

  const loginAsDemoRole = useCallback(
    async (role: UserRole): Promise<AuthUserProfile | null> => {
      try {
        const res = await demoLoginRole(role);
        applyAuthUser(res.user);
        appendAudit({
          actor: res.user.email,
          role: res.user.role,
          action: "DEMO_ROLE_LOGIN",
          entityType: "session",
          entityId: res.user.role,
          detail: `Signed in via /auth/demo-login (${res.user.role})`,
        });
        return res.user;
      } catch {
        return null;
      }
    },
    [applyAuthUser, appendAudit]
  );

  const logout = useCallback(async () => {
    authGenerationRef.current += 1;
    await logoutSession();
    setIsAuthenticated(false);
    setActiveOrgId(null);
    setCurrentUserEmail("guest@annasetu.invalid");
    setCurrentUserName("Guest");
    setApprovalStatus("PENDING");
    setEmailVerified(false);
  }, []);

  const resetDemoSeed = useCallback(() => {
    if (IS_PROD_MODE || !demoEnabled) {
      return;
    }
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    const fresh = buildInitialJaipurSeed();
    setOrganisations(fresh.organisations);
    setDemands(fresh.demands);
    setTransports(fresh.transports);
    setFunds(fresh.funds);
    setBatches(fresh.batches);
    setEvents(fresh.events);
    setAllocations([]);
    setJobs([]);
    setLastMatchPlan(null);
    setUsedIdempotencyKeys({});
    setLedgerEntries([
      {
        id: "led-reset-1",
        fundId: "fund-csr-1",
        state: "AVAILABLE",
        amountPaise: 150_000,
        idempotencyKey: `reset-${Date.now()}`,
        note: "Reset simulated CSR pool [SYNTHETIC DEMO]",
        actor: "Operator",
        timestampIso: new Date().toISOString(),
      },
    ]);
  }, [demoEnabled]);

  const registerOrganisation: AnnaSetuContextValue["registerOrganisation"] = (orgInput) => {
    const newOrg: Organisation = {
      ...orgInput,
      id: `org-${Date.now()}`,
      verificationStatus: "PENDING",
      reliabilityScore: 0.85,
      violationsCount: 0,
    };
    setOrganisations((prev) => [newOrg, ...prev]);
    appendAudit({
      actor: orgInput.contactEmail,
      role: orgInput.role,
      action: "ORG_REGISTERED",
      entityType: "organisation",
      entityId: newOrg.id,
      newState: "PENDING",
      detail: `Registered ${newOrg.name} (awaiting admin verification).`,
    });
    return newOrg;
  };

  const verifyOrganisation = (orgId: string, status: "VERIFIED" | "SUSPENDED") => {
    setOrganisations((prev) =>
      prev.map((o) => (o.id === orgId ? { ...o, verificationStatus: status } : o))
    );
    appendAudit({
      actor: currentUserEmail,
      role: "admin",
      action: `ORG_${status}`,
      entityType: "organisation",
      entityId: orgId,
      newState: status,
      detail: `Admin marked organisation ${orgId} as ${status}.`,
    });
  };

  const createDonationBatch = (input: CreateBatchInput): DonationBatch => {
    const donorOrg = organisations.find((o) => o.id === input.donorOrgId);
    const existingHashes = new Set(
      batches.map((b) => b.photoHash).filter((h): h is string => Boolean(h))
    );
    const screening = screenDonationBatch(
      {
        foodName: input.foodName,
        category: input.category,
        totalPortions: input.totalPortions,
        prepAtIso: input.prepAtIso,
        declaredUseByIso: input.declaredUseByIso,
        pickupWindowEndIso: input.pickupWindowEndIso,
        storageClass: input.storageClass,
        handlingHistory: input.handlingHistory,
        alreadyServedToCustomers: input.alreadyServedToCustomers,
        allergensDeclared: input.allergensDeclared,
        temperatureCelsius: input.temperatureCelsius,
        photoHash: input.photoHash,
        donorDeclarationAccepted: input.donorDeclarationAccepted,
      },
      donorOrg,
      existingHashes,
      safetyRules
    );

    const status =
      screening.decision === "REJECTED"
        ? "REJECTED"
        : screening.decision === "MANUAL_REVIEW"
          ? "REVIEW_REQUIRED"
          : "SUBMITTED"; // Fail closed: awaits human Safety Reviewer approval!

    const id = `batch-${Date.now()}`;
    const code = `AS-${Math.floor(1000 + Math.random() * 8999)}`;
    const newBatch: DonationBatch = {
      id,
      code,
      donorOrgId: input.donorOrgId,
      donorName: donorOrg?.name ?? "Unknown Donor",
      foodName: input.foodName,
      category: input.category,
      dietary: input.dietary,
      totalPortions: input.totalPortions,
      remainingPortions: input.totalPortions,
      unit: input.unit,
      prepAtIso: input.prepAtIso,
      declaredUseByIso: input.declaredUseByIso,
      pickupWindowEndIso: input.pickupWindowEndIso,
      storageClass: input.storageClass,
      handlingHistory: input.handlingHistory,
      alreadyServedToCustomers: input.alreadyServedToCustomers,
      allergensDeclared: input.allergensDeclared,
      allergensList: input.allergensList,
      temperatureCelsius: input.temperatureCelsius,
      photoDataUrl: input.photoDataUrl,
      photoHash: input.photoHash,
      donorDeclarationAccepted: input.donorDeclarationAccepted,
      location: donorOrg?.location ?? { lat: 26.9124, lng: 75.7873, label: "Jaipur" },
      status,
      screening,
      checkpoints:
        input.temperatureCelsius !== null && input.temperatureCelsius !== undefined
          ? [
              {
                id: `cp-${Date.now()}`,
                actor: donorOrg?.contactName ?? "Donor",
                stage: "PICKUP",
                tempCelsius: input.temperatureCelsius,
                note: "Declared at listing creation",
                recordedAtIso: new Date().toISOString(),
              },
            ]
          : [],
      isSynthetic: input.isSynthetic ?? donorOrg?.isSynthetic ?? false,
      createdAtIso: new Date().toISOString(),
    };

    setBatches((prev) => [newBatch, ...prev]);
    appendPassport(
      id,
      "BATCH_CREATED",
      donorOrg?.name ?? "Donor",
      `Created ${code} (${input.totalPortions} ${input.unit}) -> screening=${screening.decision}`
    );
    appendAudit({
      actor: currentUserEmail,
      role: "donor",
      action: "DONATION_CREATED",
      entityType: "donation",
      entityId: id,
      newState: status,
      detail: `Screening: ${screening.decision} (${screening.reasonCodes.join(", ")})`,
    });
    return newBatch;
  };

  const reviewDonationBatch = (
    batchId: string,
    decision: "APPROVE" | "REJECT" | "HOLD",
    note: string
  ) => {
    setBatches((prev) =>
      prev.map((b) => {
        if (b.id !== batchId) return b;
        // Never allow human approval if hard-rejected for served/expired food!
        const hardBlocked =
          b.alreadyServedToCustomers ||
          b.screening.reasonCodes.includes("SAFE_WINDOW_EXPIRED") ||
          b.screening.reasonCodes.includes("ALREADY_SERVED_OR_PLATED");
        if (decision === "APPROVE" && hardBlocked) {
          return b;
        }
        const nextStatus =
          decision === "APPROVE"
            ? "ELIGIBLE"
            : decision === "HOLD"
              ? "HOLD"
              : "REJECTED";
        return {
          ...b,
          status: nextStatus,
          reviewedBy: currentUserEmail,
          reviewerNote: note,
        };
      })
    );
    appendPassport(
      batchId,
      `SAFETY_REVIEW_${decision}`,
      `Safety Reviewer (${currentUserEmail})`,
      note || `Reviewer marked batch ${decision}`
    );
    appendAudit({
      actor: currentUserEmail,
      role: "safety_reviewer",
      action: `SAFETY_REVIEW_${decision}`,
      entityType: "donation",
      entityId: batchId,
      newState: decision,
      detail: note,
    });
  };

  const recallDonationBatch = (batchId: string, reason: string) => {
    setBatches((prev) =>
      prev.map((b) => (b.id === batchId ? { ...b, status: "RECALLED", reviewerNote: reason } : b))
    );
    setAllocations((prev) =>
      prev.map((a) =>
        a.batchId === batchId && a.status !== "DELIVERED"
          ? { ...a, status: "HELD", recallAcknowledged: false }
          : a
      )
    );
    setJobs((prev) =>
      prev.map((j) =>
        j.batchId === batchId && j.status !== "DELIVERED" ? { ...j, status: "HELD" } : j
      )
    );
    appendPassport(
      batchId,
      "BATCH_RECALLED",
      `Safety Lead (${currentUserEmail})`,
      `RECALL: ${reason}. All uncollected allocations frozen; receivers notified.`
    );
    appendAudit({
      actor: currentUserEmail,
      role: "safety_reviewer",
      action: "DONATION_RECALLED",
      entityType: "donation",
      entityId: batchId,
      newState: "RECALLED",
      detail: reason,
    });
  };

  const acknowledgeRecall = (allocationId: string) => {
    setAllocations((prev) =>
      prev.map((a) =>
        a.id === allocationId
          ? { ...a, recallAcknowledged: true, acknowledgedAtIso: new Date().toISOString() }
          : a
      )
    );
    const alloc = allocations.find((a) => a.id === allocationId);
    if (alloc) {
      appendPassport(
        alloc.batchId,
        "RECALL_ACKNOWLEDGED",
        alloc.receiverName,
        `Receiver acknowledged recall for ${alloc.allocatedPortions} portions.`
      );
    }
  };

  const addTemperatureCheckpoint = (
    batchId: string,
    stage: "PICKUP" | "TRANSIT" | "DELIVERY",
    tempCelsius: number,
    note: string
  ) => {
    setBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              checkpoints: [
                ...b.checkpoints,
                {
                  id: `cp-${Date.now()}`,
                  actor: currentUserEmail,
                  stage,
                  tempCelsius,
                  note,
                  recordedAtIso: new Date().toISOString(),
                },
              ],
            }
          : b
      )
    );
    appendPassport(
      batchId,
      `TEMP_CHECKPOINT_${stage}`,
      currentUserEmail,
      `Manual reading ${tempCelsius}°C (${stage}): ${note}`
    );
  };

  const createReceiverDemand: AnnaSetuContextValue["createReceiverDemand"] = (demandInput) => {
    const created: ReceiverDemand = {
      ...demandInput,
      id: `dem-${Date.now()}`,
      remainingPortions: demandInput.requiredPortions,
    };
    setDemands((prev) => [created, ...prev]);
    appendAudit({
      actor: currentUserEmail,
      role: "receiver",
      action: "DEMAND_POSTED",
      entityType: "demand",
      entityId: created.id,
      detail: `${created.receiverName} requested ${created.requiredPortions} portions.`,
    });
    return created;
  };

  const updateFridgeStock = (demandId: string, stockNote: string) => {
    setDemands((prev) =>
      prev.map((d) => (d.id === demandId ? { ...d, fridgeStockNote: stockNote } : d))
    );
  };

  const planDonationMatch = (batchId: string, idempotencyKey?: string): MatchingPlanResult => {
    if (idempotencyKey && usedIdempotencyKeys[idempotencyKey]) {
      return usedIdempotencyKeys[idempotencyKey];
    }
    const batch = batches.find((b) => b.id === batchId);
    if (!batch) {
      return {
        feasible: false,
        errorCode: "BATCH_NOT_ELIGIBLE",
        allocations: [],
        jobs: [],
        evaluations: [],
        totalAllocated: 0,
        unallocatedPortions: 0,
        totalReservedPaise: 0,
      };
    }

    const totalAvailablePaise = funds.reduce((s, f) => s + f.availablePaise, 0);
    const plan = runSmartMatching(
      batch,
      demands,
      transports,
      totalAvailablePaise,
      matchingWeights,
      safetyRules
    );
    setLastMatchPlan(plan);

    if (plan.feasible) {
      if (idempotencyKey) {
        setUsedIdempotencyKeys((prev) => ({ ...prev, [idempotencyKey]: plan }));
      }
      // Atomically commit batch remaining, demand remaining, funding reservations, allocations & jobs
      setBatches((prev) =>
        prev.map((b) =>
          b.id === batchId
            ? {
                ...b,
                remainingPortions: b.remainingPortions - plan.totalAllocated,
                status: "PLANNED",
              }
            : b
        )
      );
      setDemands((prev) =>
        prev.map((d) => {
          const hit = plan.allocations.find((a) => a.demandId === d.id);
          return hit ? { ...d, remainingPortions: Math.max(0, d.remainingPortions - hit.allocatedPortions) } : d;
        })
      );
      if (plan.totalReservedPaise > 0) {
        let toReserve = plan.totalReservedPaise;
        setFunds((prev) =>
          prev.map((f) => {
            if (toReserve <= 0 || f.availablePaise <= 0) return f;
            const take = Math.min(toReserve, f.availablePaise);
            toReserve -= take;
            return {
              ...f,
              availablePaise: f.availablePaise - take,
              reservedPaise: f.reservedPaise + take,
            };
          })
        );
        setLedgerEntries((prev) => [
          {
            id: `led-${Date.now()}`,
            fundId: funds[0]?.id ?? "fund-csr-1",
            state: "RESERVED",
            amountPaise: plan.totalReservedPaise,
            idempotencyKey: idempotencyKey ?? `plan-${batchId}-${Date.now()}`,
            note: `Reserved transport cost for ${batch.code}`,
            actor: currentUserEmail,
            timestampIso: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      setAllocations((prev) => [...plan.allocations, ...prev]);
      setJobs((prev) => [...plan.jobs, ...prev]);
      appendPassport(
        batchId,
        "MATCHING_PLANNED",
        "Matching Engine",
        `Allocated ${plan.totalAllocated} portions across ${plan.allocations.length} receiver(s).`
      );
      appendAudit({
        actor: currentUserEmail,
        role: "admin",
        action: "MATCH_PLANNED",
        entityType: "donation",
        entityId: batchId,
        newState: "PLANNED",
        detail: `Allocated ${plan.totalAllocated} portions, reserved ${plan.totalReservedPaise} paise.`,
      });
    }
    return plan;
  };

  const acceptAllocation = (allocationId: string) => {
    setAllocations((prev) =>
      prev.map((a) => (a.id === allocationId ? { ...a, status: "ACCEPTED" } : a))
    );
    const alloc = allocations.find((a) => a.id === allocationId);
    if (alloc) {
      appendPassport(
        alloc.batchId,
        "RECEIVER_ACCEPTED",
        alloc.receiverName,
        `Receiver confirmed capacity and accepted ${alloc.allocatedPortions} portions.`
      );
    }
  };

  const declineAllocation = (allocationId: string, reason = "Receiver capacity changed") => {
    const alloc = allocations.find((a) => a.id === allocationId);
    if (!alloc || alloc.status === "DELIVERED") return;
    setAllocations((prev) =>
      prev.map((a) => (a.id === allocationId ? { ...a, status: "REJECTED" } : a))
    );
    setBatches((prev) =>
      prev.map((b) =>
        b.id === alloc.batchId
          ? {
              ...b,
              remainingPortions: Math.min(b.totalPortions, b.remainingPortions + alloc.allocatedPortions),
              status: "ELIGIBLE",
            }
          : b
      )
    );
    setDemands((prev) =>
      prev.map((d) =>
        d.id === alloc.demandId
          ? { ...d, remainingPortions: Math.min(d.requiredPortions, d.remainingPortions + alloc.allocatedPortions) }
          : d
      )
    );
    const linkedJob = jobs.find((j) => j.allocationId === allocationId && j.status !== "DELIVERED");
    if (linkedJob && linkedJob.estimatedCostPaise > 0) {
      setFunds((prev) =>
        prev.map((f, idx) =>
          idx === 0
            ? {
                ...f,
                availablePaise: f.availablePaise + linkedJob.estimatedCostPaise,
                reservedPaise: Math.max(0, f.reservedPaise - linkedJob.estimatedCostPaise),
              }
            : f
        )
      );
    }
    if (linkedJob) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === linkedJob.id ? { ...j, status: "CANCELLED" as const, cancellationReason: reason } : j
        )
      );
    }
    appendPassport(
      alloc.batchId,
      "RECEIVER_DECLINED_RELEASED",
      alloc.receiverName,
      `Declined (${reason}). Released ${alloc.allocatedPortions} portions back for replanning.`
    );
  };

  const acceptJobOffer = (jobId: string) => {
    setJobs((prev) => prev.map((j) => (j.id === jobId ? { ...j, status: "ACCEPTED" } : j)));
    const job = jobs.find((j) => j.id === jobId);
    if (job) {
      setAllocations((prev) =>
        prev.map((a) => (a.id === job.allocationId ? { ...a, status: "ASSIGNED" } : a))
      );
      appendPassport(job.batchId, "DRIVER_ACCEPTED", job.driverName, `Accepted job ${jobId}.`);
    }
  };

  const cancelJobOfferAndReplan = (jobId: string, reason: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return { replanned: false, message: "Job not found." };

    // Release reserved cost back to available fund
    if (job.estimatedCostPaise > 0) {
      setFunds((prev) =>
        prev.map((f, idx) =>
          idx === 0
            ? {
                ...f,
                availablePaise: f.availablePaise + job.estimatedCostPaise,
                reservedPaise: Math.max(0, f.reservedPaise - job.estimatedCostPaise),
              }
            : f
        )
      );
      setLedgerEntries((prev) => [
        {
          id: `led-rel-${Date.now()}`,
          fundId: funds[0]?.id ?? "fund-csr-1",
          jobId,
          state: "RELEASED",
          amountPaise: job.estimatedCostPaise,
          idempotencyKey: `release-${jobId}`,
          note: `Released reservation on driver cancellation (${reason})`,
          actor: currentUserEmail,
          timestampIso: new Date().toISOString(),
        },
        ...prev,
      ]);
    }

    const totalAvail = funds.reduce((s, f) => s + f.availablePaise, 0) + job.estimatedCostPaise;
    const alloc = allocations.find((a) => a.id === job.allocationId);
    const replacement = transports.find(
      (t) =>
        t.id !== job.driverId &&
        t.available &&
        t.shiftActive &&
        t.maxPortions >= (alloc?.allocatedPortions ?? 1) &&
        t.estimatedRatePaise <= totalAvail
    );

    if (!replacement) {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId ? { ...j, status: "CANCELLED", cancellationReason: reason } : j
        )
      );
      appendPassport(
        job.batchId,
        "DRIVER_CANCELLED_NO_FALLBACK",
        job.driverName,
        `Cancelled (${reason}); coordinator alerted — no funded replacement available.`
      );
      return {
        replanned: false,
        message: "Cancelled & funds released. Coordinator alerted (no funded replacement).",
      };
    }

    const newJobId = `job-replan-${Date.now()}`;
    const newOtp = String(1000 + Math.floor(Math.random() * 9000));
    const newQr = `ASQR-REPLAN-${newJobId.slice(-6)}`;
    const replacementJob: TransportJob = {
      ...job,
      id: newJobId,
      driverId: replacement.id,
      driverName: replacement.name,
      mode: replacement.mode,
      estimatedCostPaise: replacement.estimatedRatePaise,
      status: "OFFERED",
      pickupOtpDisplay: newOtp,
      pickupOtpHash: simpleDeterministicHash(`${newJobId}:${newOtp}`),
      pickupOtpUsed: false,
      deliveryQrToken: newQr,
      deliveryQrHash: simpleDeterministicHash(`${newJobId}:${newQr}`),
      deliveryQrUsed: false,
      cancellationReason: undefined,
    };

    if (replacement.estimatedRatePaise > 0) {
      setFunds((prev) =>
        prev.map((f, idx) =>
          idx === 0
            ? {
                ...f,
                availablePaise: Math.max(0, f.availablePaise - replacement.estimatedRatePaise),
                reservedPaise: f.reservedPaise + replacement.estimatedRatePaise,
              }
            : f
        )
      );
    }

    setJobs((prev) => [
      replacementJob,
      ...prev.map((j) =>
        j.id === jobId ? { ...j, status: "CANCELLED" as const, cancellationReason: reason } : j
      ),
    ]);

    appendPassport(
      job.batchId,
      "DRIVER_CANCELLED_REPLANNED",
      job.driverName,
      `Cancelled (${reason}) -> Reassigned automatically to ${replacement.name}.`
    );
    return {
      replanned: true,
      message: `Cancelled old offer and reassigned cleanly to ${replacement.name}.`,
    };
  };

  const verifyPickupOtp = (jobId: string, otpInput: string) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, message: "Job not found." };
    if (job.status === "HELD" || job.status === "CANCELLED") {
      return { ok: false, message: `Blocked: job is ${job.status}.` };
    }
    if (job.pickupOtpUsed) {
      return { ok: false, message: "409 REPLAY DENIED: Pickup OTP has already been used." };
    }
    const candidateHash = simpleDeterministicHash(`${jobId}:${otpInput.trim()}`);
    if (candidateHash !== job.pickupOtpHash) {
      return { ok: false, message: "409 INVALID OTP: Does not match this specific job." };
    }

    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId ? { ...j, status: "PICKED_UP", pickupOtpUsed: true } : j
      )
    );
    setAllocations((prev) =>
      prev.map((a) => (a.id === job.allocationId ? { ...a, status: "PICKED_UP" } : a))
    );
    appendPassport(job.batchId, "PICKUP_OTP_VERIFIED", job.driverName, `Single-use OTP consumed for job ${jobId}.`);
    return { ok: true, message: "Pickup OTP verified & consumed (single-use)." };
  };

  const verifyDeliveryQr = (
    jobId: string,
    qrInput: string,
    actualDeliveredPortions: number,
    residualReason?: string
  ) => {
    const job = jobs.find((j) => j.id === jobId);
    if (!job) return { ok: false, message: "Job not found." };
    if (job.status === "HELD" || job.status === "CANCELLED") {
      return { ok: false, message: `Blocked: job is ${job.status}.` };
    }
    if (job.deliveryQrUsed) {
      return { ok: false, message: "409 REPLAY DENIED: Delivery QR has already been consumed." };
    }
    const candidateHash = simpleDeterministicHash(`${jobId}:${qrInput.trim()}`);
    if (candidateHash !== job.deliveryQrHash) {
      return { ok: false, message: "409 INVALID QR: Token does not belong to this job." };
    }
    const alloc = allocations.find((a) => a.id === job.allocationId);
    if (!alloc) return { ok: false, message: "Allocation not found." };
    const safeDelivered = Math.max(0, Math.min(alloc.allocatedPortions, actualDeliveredPortions));
    const residual = alloc.allocatedPortions - safeDelivered;

    setJobs((prev) =>
      prev.map((j) =>
        j.id === jobId ? { ...j, status: "DELIVERED", deliveryQrUsed: true } : j
      )
    );
    setAllocations((prev) =>
      prev.map((a) =>
        a.id === alloc.id
          ? {
              ...a,
              status: "DELIVERED",
              deliveredPortions: safeDelivered,
              residualPortions: residual,
              residualReason: residual > 0 ? residualReason || "Partial drop recorded" : undefined,
              acknowledgedAtIso: new Date().toISOString(),
            }
          : a
      )
    );
    setBatches((prev) =>
      prev.map((b) =>
        b.id === job.batchId
          ? { ...b, status: residual > 0 ? "PARTIALLY_DELIVERED" : "COMPLETED" }
          : b
      )
    );
    setTransports((prev) =>
      prev.map((t) =>
        t.id === job.driverId
          ? {
              ...t,
              completedDeliveries: t.completedDeliveries + 1,
              serviceMinutes: t.serviceMinutes + job.etaMinutes,
            }
          : t
      )
    );

    appendPassport(
      job.batchId,
      "DELIVERY_QR_CONFIRMED",
      alloc.receiverName,
      `QR verified: ${safeDelivered}/${alloc.allocatedPortions} portions confirmed.${residual > 0 ? ` Residual: ${residual} (${residualReason || "partial"}).` : ""}`
    );
    return {
      ok: true,
      message: `Delivery QR confirmed for ${safeDelivered} portions (single-use token consumed).`,
    };
  };

  const addSponsorContribution = (
    fundId: string,
    amountPaise: number,
    sponsorName: string,
    channel: SponsorFund["channel"]
  ) => {
    if (amountPaise <= 0) return;
    setFunds((prev) =>
      prev.map((f) =>
        f.id === fundId ? { ...f, availablePaise: f.availablePaise + amountPaise } : f
      )
    );
    setLedgerEntries((prev) => [
      {
        id: `led-add-${Date.now()}`,
        fundId,
        state: "AVAILABLE",
        amountPaise,
        idempotencyKey: `pledge-${Date.now()}`,
        note: `Simulated ${channel} pledge by ${sponsorName} (no real money moves)`,
        actor: sponsorName,
        timestampIso: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const setFundsExhaustedDemo = (exhausted: boolean) => {
    setFunds((prev) =>
      prev.map((f, idx) => ({
        ...f,
        availablePaise: exhausted ? 0 : idx === 0 ? 150_000 : 60_000,
      }))
    );
  };

  const approveJobPayout = (jobId: string, approverRole: UserRole) => {
    if (approverRole === "volunteer") {
      return {
        ok: false,
        message: "403 FORBIDDEN: Drivers/volunteers cannot approve their own payouts.",
      };
    }
    const job = jobs.find((j) => j.id === jobId);
    if (!job || job.estimatedCostPaise <= 0) {
      return { ok: false, message: "No payable cost associated with this job." };
    }
    if (job.status !== "DELIVERED") {
      return { ok: false, message: "Cannot settle payout before verified delivery QR." };
    }
    const alreadySettled = ledgerEntries.some(
      (e) => e.jobId === jobId && e.state === "SETTLED"
    );
    if (alreadySettled) {
      return { ok: false, message: "409 DUPLICATE SETTLEMENT BLOCKED: Already settled once." };
    }

    setFunds((prev) =>
      prev.map((f, idx) =>
        idx === 0
          ? {
              ...f,
              reservedPaise: Math.max(0, f.reservedPaise - job.estimatedCostPaise),
              settledPaise: f.settledPaise + job.estimatedCostPaise,
            }
          : f
      )
    );
    setLedgerEntries((prev) => [
      {
        id: `led-settle-${Date.now()}`,
        fundId: funds[0]?.id ?? "fund-csr-1",
        jobId,
        state: "SETTLED",
        amountPaise: job.estimatedCostPaise,
        idempotencyKey: `settle-${jobId}`,
        note: `Simulated payout settled for ${job.driverName}`,
        actor: currentUserEmail,
        timestampIso: new Date().toISOString(),
      },
      ...prev,
    ]);
    return { ok: true, message: `Settled ₹${(job.estimatedCostPaise / 100).toFixed(2)} (simulated) once.` };
  };

  const scheduleWeddingEvent: AnnaSetuContextValue["scheduleWeddingEvent"] = (plan) => {
    const newEvt: WeddingEventPlan = {
      ...plan,
      id: `evt-${Date.now()}`,
      status: "T24_ALERTED",
      preCommittedReceiverIds: ["dem-a", "dem-b"],
      prePositionedVolunteerIds: ["drv-vol-1"],
    };
    setEvents((prev) => [newEvt, ...prev]);
    return newEvt;
  };

  const triggerWeddingFoodReady = (eventId: string, actualPortions: number) => {
    const evt = events.find((e) => e.id === eventId);
    if (!evt) return null;
    const now = Date.now();
    const created = createDonationBatch({
      donorOrgId: evt.hostOrgId,
      foodName: `${evt.eventTitle} — Cooked Surplus`,
      category: "COOKED_STAPLES",
      dietary: "VEG",
      totalPortions: actualPortions,
      unit: "portions",
      prepAtIso: new Date(now - 15 * 60_000).toISOString(),
      declaredUseByIso: new Date(now + 225 * 60_000).toISOString(),
      pickupWindowEndIso: new Date(now + 60 * 60_000).toISOString(),
      storageClass: "HOT_HELD",
      handlingHistory: "Event Mode pre-positioned insulated cambros.",
      alreadyServedToCustomers: false,
      allergensDeclared: true,
      allergensList: ["gluten"],
      temperatureCelsius: 70,
      photoHash: `event-ready-${eventId}-${now}`,
      donorDeclarationAccepted: true,
      isSynthetic: evt.isSynthetic,
    });
    setEvents((prev) =>
      prev.map((e) =>
        e.id === eventId
          ? { ...e, status: "FOOD_READY_TRIGGERED", triggeredBatchId: created.id }
          : e
      )
    );
    return created;
  };

  const toggleVolunteerShift = (driverId: string) => {
    setTransports((prev) =>
      prev.map((t) => (t.id === driverId ? { ...t, shiftActive: !t.shiftActive } : t))
    );
  };

  return (
    <AnnaSetuContext.Provider
      value={{
        locale,
        toggleLocale: () => setLocale((l) => (l === "en" ? "hi" : "en")),
        lowDataMode,
        toggleLowDataMode: () => setLowDataMode((d) => !d),
        isAuthenticated,
        activeRole,
        activeOrgId,
        approvalStatus,
        emailVerified,
        demoEnabled,
        authLoading,
        currentUserName,
        applyAuthUser,
        refreshAuthSession,
        loginAsDemoRole,
        logout,
        currentUserEmail,
        backendHealth,
        backendConnected,
        healthLoading,
        refreshBackendHealth,
        organisations,
        demands,
        transports,
        funds,
        ledgerEntries,
        batches,
        allocations,
        jobs,
        passportEvents,
        auditEvents,
        events,
        safetyRules,
        matchingWeights,
        lastMatchPlan,
        resetDemoSeed,
        registerOrganisation,
        verifyOrganisation,
        createDonationBatch,
        reviewDonationBatch,
        recallDonationBatch,
        acknowledgeRecall,
        addTemperatureCheckpoint,
        createReceiverDemand,
        updateFridgeStock,
        planDonationMatch,
        acceptAllocation,
        declineAllocation,
        acceptJobOffer,
        cancelJobOfferAndReplan,
        verifyPickupOtp,
        verifyDeliveryQr,
        addSponsorContribution,
        setFundsExhaustedDemo,
        approveJobPayout,
        scheduleWeddingEvent,
        triggerWeddingFoodReady,
        updateSafetyRules: setSafetyRules,
        updateMatchingWeights: setMatchingWeights,
        toggleVolunteerShift,
      }}
    >
      {children}
    </AnnaSetuContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAnnaSetu(): AnnaSetuContextValue {
  const ctx = useContext(AnnaSetuContext);
  if (!ctx) {
    throw new Error("useAnnaSetu must be used inside AnnaSetuProvider");
  }
  return ctx;
}
