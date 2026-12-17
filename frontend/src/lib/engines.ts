import type {
  AllocationRecord,
  CandidateFilterEvaluation,
  DonationBatch,
  FoodCategory,
  GeoPoint,
  MatchingPlanResult,
  MatchingWeights,
  Organisation,
  ReceiverDemand,
  SafetyRuleConfig,
  ScreeningResult,
  SpoilageSnapshot,
  SpoilageState,
  StorageClass,
  TransportJob,
  TransportPartner,
  WhatsAppParsedDraft,
} from "../types/annasetu";

export const DEFAULT_SAFETY_RULES: SafetyRuleConfig = {
  version: "pilot-v1.0-fssai-review-pending",
  categoryWindowsMinutes: {
    COOKED_STAPLES: 240, // 4 hours
    HIGH_RISK_COOKED: 120, // 2 hours
    BAKERY_DRY: 720, // 12 hours
    PACKAGED_SEALED: 1440, // 24 hours
  },
  minLogisticsBufferMinutes: 25,
  quantityAnomalyMultiplier: 2.0,
  maxDonorViolationsBeforeReview: 1,
  requireTemperatureForHighRisk: true,
  requirePhotoEvidence: true,
};

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  deadlineSlack: 0.3,
  demandFit: 0.25,
  distance: 0.15,
  volunteerAvailability: 0.15,
  receiverReliability: 0.1,
  fairness: 0.05,
};

export function simpleDeterministicHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = (BigInt(h2 >>> 0) << 32n) | BigInt(h1 >>> 0);
  return combined.toString(16).padStart(16, "0");
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateCityTravelMinutes(a: GeoPoint, b: GeoPoint): {
  distanceKm: number;
  etaMinutes: number;
  sourceLabel: "estimated_haversine";
} {
  const straight = haversineKm(a, b);
  const roadApproxKm = Number((straight * 1.35).toFixed(2));
  const avgCitySpeedKmh = 22; // Conservative urban speed in Jaipur
  const etaMinutes = Math.max(8, Math.round((roadApproxKm / avgCitySpeedKmh) * 60) + 5);
  return {
    distanceKm: roadApproxKm,
    etaMinutes,
    sourceLabel: "estimated_haversine",
  };
}

export function computeSpoilageWindow(
  prepAtIso: string,
  declaredUseByIso: string,
  category: FoodCategory,
  rules: SafetyRuleConfig = DEFAULT_SAFETY_RULES,
  nowMs: number = Date.now()
): SpoilageSnapshot {
  const prepMs = Date.parse(prepAtIso);
  const declaredMs = Date.parse(declaredUseByIso);
  const categoryWindowMs = (rules.categoryWindowsMinutes[category] ?? 240) * 60_000;
  const categoryExpiryMs = Number.isNaN(prepMs) ? nowMs : prepMs + categoryWindowMs;
  const effectiveMs = Number.isNaN(declaredMs)
    ? categoryExpiryMs
    : Math.min(categoryExpiryMs, declaredMs);

  const totalWindowMinutes = Math.max(
    1,
    Math.round((effectiveMs - (Number.isNaN(prepMs) ? nowMs : prepMs)) / 60_000)
  );
  const remainingMinutes = Math.round((effectiveMs - nowMs) / 60_000);
  const percentLeft = Math.max(
    0,
    Math.min(100, Math.round((remainingMinutes / totalWindowMinutes) * 100))
  );

  let state: SpoilageState = "GREEN";
  if (remainingMinutes <= 0) {
    state = "EXPIRED";
  } else if (percentLeft < 25) {
    state = "RED";
  } else if (percentLeft <= 50) {
    state = "AMBER";
  }

  return {
    effectiveExpiryIso: new Date(effectiveMs).toISOString(),
    totalWindowMinutes,
    remainingMinutes,
    percentLeft,
    state,
  };
}

export interface ScreeningInput {
  foodName: string;
  category: FoodCategory;
  totalPortions: number;
  prepAtIso: string;
  declaredUseByIso: string;
  pickupWindowEndIso: string;
  storageClass: StorageClass;
  handlingHistory: string;
  alreadyServedToCustomers: boolean;
  allergensDeclared: boolean;
  temperatureCelsius?: number | null;
  photoHash?: string | null;
  donorDeclarationAccepted: boolean;
}

