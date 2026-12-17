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
  return "http://localhost:8000";
}

const API_BASE = resolveApiBase();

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
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrf = getCookieValue("annasetu_csrf");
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

  if (response.status === 401 && retryRefresh && !path.includes("/auth/refresh") && getCookieValue("annasetu_csrf")) {
    const refreshed = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (refreshed.ok) {
      return apiRequest<T>(path, options, false);
    }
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
  return apiRequest("/api/v1/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ email, otp_code }),
  });
}

export async function loginWithPassword(email: string, password: string): Promise<AuthSessionResponse> {
  return apiRequest("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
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
  return apiRequest("/api/v1/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ identifier, otp_code }),
  });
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
  return apiRequest("/api/v1/auth/demo-login", {
    method: "POST",
    body: JSON.stringify({ role }),
  });
}

export async function logoutSession(): Promise<void> {
  try {
    await apiRequest("/api/v1/auth/logout", { method: "POST" });
  } catch {
    // Clear local session state regardless of network status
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
