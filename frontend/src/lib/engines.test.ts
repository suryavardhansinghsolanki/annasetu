import { describe, expect, it } from "vitest";
import {
  DEFAULT_MATCHING_WEIGHTS,
  DEFAULT_SAFETY_RULES,
  computeSpoilageWindow,
  parseWhatsAppMessage,
  runSmartMatching,
  screenDonationBatch,
  simpleDeterministicHash,
} from "./engines";
import type {
  DonationBatch,
  Organisation,
  ReceiverDemand,
  TransportPartner,
} from "../types/annasetu";

const NOW_MS = Date.parse("2026-12-18T12:00:00Z");

const VERIFIED_DONOR: Organisation = {
  id: "org-donor-1",
  name: "Royal Orchid Kitchen [SYNTHETIC DEMO]",
  role: "donor",
  verificationStatus: "VERIFIED",
  address: "MI Road, Jaipur",
  licenseRef: "FSSAI-SYN-1001",
  contactName: "Manager",
  contactEmail: "donor@example.com",
  location: { lat: 26.9124, lng: 75.7873, label: "MI Road, Jaipur" },
  storageCapabilities: ["HOT_HELD", "CHILLED"],
  reliabilityScore: 0.96,
  violationsCount: 0,
  normalMaxPortions: 600,
  isOpen: true,
  isSynthetic: true,
};

describe("Spoilage Timer & Food Safety Screening Engine", () => {
  it("transitions timer states GREEN -> AMBER -> RED -> EXPIRED accurately", () => {
    const prep = new Date(NOW_MS - 30 * 60_000).toISOString(); // 30m ago of 240m -> 88% left
    const useBy = new Date(NOW_MS + 300 * 60_000).toISOString();
    expect(computeSpoilageWindow(prep, useBy, "COOKED_STAPLES", DEFAULT_SAFETY_RULES, NOW_MS).state).toBe(
      "GREEN"
    );

    const prepAmber = new Date(NOW_MS - 140 * 60_000).toISOString(); // 100m left of 240m -> 42%
    expect(
      computeSpoilageWindow(prepAmber, useBy, "COOKED_STAPLES", DEFAULT_SAFETY_RULES, NOW_MS).state
    ).toBe("AMBER");

    const prepRed = new Date(NOW_MS - 200 * 60_000).toISOString(); // 40m left of 240m -> 17%
    expect(
      computeSpoilageWindow(prepRed, useBy, "COOKED_STAPLES", DEFAULT_SAFETY_RULES, NOW_MS).state
    ).toBe("RED");

    const prepExpired = new Date(NOW_MS - 250 * 60_000).toISOString();
    expect(
      computeSpoilageWindow(prepExpired, useBy, "COOKED_STAPLES", DEFAULT_SAFETY_RULES, NOW_MS).state
    ).toBe("EXPIRED");
  });

  it("rejects already served, expired, and high-risk ambient food", () => {
    const base = {
      foodName: "Dal Tadka",
      category: "COOKED_STAPLES" as const,
      totalPortions: 80,
      prepAtIso: new Date(NOW_MS - 20 * 60_000).toISOString(),
      declaredUseByIso: new Date(NOW_MS + 180 * 60_000).toISOString(),
      pickupWindowEndIso: new Date(NOW_MS + 60 * 60_000).toISOString(),
      storageClass: "HOT_HELD" as const,
      handlingHistory: "Kept covered in chafing dish",
      alreadyServedToCustomers: false,
      allergensDeclared: true,
      temperatureCelsius: 68,
      photoHash: "hash-unique-1",
      donorDeclarationAccepted: true,
    };

    const served = screenDonationBatch(
      { ...base, alreadyServedToCustomers: true },
      VERIFIED_DONOR,
      new Set(),
      DEFAULT_SAFETY_RULES,
      NOW_MS
    );
    expect(served.decision).toBe("REJECTED");
    expect(served.reasonCodes).toContain("ALREADY_SERVED_OR_PLATED");

    const expired = screenDonationBatch(
      { ...base, prepAtIso: new Date(NOW_MS - 260 * 60_000).toISOString() },
      VERIFIED_DONOR,
      new Set(),
      DEFAULT_SAFETY_RULES,
      NOW_MS
    );
    expect(expired.decision).toBe("REJECTED");

    const highRiskAmbient = screenDonationBatch(
      { ...base, category: "HIGH_RISK_COOKED", storageClass: "AMBIENT" },
      VERIFIED_DONOR,
      new Set(),
      DEFAULT_SAFETY_RULES,
      NOW_MS
    );
    expect(highRiskAmbient.decision).toBe("REJECTED");
  });

  it("routes missing photo, duplicate photo hash, missing allergens, and quantity anomaly to MANUAL_REVIEW", () => {
    const base = {
      foodName: "Veg Pulao",
      category: "COOKED_STAPLES" as const,
      totalPortions: 100,
      prepAtIso: new Date(NOW_MS - 20 * 60_000).toISOString(),
      declaredUseByIso: new Date(NOW_MS + 180 * 60_000).toISOString(),
      pickupWindowEndIso: new Date(NOW_MS + 60 * 60_000).toISOString(),
      storageClass: "HOT_HELD" as const,
      handlingHistory: "Sealed steel cambros",
      alreadyServedToCustomers: false,
      allergensDeclared: true,
      photoHash: "hash-1",
      donorDeclarationAccepted: true,
    };

    expect(
      screenDonationBatch({ ...base, photoHash: null }, VERIFIED_DONOR, new Set(), DEFAULT_SAFETY_RULES, NOW_MS)
        .decision
    ).toBe("MANUAL_REVIEW");

    expect(
      screenDonationBatch(base, VERIFIED_DONOR, new Set(["hash-1"]), DEFAULT_SAFETY_RULES, NOW_MS)
        .reasonCodes
    ).toContain("DUPLICATE_PHOTO_HASH_REUSED");

    expect(
      screenDonationBatch({ ...base, allergensDeclared: false }, VERIFIED_DONOR, new Set(), DEFAULT_SAFETY_RULES, NOW_MS)
        .reasonCodes
    ).toContain("ALLERGENS_NOT_DECLARED");

    expect(
      screenDonationBatch({ ...base, totalPortions: 1500 }, VERIFIED_DONOR, new Set(), DEFAULT_SAFETY_RULES, NOW_MS)
        .reasonCodes
    ).toContain("QUANTITY_ANOMALY_ABOVE_NORMAL_RANGE");
  });
});