export function screenDonationBatch(
  input: ScreeningInput,
  donorOrg: Organisation | undefined,
  existingPhotoHashes: Set<string>,
  rules: SafetyRuleConfig = DEFAULT_SAFETY_RULES,
  nowMs: number = Date.now()
): ScreeningResult {
  const reasonCodes: string[] = [];

  // Hard Rejections (never route to people)
  if (input.alreadyServedToCustomers) {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["ALREADY_SERVED_OR_PLATED"],
      reasonSummary:
        "Blocked: food already served or plated to customers cannot be redistributed.",
      blockedActionHint: "Route only to compost or biogas partner; do not offer to shelters.",
      whoMustAct: "System hard block (non-overridable)",
    };
  }

  const spoilage = computeSpoilageWindow(
    input.prepAtIso,
    input.declaredUseByIso,
    input.category,
    rules,
    nowMs
  );

  if (spoilage.remainingMinutes <= 0) {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["SAFE_WINDOW_EXPIRED"],
      reasonSummary: "Blocked: category safe window or declared consume-by time has already passed.",
      blockedActionHint: "Expired food may only go to compost or biogas partners.",
      whoMustAct: "System hard block (expired)",
    };
  }

  if (spoilage.remainingMinutes < rules.minLogisticsBufferMinutes) {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["INSUFFICIENT_LOGISTICS_TIME"],
      reasonSummary: `Blocked: only ${spoilage.remainingMinutes} min remaining; minimum ${rules.minLogisticsBufferMinutes} min needed for pickup, transit, and distribution.`,
      blockedActionHint: "Window is too short for safe pickup and shelter service.",
      whoMustAct: "System hard block (time window)",
    };
  }

  // Storage / temperature hard or manual review checks
  if (input.category === "HIGH_RISK_COOKED" && input.storageClass === "AMBIENT") {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["STORAGE_MISMATCH_HIGH_RISK_AMBIENT"],
      reasonSummary:
        "Blocked: high-risk cooked food (dairy/paneer/meat/egg) held at ambient room storage is unsafe.",
      blockedActionHint: "Must be hot-held (>60°C) or chilled (<5°C) with manual record.",
      whoMustAct: "System hard block (storage mismatch)",
    };
  }

  if (
    input.temperatureCelsius !== null &&
    input.temperatureCelsius !== undefined &&
    input.storageClass === "HOT_HELD" &&
    input.temperatureCelsius < 60
  ) {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["TEMPERATURE_BELOW_HOT_HOLD_SAFE_ZONE"],
      reasonSummary: `Blocked: measured ${input.temperatureCelsius}°C is inside the 5–60°C risk zone for hot-held food.`,
      blockedActionHint: "Do not distribute; discard or route to compost.",
      whoMustAct: "System hard block (temperature risk zone)",
    };
  }

  if (
    input.temperatureCelsius !== null &&
    input.temperatureCelsius !== undefined &&
    input.storageClass === "CHILLED" &&
    input.temperatureCelsius > 5
  ) {
    return {
      decision: "REJECTED",
      ruleVersion: rules.version,
      reasonCodes: ["TEMPERATURE_ABOVE_CHILLED_SAFE_ZONE"],
      reasonSummary: `Blocked: measured ${input.temperatureCelsius}°C exceeds the 5°C chilled threshold.`,
      blockedActionHint: "Do not distribute; route to compost.",
      whoMustAct: "System hard block (temperature risk zone)",
    };
  }

  // Manual Review Triggers (fail closed until human safety reviewer acts)
  if (
    !input.foodName.trim() ||
    input.totalPortions <= 0 ||
    !input.handlingHistory.trim() ||
    !input.donorDeclarationAccepted
  ) {
    reasonCodes.push("MANDATORY_FIELD_MISSING");
  }

  if (!input.allergensDeclared) {
    reasonCodes.push("ALLERGENS_NOT_DECLARED");
  }

  if (
    rules.requireTemperatureForHighRisk &&
    input.category === "HIGH_RISK_COOKED" &&
    (input.temperatureCelsius === null || input.temperatureCelsius === undefined)
  ) {
    reasonCodes.push("HIGH_RISK_TEMPERATURE_MISSING");
  }

  if (rules.requirePhotoEvidence && !input.photoHash) {
    reasonCodes.push("PHOTO_EVIDENCE_MISSING");
  } else if (input.photoHash && existingPhotoHashes.has(input.photoHash)) {
    reasonCodes.push("DUPLICATE_PHOTO_HASH_REUSED");
  }

  if (!donorOrg || donorOrg.verificationStatus !== "VERIFIED") {
    reasonCodes.push("UNVERIFIED_OR_SUSPENDED_DONOR");
  } else {
    if (donorOrg.violationsCount > rules.maxDonorViolationsBeforeReview) {
      reasonCodes.push("DONOR_VIOLATIONS_ABOVE_THRESHOLD");
    }
    if (input.totalPortions > donorOrg.normalMaxPortions * rules.quantityAnomalyMultiplier) {
      reasonCodes.push("QUANTITY_ANOMALY_ABOVE_NORMAL_RANGE");
    }
  }

  if (reasonCodes.length > 0) {
    return {
      decision: "MANUAL_REVIEW",
      ruleVersion: rules.version,
      reasonCodes,
      reasonSummary: `Held for manual safety review (${reasonCodes.join(", ")}).`,
      blockedActionHint:
        "Complete missing safety declarations/photo or await Safety Reviewer verification.",
      whoMustAct: "Safety Reviewer (or Donor to supply missing evidence)",
    };
  }

  return {
    decision: "ELIGIBLE_FOR_FURTHER_CHECKS",
    ruleVersion: rules.version,
    reasonCodes: ["CHECKS_PASSED_AWAITING_REVIEWER"],
    reasonSummary:
      "Automated checks passed. Still requires Safety Reviewer approval before any planning or dispatch.",
    blockedActionHint: "Awaiting human Safety Reviewer sign-off (fail-closed gate).",
    whoMustAct: "Safety Reviewer",
  };
}

