import type { ApprovalStatus, UserRole } from "../types/annasetu";

export interface DatabaseHealth {
  connected: boolean;
  dialect: string;
  postgis_enabled: boolean;
  postgis_version: string | null;
  error: string | null;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  environment: string;
  server_time_utc: string;
  database: DatabaseHealth;
  safety_disclaimer: string;
  request_id: string;
}

export interface AuthUserProfile {
  user_id?: string;
  id?: string;
  email: string;
  full_name: string;
  role: UserRole;
  email_verified: boolean;
  approval_status: ApprovalStatus;
  organisation_id: string | null;
  org_verification_status: string | null;
  is_synthetic: boolean;
  demo_enabled?: boolean;
}

export interface AuthSessionResponse {
  access_token?: string;
  csrf_token?: string;
  user: AuthUserProfile;
}

export interface DemoAccountInfo {
  role: UserRole;
  email: string;
  label: string;
  summary: string;
}

export interface AdminManagedUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  email_verified: boolean;
  approval_status: ApprovalStatus;
  is_active: boolean;
  is_synthetic: boolean;
  organisation_id: string | null;
  organisation_name: string | null;
  org_verification_status: string | null;
}

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")) {
    return `http://${window.location.hostname}:8000`;
  }
  return "";
}

const API_BASE = resolveApiBase();
let memoryAccessToken: string | null = null;
let memoryCsrfToken: string | null = null;

function captureAuthSession(payload: AuthSessionResponse): AuthSessionResponse {
  if (payload.access_token) {
    memoryAccessToken = payload.access_token;
  }
  if (payload.csrf_token) {
    memoryCsrfToken = payload.csrf_token;
  }
  return payload;
}

function clearMemoryAuthTokens(): void {
  memoryAccessToken = null;
  memoryCsrfToken = null;
}

function getCookieValue(name: string): string {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return "";
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryRefresh = false
): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Authorization") && memoryAccessToken) {
    headers.set("Authorization", `Bearer ${memoryAccessToken}`);
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = getCookieValue("annasetu_csrf") || memoryCsrfToken || "";
    if (csrf) {
      headers.set("X-CSRF-Token", csrf);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: "include",
  });

  const csrf = getCookieValue("annasetu_csrf") || memoryCsrfToken || "";
  if (response.status === 401 && retryRefresh && !path.includes("/auth/refresh") && csrf) {
    const refreshed = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "X-CSRF-Token": csrf,
      },
    });
    if (refreshed.ok) {
      const refreshedData = (await refreshed.json().catch(() => null)) as AuthSessionResponse | null;
      if (refreshedData) {
        captureAuthSession(refreshedData);
      }
      return apiRequest<T>(path, options, false);
    }
    clearMemoryAuthTokens();
  }

  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new ApiClientError(
      response.status,
      typeof payload.code === "string" ? payload.code : `HTTP_${response.status}`,
      typeof payload.message === "string" ? payload.message : `Request failed (${response.status})`
    );
  }
  return payload as T;
}