describe("Smart Matching & 500-Portion Split", () => {
  const eligibleBatch: DonationBatch = {
    id: "batch-500",
    code: "AS-500",
    donorOrgId: VERIFIED_DONOR.id,
    donorName: VERIFIED_DONOR.name,
    foodName: "Dal, Rice & Roti",
    category: "COOKED_STAPLES",
    dietary: "VEG",
    totalPortions: 500,
    remainingPortions: 500,
    unit: "portions",
    prepAtIso: new Date(NOW_MS - 30 * 60_000).toISOString(),
    declaredUseByIso: new Date(NOW_MS + 210 * 60_000).toISOString(),
    pickupWindowEndIso: new Date(NOW_MS + 90 * 60_000).toISOString(),
    storageClass: "HOT_HELD",
    handlingHistory: "Covered cambros",
    alreadyServedToCustomers: false,
    allergensDeclared: true,
    allergensList: ["gluten"],
    photoHash: "img-500",
    donorDeclarationAccepted: true,
    location: VERIFIED_DONOR.location,
    status: "ELIGIBLE",
    screening: {
      decision: "ELIGIBLE_FOR_FURTHER_CHECKS",
      ruleVersion: DEFAULT_SAFETY_RULES.version,
      reasonCodes: ["CHECKS_PASSED_AWAITING_REVIEWER"],
      reasonSummary: "Approved",
      blockedActionHint: "",
      whoMustAct: "",
    },
    checkpoints: [],
    isSynthetic: true,
    createdAtIso: new Date(NOW_MS).toISOString(),
  };

  const demands: ReceiverDemand[] = [
    {
      id: "dem-a",
      receiverOrgId: "org-a",
      receiverName: "Community Kitchen A",
      isCommunityFridge: false,
      acceptedDietary: ["VEG"],
      excludedAllergens: [],
      storageCapabilities: ["HOT_HELD"],
      requiredPortions: 220,
      remainingPortions: 220,
      openUntilIso: new Date(NOW_MS + 240 * 60_000).toISOString(),
      urgency: 0.9,
      reliability: 0.95,
      fairnessBoost: 0.8,
      location: { lat: 26.919, lng: 75.79, label: "Jaipur A" },
      isVerified: true,
      isOpen: true,
      isSynthetic: true,
    },
    {
      id: "dem-b",
      receiverOrgId: "org-b",
      receiverName: "Shelter B",
      isCommunityFridge: false,
      acceptedDietary: ["VEG", "NON_VEG"],
      excludedAllergens: [],
      storageCapabilities: ["HOT_HELD", "CHILLED"],
      requiredPortions: 150,
      remainingPortions: 150,
      openUntilIso: new Date(NOW_MS + 240 * 60_000).toISOString(),
      urgency: 0.85,
      reliability: 0.92,
      fairnessBoost: 0.7,
      location: { lat: 26.905, lng: 75.78, label: "Jaipur B" },
      isVerified: true,
      isOpen: true,
      isSynthetic: true,
    },
    {
      id: "dem-c",
      receiverOrgId: "org-c",
      receiverName: "NGO C",
      isCommunityFridge: false,
      acceptedDietary: ["VEG"],
      excludedAllergens: [],
      storageCapabilities: ["CHILLED"],
      requiredPortions: 130,
      remainingPortions: 130,
      openUntilIso: new Date(NOW_MS + 240 * 60_000).toISOString(),
      urgency: 0.8,
      reliability: 0.9,
      fairnessBoost: 0.85,
      location: { lat: 26.925, lng: 75.81, label: "Jaipur C" },
      isVerified: true,
      isOpen: true,
      isSynthetic: true,
    },
    {
      id: "dem-d",
      receiverOrgId: "org-d",
      receiverName: "Shelter D (Unsuitable Storage)",
      isCommunityFridge: false,
      acceptedDietary: ["VEG"],
      excludedAllergens: [],
      storageCapabilities: ["AMBIENT"],
      requiredPortions: 200,
      remainingPortions: 200,
      openUntilIso: new Date(NOW_MS + 240 * 60_000).toISOString(),
      urgency: 1.0,
      reliability: 1.0,
      fairnessBoost: 1.0,
      location: { lat: 26.9125, lng: 75.7874, label: "Jaipur D" },
      isVerified: true,
      isOpen: true,
      isSynthetic: true,
    },
  ];

  const transport: TransportPartner[] = [
    {
      id: "drv-1",
      name: "Paid Partner Van",
      mode: "PAID_FALLBACK",
      vehicleType: "Insulated Van",
      maxPortions: 500,
      supportsInsulatedHot: true,
      supportsChilled: true,
      available: true,
      shiftActive: true,
      trainingCompleted: true,
      estimatedRatePaise: 15000,
      location: VERIFIED_DONOR.location,
      completedDeliveries: 10,
      serviceMinutes: 300,
      isSynthetic: true,
    },
  ];

  it("splits 500 portions across Kitchen A (220), Shelter B (150), NGO C (130) and excludes Shelter D (0)", () => {
    const plan = runSmartMatching(
      eligibleBatch,
      demands,
      transport,
      100_000,
      DEFAULT_MATCHING_WEIGHTS,
      DEFAULT_SAFETY_RULES,
      NOW_MS
    );
    expect(plan.feasible).toBe(true);
    expect(plan.totalAllocated).toBe(500);
    expect(plan.unallocatedPortions).toBe(0);

    const byName = Object.fromEntries(
      plan.allocations.map((a) => [a.receiverName, a.allocatedPortions])
    );
    expect(byName["Community Kitchen A"]).toBe(220);
    expect(byName["Shelter B"]).toBe(150);
    expect(byName["NGO C"]).toBe(130);
    expect(byName["Shelter D (Unsuitable Storage)"]).toBeUndefined();

    const shelterDEval = plan.evaluations.find(
      (e) => e.receiverName === "Shelter D (Unsuitable Storage)"
    );
    expect(shelterDEval?.passed).toBe(false);
    expect(shelterDEval?.exclusionReasons[0]).toContain("UNSUITABLE_STORAGE");
  });

  it("returns NO_FEASIBLE_FUNDED_ROUTE when funds are exhausted for paid transport", () => {
    const plan = runSmartMatching(
      eligibleBatch,
      demands,
      transport,
      500, // less than 15000 paise
      DEFAULT_MATCHING_WEIGHTS,
      DEFAULT_SAFETY_RULES,
      NOW_MS
    );
    expect(plan.feasible).toBe(false);
    expect(plan.errorCode).toBe("NO_FEASIBLE_FUNDED_ROUTE");
    expect(plan.totalAllocated).toBe(0);
  });
});

