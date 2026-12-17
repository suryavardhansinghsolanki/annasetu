export type UserRole =
  | "donor"
  | "receiver"
  | "volunteer"
  | "safety_reviewer"
  | "admin";

export type ApprovalStatus = "PENDING" | "APPROVED" | "SUSPENDED" | "REJECTED";

export type VerificationStatus = "PENDING" | "VERIFIED" | "SUSPENDED";

export type FoodCategory =
  | "COOKED_STAPLES"
  | "HIGH_RISK_COOKED"
  | "BAKERY_DRY"
  | "PACKAGED_SEALED";

export type DietaryType = "VEG" | "NON_VEG";
export type StorageClass = "HOT_HELD" | "CHILLED" | "AMBIENT" | "FROZEN";

export type DonationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "REVIEW_REQUIRED"
  | "REJECTED"
  | "ELIGIBLE"
  | "PLANNED"
  | "PARTIALLY_DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED"
  | "HOLD"
  | "RECALLED";

export type AllocationStatus =
  | "RESERVED"
  | "ACCEPTED"
  | "ASSIGNED"
  | "PICKED_UP"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED"
  | "EXPIRED"
  | "HELD";

export type FundingStatus =
  | "AVAILABLE"
  | "RESERVED"
  | "APPROVED"
  | "SETTLED"
  | "RELEASED"
  | "DISPUTED";

export type ScreeningDecision =
  | "ELIGIBLE_FOR_FURTHER_CHECKS"
  | "MANUAL_REVIEW"
  | "REJECTED";

export type SpoilageState = "GREEN" | "AMBER" | "RED" | "EXPIRED";

export interface GeoPoint {
  lat: number;
  lng: number;
  label: string;
}

export interface Organisation {
  id: string;
  name: string;
  role: UserRole;
  verificationStatus: VerificationStatus;
  address: string;
  licenseRef?: string;
  contactName: string;
  contactEmail: string;
  location: GeoPoint;
  dietarySupported?: DietaryType[];
  storageCapabilities: StorageClass[];
  reliabilityScore: number; // 0..1
  violationsCount: number;
  normalMaxPortions: number;
  isOpen: boolean;
  isSynthetic: boolean;
}

export interface SafetyRuleConfig {
  version: string;
  categoryWindowsMinutes: Record<FoodCategory, number>;
  minLogisticsBufferMinutes: number;
  quantityAnomalyMultiplier: number;
  maxDonorViolationsBeforeReview: number;
  requireTemperatureForHighRisk: boolean;
  requirePhotoEvidence: boolean;
}

export interface MatchingWeights {
  deadlineSlack: number;
  demandFit: number;
  distance: number;
  volunteerAvailability: number;
  receiverReliability: number;
  fairness: number;
}

export interface ScreeningResult {
  decision: ScreeningDecision;
  ruleVersion: string;
  reasonCodes: string[];
  reasonSummary: string;
  blockedActionHint: string;
  whoMustAct: string;
}

export interface SpoilageSnapshot {
  effectiveExpiryIso: string;
  totalWindowMinutes: number;
  remainingMinutes: number;
  percentLeft: number;
  state: SpoilageState;
}

export interface TemperatureCheckpoint {
  id: string;
  actor: string;
  stage: "PICKUP" | "TRANSIT" | "DELIVERY";
  tempCelsius: number;
  note: string;
  recordedAtIso: string;
}