export async function fetchHealthStatus(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE}/api/v1/health`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });

  const payload = (await response.json()) as HealthResponse;
  if (!response.ok && response.status !== 503) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return payload;
}

export async function fetchCurrentUser(): Promise<AuthUserProfile | null> {
  try {
    return await apiRequest<AuthUserProfile>("/api/v1/auth/me", { method: "GET" }, true);
  } catch {
    return null;
  }
}

export async function fetchDemoAccounts(): Promise<{ demo_enabled: boolean; accounts: DemoAccountInfo[] }> {
  try {
    return await apiRequest<{ demo_enabled: boolean; accounts: DemoAccountInfo[] }>(
      "/api/v1/auth/demo-accounts",
      { method: "GET" }
    );
  } catch {
    return { demo_enabled: false, accounts: [] };
  }
}

export async function signupAccount(input: {
  full_name: string;
  email: string;
  password: string;
  role: Exclude<UserRole, "admin">;
  phone?: string;
  organisation_name?: string;
  address?: string;
  license_ref?: string;
  storage_capabilities?: string[];
  vehicle_type?: string;
  service_area?: string;
}): Promise<{
  requires_email_verification: boolean;
  approval_status?: ApprovalStatus;
  message: string;
  mock_otp_preview?: string;
}> {
  return apiRequest("/api/v1/auth/signup", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function verifyEmailOtp(email: string, otp_code: string): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ email, otp_code }),
  });
  return captureAuthSession(res);
}

export async function resendVerificationOtp(email: string): Promise<{
  delivered: boolean;
  message: string;
  mock_otp_preview?: string;
}> {
  return apiRequest("/api/v1/auth/verify-email/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function loginWithPassword(email: string, password: string): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return captureAuthSession(res);
}

export async function requestLoginOtp(identifier: string): Promise<{
  message: string;
  mock_otp_preview?: string;
}> {
  return apiRequest("/api/v1/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ identifier }),
  });
}

export async function verifyLoginOtp(identifier: string, otp_code: string): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>("/api/v1/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ identifier, otp_code }),
  });
  return captureAuthSession(res);
}

export async function forgotPasswordRequest(email: string): Promise<{
  message: string;
  mock_otp_preview?: string;
}> {
  return apiRequest("/api/v1/auth/password/forgot", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPasswordWithOtp(
  email: string,
  otp_code: string,
  new_password: string
): Promise<{ reset: boolean; message: string }> {
  return apiRequest("/api/v1/auth/password/reset", {
    method: "POST",
    body: JSON.stringify({ email, otp_code, new_password }),
  });
}

export async function demoLoginRole(role: UserRole): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>("/api/v1/auth/demo-login", {
    method: "POST",
    body: JSON.stringify({ role }),
  });
  return captureAuthSession(res);
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest("/api/v1/auth/logout", { method: "POST" });
  } catch {
    // Clear local session state regardless of network status
  } finally {
    clearMemoryAuthTokens();
  }
}

export async function listAdminUsers(): Promise<AdminManagedUser[]> {
  return apiRequest<AdminManagedUser[]>("/api/v1/admin/users", { method: "GET" }, true);
}

export async function approveUserAccount(
  userId: string,
  approval_status: "APPROVED" | "SUSPENDED" | "REJECTED",
  note = ""
): Promise<{ id: string; approval_status: ApprovalStatus }> {
  return apiRequest(
    `/api/v1/admin/users/${userId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ approval_status, note }),
    },
    true
  );
}

export async function createAdminAccount(input: {
  email: string;
  full_name: string;
  password: string;
}): Promise<{ id: string; email: string; role: UserRole }> {
  return apiRequest(
    "/api/v1/admin/admins",
    { method: "POST", body: JSON.stringify(input) },
    true
  );
}

export interface ServerDonationItem {
  id: string;
  code: string;
  donor_org_id: string;
  donor_name: string;
  food_name: string;
  category: string;
  dietary: "VEG" | "NON_VEG";
  total_portions: number;
  remaining_portions: number;
  unit: string;
  prep_at: string;
  declared_use_by: string;
  pickup_window_end: string;
  storage_class: string;
  already_served: boolean;
  status: string;
  is_synthetic: boolean;
  screening: {
    decision: string;
    reason_codes: string[];
    reason_summary: string;
    rule_version: string;
  };
}

export interface DonorImpactSummary {
  organisation_id: string | null;
  total_batches: number;
  eligible_or_planned_batches: number;
  rejected_batches: number;
  offered_portions: number;
  confirmed_meals_delivered: number;
  estimated_kg_saved: number;
  statement_notice: string;
}

export interface ServerDemandItem {
  id: string;
  receiver_org_id: string;
  receiver_name: string;
  is_community_fridge: boolean;
  accepted_dietary: string[];
  excluded_allergens: string[];
  storage_capabilities: string[];
  required_portions: number;
  remaining_portions: number;
  open_until: string;
  fridge_stock_note: string | null;
  status: string;
  is_synthetic: boolean;
}

export interface ServerAllocationItem {
  id: string;
  donation_id: string;
  batch_code: string;
  food_name: string;
  dietary: string;
  demand_id: string;
  receiver_org_id: string;
  receiver_name: string;
  allocated_portions: number;
  delivered_portions: number;
  residual_portions: number;
  score: number;
  status: string;
  recall_acknowledged: boolean;
  job_id: string | null;
  is_synthetic: boolean;
}