describe("WhatsApp Hinglish & English Parser (30+ varied utterances)", () => {
  const cases: Array<{ msg: string; expectedPortions: number; expectMissingCooked: boolean }> = [
    { msg: "We have 80 vegetarian meals available. Pickup within 45 minutes.", expectedPortions: 80, expectMissingCooked: true },
    { msg: "Cooked at 7:30 PM, packed in boxes. Location sent.", expectedPortions: 0, expectMissingCooked: false },
    { msg: "120 veg thali ready hai, 30 min me pickup, cooked at 8:00 PM packed at MI Road", expectedPortions: 120, expectMissingCooked: false },
    { msg: "50 paneer gravy plates hot-held, abhi ready hua at Vaishali Nagar", expectedPortions: 50, expectMissingCooked: false },
    { msg: "200 chicken biryani meals available within 1 hour", expectedPortions: 200, expectMissingCooked: true },
    { msg: "40 bread packets sealed, cooked at 9 AM, location Malviya Nagar", expectedPortions: 40, expectMissingCooked: false },
    { msg: "300 veg meals wedding surplus, 45 min mein pickup chahiye", expectedPortions: 300, expectMissingCooked: true },
    { msg: "75 dal chawal plates cooked 1 hour ago in steel containers at Raja Park", expectedPortions: 75, expectMissingCooked: false },
    { msg: "60 non veg meals ready, pickup in 30 mins", expectedPortions: 60, expectMissingCooked: true },
    { msg: "90 roti sabzi boxes packed, bana tha 7:15 PM at C-Scheme", expectedPortions: 90, expectMissingCooked: false },
    { msg: "150 vegetarian thali available, cooked 30 mins ago, hot-held at Tonk Road", expectedPortions: 150, expectMissingCooked: false },
    { msg: "25 kheer cups chilled in fridge, pickup in 20 min", expectedPortions: 25, expectMissingCooked: true },
    { msg: "110 samosa packets dry snacks, made at 5:00 PM packed at Johari Bazar", expectedPortions: 110, expectMissingCooked: false },
    { msg: "180 veg pulao portions, pickup within 40 mins, freshly cooked at Mansarovar", expectedPortions: 180, expectMissingCooked: false },
    { msg: "95 egg curry meals, cooked at 8:30 PM hot containers at Bapu Nagar", expectedPortions: 95, expectMissingCooked: false },
    { msg: "45 khichdi bowls available right now", expectedPortions: 45, expectMissingCooked: true },
    { msg: "250 veg wedding meals, pickup within 60 minutes, location Bani Park", expectedPortions: 250, expectMissingCooked: true },
    { msg: "65 packed sealed meal boxes, made at 6:00 PM at Sitapura", expectedPortions: 65, expectMissingCooked: false },
    { msg: "35 mutton curry plates, cooked 20 mins ago, hot-held at Gopalpura", expectedPortions: 35, expectMissingCooked: false },
    { msg: "55 veg sandwiches packed chilled, ready at 4:30 PM near Hawa Mahal", expectedPortions: 55, expectMissingCooked: false },
    { msg: "140 dal makhani & rice portions, pickup in 35 mins", expectedPortions: 140, expectMissingCooked: true },
    { msg: "85 namkeen packets sealed dry, packed at 2 PM near Sindhi Camp", expectedPortions: 85, expectMissingCooked: false },
    { msg: "130 veg meals cafeteria surplus, abhi bana packed boxes at JLN Marg", expectedPortions: 130, expectMissingCooked: false },
    { msg: "70 dahi vada plates chilled, 25 min me pickup", expectedPortions: 70, expectMissingCooked: true },
    { msg: "160 puri sabzi portions, cooked 45 mins ago packed at Sodala", expectedPortions: 160, expectMissingCooked: false },
    { msg: "50 fish fry meals, made at 9:00 PM hot-held at Vidyadhar Nagar", expectedPortions: 50, expectMissingCooked: false },
    { msg: "220 vegetarian thaliyan bachi hain, 50 min mein pickup", expectedPortions: 220, expectMissingCooked: true },
    { msg: "100 pastry boxes bakery, packed at 11 AM near Pratap Nagar", expectedPortions: 100, expectMissingCooked: false },
    { msg: "48 veg biryani plates, cooked at 8:15 PM packed at Shyam Nagar", expectedPortions: 48, expectMissingCooked: false },
    { msg: "320 wedding veg meals ready, pickup within 45 minutes", expectedPortions: 320, expectMissingCooked: true },
  ];

  it("handles 30 varied Hinglish and English messages and always asks when cooked time is missing", () => {
    const ref = new Date(NOW_MS);
    for (const c of cases) {
      const parsed = parseWhatsAppMessage(c.msg, undefined, ref);
      if (c.expectedPortions > 0) {
        expect(parsed.portions).toBe(c.expectedPortions);
      }
      if (c.expectMissingCooked) {
        expect(parsed.missingFields).toContain("cooked_time");
        expect(parsed.followUpQuestion).toBeTruthy();
      } else {
        expect(parsed.prepTimeIso).toBeTruthy();
      }
    }
  });

  it("produces deterministic non-empty hashes for OTP and QR verification", () => {
    expect(simpleDeterministicHash("job-1:4821")).toBe(simpleDeterministicHash("job-1:4821"));
    expect(simpleDeterministicHash("job-1:4821")).not.toBe(
      simpleDeterministicHash("job-2:4821")
    );
  });
});