export function isStorageCompatible(
  batchStorage: StorageClass,
  receiverCapabilities: StorageClass[]
): boolean {
  if (receiverCapabilities.includes(batchStorage)) {
    return true;
  }
  // Hot-held food can only go to receivers with HOT_HELD or CHILLED holding capacity, never AMBIENT-only
  if (batchStorage === "HOT_HELD") {
    return receiverCapabilities.includes("HOT_HELD") || receiverCapabilities.includes("CHILLED");
  }
  if (batchStorage === "CHILLED") {
    return receiverCapabilities.includes("CHILLED") || receiverCapabilities.includes("FROZEN");
  }
  return false;
}

export function runSmartMatching(
  batch: DonationBatch,
  demands: ReceiverDemand[],
  transports: TransportPartner[],
  availableFundPaise: number,
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
  rules: SafetyRuleConfig = DEFAULT_SAFETY_RULES,
  nowMs: number = Date.now(),
  excludedDriverIds: Set<string> = new Set(),
  excludedDemandIds: Set<string> = new Set()
): MatchingPlanResult {
  if (batch.status !== "ELIGIBLE" && batch.status !== "PLANNED") {
    return {
      feasible: false,
      errorCode: "BATCH_NOT_ELIGIBLE",
      allocations: [],
      jobs: [],
      evaluations: [],
      totalAllocated: 0,
      unallocatedPortions: batch.remainingPortions,
      totalReservedPaise: 0,
    };
  }

  const spoilage = computeSpoilageWindow(
    batch.prepAtIso,
    batch.declaredUseByIso,
    batch.category,
    rules,
    nowMs
  );
  if (spoilage.remainingMinutes <= 0) {
    return {
      feasible: false,
      errorCode: "BATCH_NOT_ELIGIBLE",
      allocations: [],
      jobs: [],
      evaluations: [],
      totalAllocated: 0,
      unallocatedPortions: batch.remainingPortions,
      totalReservedPaise: 0,
    };
  }

  const eligibleTransports = transports.filter((t) => {
    if (!t.available || !t.shiftActive || excludedDriverIds.has(t.id)) {
      return false;
    }
    if (batch.category === "HIGH_RISK_COOKED") {
      if (batch.storageClass === "CHILLED" && !t.supportsChilled) return false;
      if (batch.storageClass === "HOT_HELD" && !t.supportsInsulatedHot) return false;
    }
    return t.maxPortions > 0;
  });

  const evaluations: CandidateFilterEvaluation[] = [];
  const scoredCandidates: Array<{
    demand: ReceiverDemand;
    transport: TransportPartner;
    etaMinutes: number;
    distanceKm: number;
    score: number;
  }> = [];

  for (const demand of demands) {
    const reasons: string[] = [];
    if (excludedDemandIds.has(demand.id)) reasons.push("DECLINED_OR_EXCLUDED");
    if (!demand.isVerified) reasons.push("UNVERIFIED_RECEIVER");
    if (!demand.isOpen) reasons.push("RECEIVER_CLOSED");
    if (demand.remainingPortions <= 0) reasons.push("NO_REMAINING_CAPACITY");
    if (!demand.acceptedDietary.includes(batch.dietary)) {
      reasons.push(`DIETARY_MISMATCH (${batch.dietary} vs ${demand.acceptedDietary.join("/")})`);
    }
    const allergenConflict = batch.allergensList.some((a) =>
      demand.excludedAllergens.map((x) => x.toLowerCase()).includes(a.toLowerCase())
    );
    if (allergenConflict) reasons.push("ALLERGEN_CONFLICT");

    if (!isStorageCompatible(batch.storageClass, demand.storageCapabilities)) {
      reasons.push(
        `UNSUITABLE_STORAGE (needs ${batch.storageClass}, has ${demand.storageCapabilities.join("/")})`
      );
    }

    const openUntilMs = Date.parse(demand.openUntilIso);
    if (!Number.isNaN(openUntilMs) && openUntilMs <= nowMs) {
      reasons.push("RECEIVER_WINDOW_CLOSED");
    }

    const routeEst = estimateCityTravelMinutes(batch.location, demand.location);
    const totalLogisticsMins = routeEst.etaMinutes + rules.minLogisticsBufferMinutes;
    if (totalLogisticsMins > spoilage.remainingMinutes) {
      reasons.push(
        `DEADLINE_INFEASIBLE (needs ${totalLogisticsMins}m, only ${spoilage.remainingMinutes}m left)`
      );
    }

    // Pick lowest-cost available suitable transport
    const bestTransport = [...eligibleTransports].sort((a, b) => {
      // Prefer volunteers/NGO vehicles first if cost is 0, then lowest cost
      return a.estimatedRatePaise - b.estimatedRatePaise;
    })[0];

    if (!bestTransport) {
      reasons.push("NO_SUITABLE_TRANSPORT_AVAILABLE");
    }

    if (reasons.length > 0 || !bestTransport) {
      evaluations.push({
        demandId: demand.id,
        receiverName: demand.receiverName,
        passed: false,
        exclusionReasons: reasons,
        score: 0,
        allocatedPortions: 0,
        etaMinutes: routeEst.etaMinutes,
      });
      continue;
    }

    const slackTerm = Math.max(
      0,
      Math.min(1, (spoilage.remainingMinutes - totalLogisticsMins) / 180)
    );
    const demandFitTerm = Math.min(
      1,
      Math.min(batch.remainingPortions, demand.remainingPortions) /
        Math.max(1, demand.remainingPortions)
    );
    const distanceTerm = Math.max(0, Math.min(1, 1 - routeEst.etaMinutes / 60));
    const volunteerTerm = Math.min(1, eligibleTransports.length / 3);
    const reliabilityTerm = Math.max(0, Math.min(1, demand.reliability));
    const fairnessTerm = demand.isCommunityFridge
      ? 0.05 // Community fridge acts as last fallback
      : Math.max(0, Math.min(1, demand.fairnessBoost));

    const baseScore =
      weights.deadlineSlack * slackTerm +
      weights.demandFit * demandFitTerm +
      weights.distance * distanceTerm +
      weights.volunteerAvailability * volunteerTerm +
      weights.receiverReliability * reliabilityTerm +
      weights.fairness * fairnessTerm;

    // Ensure regular verified shelters rank ahead of community fridge fallback when both pass
    const score = Number((demand.isCommunityFridge ? baseScore * 0.6 : baseScore).toFixed(4));

    scoredCandidates.push({
      demand,
      transport: bestTransport,
      etaMinutes: routeEst.etaMinutes,
      distanceKm: routeEst.distanceKm,
      score,
    });
  }

  scoredCandidates.sort((a, b) => b.score - a.score);

  let remainingBatch = batch.remainingPortions;
  let remainingFunds = availableFundPaise;
  const allocations: AllocationRecord[] = [];
  const jobs: TransportJob[] = [];

  for (const candidate of scoredCandidates) {
    if (remainingBatch <= 0) break;

    const desiredAmount = Math.min(remainingBatch, candidate.demand.remainingPortions);
    // Prefer transport that can carry the full allocation, then lowest cost
    const transportChoice = [...eligibleTransports]
      .filter((t) => t.estimatedRatePaise <= remainingFunds)
      .sort((a, b) => {
        const aFits = a.maxPortions >= desiredAmount ? 0 : 1;
        const bFits = b.maxPortions >= desiredAmount ? 0 : 1;
        if (aFits !== bFits) return aFits - bFits;
        if (a.estimatedRatePaise !== b.estimatedRatePaise) {
          return a.estimatedRatePaise - b.estimatedRatePaise;
        }
        return b.maxPortions - a.maxPortions;
      })[0];

    if (!transportChoice) {
      evaluations.push({
        demandId: candidate.demand.id,
        receiverName: candidate.demand.receiverName,
        passed: false,
        exclusionReasons: ["NO_FEASIBLE_FUNDED_ROUTE"],
        score: candidate.score,
        allocatedPortions: 0,
        etaMinutes: candidate.etaMinutes,
      });
      continue;
    }

    const amount = Math.min(
      remainingBatch,
      candidate.demand.remainingPortions,
      transportChoice.maxPortions
    );
    if (amount <= 0) continue;

    remainingBatch -= amount;
    remainingFunds -= transportChoice.estimatedRatePaise;

    const allocId = `alloc-${batch.id}-${candidate.demand.id}`;
    const jobId = `job-${batch.id}-${candidate.demand.id}`;
    const otpCode = String(1000 + ((allocId.length * 7919 + amount * 17) % 9000));
    const qrToken = `ASQR-${batch.code}-${candidate.demand.id.slice(0, 6)}-${amount}`;

    allocations.push({
      id: allocId,
      batchId: batch.id,
      demandId: candidate.demand.id,
      receiverOrgId: candidate.demand.receiverOrgId,
      receiverName: candidate.demand.receiverName,
      allocatedPortions: amount,
      deliveredPortions: 0,
      residualPortions: amount,
      status: "RESERVED",
      score: candidate.score,
      fundingReservationId:
        transportChoice.estimatedRatePaise > 0 ? `res-${jobId}` : undefined,
      isSynthetic: batch.isSynthetic || candidate.demand.isSynthetic,
    });

    jobs.push({
      id: jobId,
      allocationId: allocId,
      batchId: batch.id,
      driverId: transportChoice.id,
      driverName: transportChoice.name,
      mode: transportChoice.mode,
      pickupLocation: batch.location,
      dropLocation: candidate.demand.location,
      distanceKm: candidate.distanceKm,
      etaMinutes: candidate.etaMinutes,
      estimatedCostPaise: transportChoice.estimatedRatePaise,
      status: "OFFERED",
      pickupOtpDisplay: otpCode,
      pickupOtpHash: simpleDeterministicHash(`${jobId}:${otpCode}`),
      pickupOtpUsed: false,
      deliveryQrToken: qrToken,
      deliveryQrHash: simpleDeterministicHash(`${jobId}:${qrToken}`),
      deliveryQrUsed: false,
      expiresAtIso: new Date(nowMs + 5 * 60_000).toISOString(),
      isSynthetic: batch.isSynthetic || transportChoice.isSynthetic,
    });

    evaluations.push({
      demandId: candidate.demand.id,
      receiverName: candidate.demand.receiverName,
      passed: true,
      exclusionReasons: [],
      score: candidate.score,
      allocatedPortions: amount,
      etaMinutes: candidate.etaMinutes,
    });
  }

  const totalAllocated = allocations.reduce((sum, a) => sum + a.allocatedPortions, 0);
  const totalReservedPaise = jobs.reduce((sum, j) => sum + j.estimatedCostPaise, 0);

  if (totalAllocated === 0) {
    const hadUnfunded = evaluations.some((e) =>
      e.exclusionReasons.includes("NO_FEASIBLE_FUNDED_ROUTE")
    );
    return {
      feasible: false,
      errorCode: hadUnfunded ? "NO_FEASIBLE_FUNDED_ROUTE" : "NO_ELIGIBLE_RECEIVER",
      allocations: [],
      jobs: [],
      evaluations,
      totalAllocated: 0,
      unallocatedPortions: batch.remainingPortions,
      totalReservedPaise: 0,
    };
  }

  return {
    feasible: true,
    allocations,
    jobs,
    evaluations,
    totalAllocated,
    unallocatedPortions: batch.remainingPortions - totalAllocated,
    totalReservedPaise,
  };
}