export interface ServerJobItem {
  id: string;
  allocation_id: string;
  donation_id: string;
  driver_user_id: string;
  batch_code: string;
  food_name: string;
  pickup_label: string;
  drop_label: string;
  allocated_portions: number;
  distance_km: number;
  eta_minutes: number;
  estimated_cost_paise: number;
  status: string;
  offer_expires_at: string;
  is_synthetic: boolean;
}

export interface VolunteerProfileInfo {
  user_id: string;
  full_name: string;
  shift_active: boolean;
  available: boolean;
  vehicle_type: string;
  max_portions: number;
  delivered_jobs_count: number;
  confirmed_portions_delivered: number;
  service_hours: number;
  milestone_badge: string;
  certificate_eligible: boolean;
}

export interface AdminAuditItem {
  id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  new_state: string | null;
  detail: string;
  created_at: string;
}

export interface ServerOrgItem {
  id: string;
  name: string;
  role: string;
  verification_status: string;
  is_synthetic: boolean;
}

export async function fetchServerDonations(): Promise<ServerDonationItem[]> {
  return apiRequest<ServerDonationItem[]>("/api/v1/donations", { method: "GET" }, true);
}

export async function createServerDonation(input: Record<string, unknown>): Promise<{
  id: string;
  code: string;
  status: string;
  screening: { decision: string; reason_codes: string[]; reason_summary: string };
}> {
  return apiRequest("/api/v1/donations", { method: "POST", body: JSON.stringify(input) }, true);
}

export async function uploadDonationEvidence(file: File): Promise<{
  storage_key: string;
  sha256_hash: string;
}> {
  const form = new FormData();
  form.append("file", file);
  const csrf = getCookieValue("annasetu_csrf");
  const headers = new Headers({ Accept: "application/json" });
  if (csrf) headers.set("X-CSRF-Token", csrf);
  const resp = await fetch(`${API_BASE}/api/v1/donations/evidence`, {
    method: "POST",
    body: form,
    headers,
    credentials: "include",
  });
  const payload = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok) {
    throw new ApiClientError(
      resp.status,
      typeof payload.code === "string" ? payload.code : "UPLOAD_FAILED",
      typeof payload.message === "string" ? payload.message : "Upload failed."
    );
  }
  return payload as { storage_key: string; sha256_hash: string };
}

export async function fetchDonorImpact(): Promise<DonorImpactSummary> {
  return apiRequest<DonorImpactSummary>("/api/v1/donor/impact", { method: "GET" }, true);
}

export async function reviewServerDonation(
  donationId: string,
  decision: "APPROVE" | "REJECT" | "HOLD",
  note: string
): Promise<{ id: string; status: string }> {
  return apiRequest(
    `/api/v1/donations/${donationId}/review`,
    { method: "POST", body: JSON.stringify({ decision, note }) },
    true
  );
}

export async function recallServerDonation(donationId: string, reason: string): Promise<void> {
  await apiRequest(
    `/api/v1/donations/${donationId}/recall`,
    { method: "POST", body: JSON.stringify({ reason }) },
    true
  );
}

export async function addServerCheckpoint(
  donationId: string,
  stage: "PICKUP" | "TRANSIT" | "DELIVERY",
  measured_celsius: number,
  note: string
): Promise<void> {
  await apiRequest(
    `/api/v1/donations/${donationId}/checkpoints`,
    { method: "POST", body: JSON.stringify({ stage, measured_celsius, note }) },
    true
  );
}

export async function fetchServerDemands(): Promise<ServerDemandItem[]> {
  return apiRequest<ServerDemandItem[]>("/api/v1/demands", { method: "GET" }, true);
}

export async function createServerDemand(input: Record<string, unknown>): Promise<ServerDemandItem> {
  return apiRequest("/api/v1/demands", { method: "POST", body: JSON.stringify(input) }, true);
}

export async function updateServerFridgeStock(demandId: string, stock_note: string): Promise<void> {
  await apiRequest(
    `/api/v1/demands/${demandId}/fridge-stock`,
    { method: "PATCH", body: JSON.stringify({ stock_note }) },
    true
  );
}

export async function fetchServerAllocations(): Promise<ServerAllocationItem[]> {
  return apiRequest<ServerAllocationItem[]>("/api/v1/allocations", { method: "GET" }, true);
}