export interface PassportEvent {
  id: string;
  batchId: string;
  eventType: string;
  actor: string;
  summary: string;
  timestampIso: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface DonationBatch {
  id: string;
  code: string;
  donorOrgId: string;
  donorName: string;
  foodName: string;
  category: FoodCategory;
  dietary: DietaryType;
  totalPortions: number;
  remainingPortions: number;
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
  location: GeoPoint;
  status: DonationStatus;
  screening: ScreeningResult;
  reviewerNote?: string;
  reviewedBy?: string;
  checkpoints: TemperatureCheckpoint[];
  isSynthetic: boolean;
  createdAtIso: string;
}

export interface ReceiverDemand {
  id: string;
  receiverOrgId: string;
  receiverName: string;
  isCommunityFridge: boolean;
  acceptedDietary: DietaryType[];
  excludedAllergens: string[];
  storageCapabilities: StorageClass[];
  requiredPortions: number;
  remainingPortions: number;
  openUntilIso: string;
  urgency: number; // 0..1
  reliability: number; // 0..1
  fairnessBoost: number; // 0..1
  location: GeoPoint;
  isVerified: boolean;
  isOpen: boolean;
  fridgeStockNote?: string;
  isSynthetic: boolean;
}

export interface TransportPartner {
  id: string;
  name: string;
  mode: "DONOR_SELF" | "NGO_VEHICLE" | "VOLUNTEER" | "PAID_FALLBACK";
  vehicleType: string;
  maxPortions: number;
  supportsInsulatedHot: boolean;
  supportsChilled: boolean;
  available: boolean;
  shiftActive: boolean;
  trainingCompleted: boolean;
  estimatedRatePaise: number;
  location: GeoPoint;
  completedDeliveries: number;
  serviceMinutes: number;
  isSynthetic: boolean;
}

export interface AllocationRecord {
  id: string;
  batchId: string;
  demandId: string;
  receiverOrgId: string;
  receiverName: string;
  allocatedPortions: number;
  deliveredPortions: number;
  residualPortions: number;
  residualReason?: string;
  status: AllocationStatus;
  score: number;
  fundingReservationId?: string;
  acknowledgedAtIso?: string;
  recallAcknowledged?: boolean;
  isSynthetic: boolean;
}

export interface TransportJob {
  id: string;
  allocationId: string;
  batchId: string;
  driverId: string;
  driverName: string;
  mode: TransportPartner["mode"];
  pickupLocation: GeoPoint;
  dropLocation: GeoPoint;
  distanceKm: number;
  etaMinutes: number;
  estimatedCostPaise: number;
  status: "OFFERED" | "ACCEPTED" | "PICKED_UP" | "DELIVERED" | "CANCELLED" | "HELD";
  pickupOtpDisplay?: string; // Shown strictly to donor/test demo view; hashed in token table
  pickupOtpHash: string;
  pickupOtpUsed: boolean;
  deliveryQrToken: string;
  deliveryQrHash: string;
  deliveryQrUsed: boolean;
  expiresAtIso: string;
  cancellationReason?: string;
  isSynthetic: boolean;
}

export interface SponsorFund {
  id: string;
  sponsorName: string;
  channel: "CSR_PLEDGE" | "PUBLIC_CROWDFUND" | "ROUTE_BUNDLE";
  restriction: string;
  availablePaise: number;
  reservedPaise: number;
  approvedPaise: number;
  settledPaise: number;
  isSynthetic: boolean;
}

export interface LedgerEntry {
  id: string;
  fundId: string;
  jobId?: string;
  state: FundingStatus;
  amountPaise: number;
  idempotencyKey: string;
  note: string;
  actor: string;
  timestampIso: string;
}

export interface WeddingEventPlan {
  id: string;
  hostOrgId: string;
  hostName: string;
  eventTitle: string;
  venue: GeoPoint;
  eventDateIso: string;
  foodReadyTimeIso: string;
  guestCount: number;
  estimatedSurplusMin: number;
  estimatedSurplusMax: number;
  preCommittedReceiverIds: string[];
  prePositionedVolunteerIds: string[];
  status: "SCHEDULED" | "T24_ALERTED" | "T2_READY" | "FOOD_READY_TRIGGERED" | "CLOSED";
  triggeredBatchId?: string;
  isSynthetic: boolean;
}

export interface WhatsAppParsedDraft {
  foodName: string | null;
  category: FoodCategory | null;
  dietary: DietaryType | null;
  portions: number | null;
  pickupWithinMinutes: number | null;
  prepTimeIso: string | null;
  storageClass: StorageClass | null;
  packedStatus: "PACKED" | "OPEN" | null;
  locationLabel: string | null;
  missingFields: string[];
  confidenceNote: string;
  followUpQuestion: string | null;
}

export interface WhatsAppChatMessage {
  id: string;
  sender: "DONOR" | "ASSISTANT";
  text: string;
  timestampIso: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  role: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  previousState?: string;
  newState?: string;
  detail: string;
  timestampIso: string;
}

export interface CandidateFilterEvaluation {
  demandId: string;
  receiverName: string;
  passed: boolean;
  exclusionReasons: string[];
  score: number;
  allocatedPortions: number;
  etaMinutes: number;
}

export interface MatchingPlanResult {
  feasible: boolean;
  errorCode?: "NO_FEASIBLE_FUNDED_ROUTE" | "NO_ELIGIBLE_RECEIVER" | "BATCH_NOT_ELIGIBLE";
  allocations: AllocationRecord[];
  jobs: TransportJob[];
  evaluations: CandidateFilterEvaluation[];
  totalAllocated: number;
  unallocatedPortions: number;
  totalReservedPaise: number;
}