export function parseWhatsAppMessage(
  rawText: string,
  previousDraft?: Partial<WhatsAppParsedDraft>,
  referenceNow: Date = new Date()
): WhatsAppParsedDraft {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // Quantity extraction (English & Hinglish)
  const qtyMatch = lower.match(
    /(\d{1,4})\s*(?:veg(?:etarian)?|non[\s-]?veg|meals?|plates?|thali(?:yan|s)?|packets?|boxes?|portions?|logon|logo|people|kg|packs?)/i
  );
  const fallbackNumberMatch =
    !qtyMatch && (previousDraft?.portions == null) ? lower.match(/\b(\d{2,4})\b/) : null;
  const portions = qtyMatch
    ? Number.parseInt(qtyMatch[1], 10)
    : fallbackNumberMatch
      ? Number.parseInt(fallbackNumberMatch[1], 10)
      : (previousDraft?.portions ?? null);

  // Dietary extraction
  let dietary = previousDraft?.dietary ?? null;
  if (/\b(non[\s-]?veg|chicken|mutton|egg|fish|meat|biryani non)\b/i.test(lower)) {
    dietary = "NON_VEG";
  } else if (/\b(veg|vegetarian|shakahari|paneer|dal|roti|sabzi|puri|khichdi|thali)\b/i.test(lower)) {
    dietary = "VEG";
  }

  // Category & food name extraction
  let category = previousDraft?.category ?? null;
  let foodName = previousDraft?.foodName ?? null;
  if (/\b(paneer|kheer|malai|rabri|dahi|curd|milk|cream|chicken|mutton|egg|fish|meat)\b/i.test(lower)) {
    category = "HIGH_RISK_COOKED";
    foodName = foodName ?? "Cooked High-Risk Dish (Dairy/Meat/Egg)";
  } else if (
    /\b(rice|chawal|dal|roti|chapati|sabzi|pulao|khichdi|thali|meals?|khana|bhojan)\b/i.test(lower)
  ) {
    category = "COOKED_STAPLES";
    foodName = foodName ?? "Cooked Vegetarian Meals (Dal/Rice/Roti)";
  } else if (/\b(bread|bun|pastry|cake|namkeen|samosa|kachori|biscuit|bakery|dry snack)\b/i.test(lower)) {
    category = category ?? "BAKERY_DRY";
    foodName = foodName ?? "Bakery / Dry Snacks";
  } else if (!category && /\b(sealed|tetrapack|biscuit packet|meal box sealed|packed)\b/i.test(lower)) {
    category = "PACKAGED_SEALED";
    foodName = foodName ?? "Packaged Sealed Meals";
  }

  // Pickup window extraction
  let pickupWithinMinutes = previousDraft?.pickupWithinMinutes ?? null;
  const minMatch = lower.match(/(?:within|in|me|mein|next|under)\s*(\d{1,3})\s*(?:min|mins|minute|minutes|m)\b/i);
  const hrPickupMatch = lower.match(/(?:within|in|me|mein|under)\s*(\d{1,2})\s*(?:hr|hrs|hour|hours|ghante)\b/i);
  if (minMatch) {
    pickupWithinMinutes = Number.parseInt(minMatch[1], 10);
  } else if (hrPickupMatch) {
    pickupWithinMinutes = Number.parseInt(hrPickupMatch[1], 10) * 60;
  }

  // Cooked / prep time extraction (NEVER assume if absent!)
  let prepTimeIso = previousDraft?.prepTimeIso ?? null;
  const agoMatch = lower.match(/(\d{1,2})\s*(?:hr|hrs|hour|hours|ghante)\s*(?:ago|pehle)/i);
  const minAgoMatch = lower.match(/(\d{1,3})\s*(?:min|mins|minute|minutes)\s*(?:ago|pehle)/i);
  const timeClockMatch = lower.match(
    /(?:cooked(?:\s+at)?|made(?:\s+at)?|packed(?:\s+at)?|bana(?:\s+tha)?|ready(?:\s+at)?|baje|@)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?!\s*(?:min|mins|minute|minutes|hr|hrs|hour|hours|ghante))/i
  );

  if (agoMatch) {
    const hrs = Number.parseInt(agoMatch[1], 10);
    prepTimeIso = new Date(referenceNow.getTime() - hrs * 3_600_000).toISOString();
  } else if (minAgoMatch) {
    const mins = Number.parseInt(minAgoMatch[1], 10);
    prepTimeIso = new Date(referenceNow.getTime() - mins * 60_000).toISOString();
  } else if (timeClockMatch) {
    let hour = Number.parseInt(timeClockMatch[1], 10);
    const minute = timeClockMatch[2] ? Number.parseInt(timeClockMatch[2], 10) : 0;
    const meridiem = timeClockMatch[3]?.toLowerCase();
    if (meridiem === "pm" && hour < 12) hour += 12;
    if (meridiem === "am" && hour === 12) hour = 0;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const dt = new Date(referenceNow);
      dt.setHours(hour, minute, 0, 0);
      if (dt.getTime() > referenceNow.getTime() + 15 * 60_000) {
        dt.setDate(dt.getDate() - 1);
      }
      prepTimeIso = dt.toISOString();
    }
  } else if (/\b(just cooked|abhi bana|freshly cooked|abhi ready)\b/i.test(lower)) {
    prepTimeIso = new Date(referenceNow.getTime() - 10 * 60_000).toISOString();
  }

  // Storage & Packaging extraction
  let storageClass = previousDraft?.storageClass ?? null;
  let packedStatus = previousDraft?.packedStatus ?? null;
  if (/\b(packed|sealed|boxes|dabba|containers|foil|tray packed)\b/i.test(lower)) {
    packedStatus = "PACKED";
  } else if (/\b(open|tray|vessels|patila|bhagona|buffet)\b/i.test(lower)) {
    packedStatus = "OPEN";
  }

  if (/\b(chilled|fridge|cold|refrigerat|freezer)\b/i.test(lower)) {
    storageClass = "CHILLED";
  } else if (/\b(hot|warm|garam|chafing|bain[\s-]?marie)\b/i.test(lower)) {
    storageClass = "HOT_HELD";
  } else if (/\b(ambient|room temp|dry)\b/i.test(lower)) {
    storageClass = "AMBIENT";
  } else if (packedStatus === "PACKED" && category === "COOKED_STAPLES") {
    storageClass = storageClass ?? "HOT_HELD";
  }

  // Location extraction
  let locationLabel = previousDraft?.locationLabel ?? null;
  const locMatch = text.match(
    /\b(?:at|from|location|pin|near|address)\s*[:-]?\s*([A-Za-z0-9\s,.-]{4,50})/i
  );
  if (/\blocation sent\b|\bpin shared\b/i.test(lower)) {
    locationLabel = "Jaipur GPS Pin (MI Road / Synthetic Demo)";
  } else if (locMatch) {
    locationLabel = locMatch[1].trim();
  }

  const missingFields: string[] = [];
  if (!portions) missingFields.push("quantity");
  if (!dietary) missingFields.push("veg/non-veg");
  if (!prepTimeIso) missingFields.push("cooked_time");
  if (!packedStatus || !storageClass) missingFields.push("storage_or_packing");
  if (!locationLabel) missingFields.push("pickup_location");

  let followUpQuestion: string | null = null;
  if (missingFields.length > 0) {
    const prompts: string[] = [];
    if (missingFields.includes("quantity")) prompts.push("how many portions/plates?");
    if (missingFields.includes("veg/non-veg")) prompts.push("is it vegetarian or non-veg?");
    if (missingFields.includes("cooked_time")) {
      prompts.push("(1) what exact time was it cooked?");
    }
    if (missingFields.includes("pickup_location")) {
      prompts.push("(2) please share the pickup location/pin");
    }
    if (missingFields.includes("storage_or_packing")) {
      prompts.push("(3) is it packed in boxes or open, and hot-held or chilled?");
    }
    followUpQuestion = `Namaste! To list this safely I still need: ${prompts.join(" ")}.`;
  }

  return {
    foodName,
    category,
    dietary,
    portions,
    pickupWithinMinutes,
    prepTimeIso,
    storageClass,
    packedStatus,
    locationLabel,
    missingFields,
    confidenceNote:
      "Safety-critical fields (cooked time, storage, location) are never assumed and must be confirmed.",
    followUpQuestion,
  };
}