export async function acceptServerAllocation(allocationId: string): Promise<void> {
  await apiRequest(`/api/v1/allocations/${allocationId}/accept`, { method: "POST" }, true);
}

export async function declineServerAllocation(allocationId: string): Promise<void> {
  await apiRequest(`/api/v1/allocations/${allocationId}/decline`, { method: "POST" }, true);
}

export async function acknowledgeServerRecall(allocationId: string): Promise<void> {
  await apiRequest(`/api/v1/allocations/${allocationId}/recall-ack`, { method: "POST" }, true);
}

export async function deliverServerJob(
  jobId: string,
  qr_token: string,
  received_qty: number,
  residual_reason?: string
): Promise<void> {
  await apiRequest(
    `/api/v1/jobs/${jobId}/deliver`,
    {
      method: "POST",
      body: JSON.stringify({ qr_token, received_qty, residual_reason: residual_reason || null }),
    },
    true
  );
}

export async function fetchServerJobs(): Promise<ServerJobItem[]> {
  return apiRequest<ServerJobItem[]>("/api/v1/jobs", { method: "GET" }, true);
}

export async function acceptServerJob(jobId: string): Promise<void> {
  await apiRequest(`/api/v1/jobs/${jobId}/accept`, { method: "POST" }, true);
}

export async function cancelServerJob(jobId: string, reason: string): Promise<{ replanned: boolean }> {
  return apiRequest(`/api/v1/jobs/${jobId}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }, true);
}

export async function pickupServerJob(jobId: string, otp_code: string, actual_qty: number): Promise<void> {
  await apiRequest(
    `/api/v1/jobs/${jobId}/pickup`,
    { method: "POST", body: JSON.stringify({ otp_code, actual_qty }) },
    true
  );
}

export async function fetchVolunteerProfile(): Promise<VolunteerProfileInfo> {
  return apiRequest<VolunteerProfileInfo>("/api/v1/volunteer/profile", { method: "GET" }, true);
}

export async function toggleServerVolunteerShift(): Promise<{ shift_active: boolean }> {
  return apiRequest("/api/v1/volunteer/shift", { method: "PATCH" }, true);
}

export async function fetchSafetyRulesReadOnly(): Promise<{
  notice: string;
  version: string;
  rules: Record<string, unknown>;
  weights: Record<string, number>;
}> {
  return apiRequest("/api/v1/admin/rules", { method: "GET" }, true);
}

export async function updateServerSafetyRules(input: {
  version: string;
  rules_json: Record<string, unknown>;
  weights_json: Record<string, number>;
}): Promise<void> {
  await apiRequest("/api/v1/admin/rules", { method: "PUT", body: JSON.stringify(input) }, true);
}

export async function fetchAdminDashboardSummary(): Promise<Record<string, number>> {
  return apiRequest("/api/v1/dashboard", { method: "GET" }, true);
}

export async function fetchAdminAuditLog(): Promise<AdminAuditItem[]> {
  return apiRequest<AdminAuditItem[]>("/api/v1/admin/audit", { method: "GET" }, true);
}

export async function fetchServerOrganisations(): Promise<ServerOrgItem[]> {
  return apiRequest<ServerOrgItem[]>("/api/v1/organisations", { method: "GET" }, true);
}

export async function verifyServerOrganisation(
  orgId: string,
  status: "VERIFIED" | "SUSPENDED"
): Promise<void> {
  await apiRequest(`/api/v1/organisations/${orgId}/verify`, { method: "POST", body: JSON.stringify({ status }) }, true);
}

export interface PublicImpactSummary {
  offered_portions: number;
  allocated_portions: number;
  confirmed_meals_saved: number;
  food_waste_prevented_kg: number;
  co2e_avoided_kg: number;
  rejected_batches: number;
  assumptions: { kg_per_meal: number; co2e_per_kg: number };
  privacy_note: string;
}

export async function fetchPublicImpact(): Promise<PublicImpactSummary | null> {
  try {
    return await apiRequest<PublicImpactSummary>("/api/v1/impact/public", { method: "GET" });
  } catch {
    return null;
  }
}

export function formatUtcAsIst(isoUtc: string): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) {
    return isoUtc;
  }
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "medium",
    hour12: true,
  }).format(date);
}
