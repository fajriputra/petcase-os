import type { ApiErrorEnvelope, ApiSuccessEnvelope, ErrorDetailItem } from '@petcare/types';
import { getWebEnv } from './env';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly subCode: string | null;
  readonly requestId: string;
  readonly details: ErrorDetailItem[];

  constructor(status: number, envelope: ApiErrorEnvelope['error']) {
    super(envelope.message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = envelope.code;
    this.subCode = envelope.sub_code;
    this.requestId = envelope.request_id;
    this.details = envelope.details ?? [];
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isUnauthenticated(): boolean {
    return this.status === 401;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  organizationId?: string;
  branchId?: string;
  idempotencyKey?: string;
}

/**
 * Konteks cabang aktif workspace agar panggilan endpoint ORG_WIDE oleh staf dengan peran
 * bercakupan cabang (`branch_id != NULL`) tetap menyertakan `X-Branch-Id` secara konsisten.
 */
let activeWorkspaceContext: { organizationId: string; branchId: string | undefined } | null = null;

export function setActiveWorkspaceContext(
  organizationId: string | null,
  branchId?: string | null,
): void {
  if (!organizationId) {
    activeWorkspaceContext = null;
    return;
  }
  activeWorkspaceContext = {
    organizationId,
    branchId: branchId || undefined,
  };
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/**
 * Mengecek apakah peramban memiliki cookie penanda sesi (`pc_csrf`) yang selalu disetel backend
 * saat login/registrasi dan dihapus saat logout (ADR-0011).
 * Mencegah panggilan `/me` & `/auth/refresh` yang pasti 401/403 pada halaman publik tamu.
 */
export function hasBrowserSessionHint(): boolean {
  return Boolean(readBrowserCookie('pc_csrf'));
}

export function clearBrowserSessionHint(): void {
  if (typeof document === 'undefined') return;
  document.cookie = 'pc_csrf=; Path=/; Max-Age=0; SameSite=Lax';
}

function buildRequest(path: string, options: ApiRequestOptions): [string, RequestInit] {
  const { NEXT_PUBLIC_API_BASE_URL } = getWebEnv();
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.organizationId) {
    headers['X-Organization-Id'] = options.organizationId;
  }
  const resolvedBranchId =
    options.branchId ??
    (options.organizationId && activeWorkspaceContext?.organizationId === options.organizationId
      ? activeWorkspaceContext.branchId
      : undefined);
  if (resolvedBranchId) {
    headers['X-Branch-Id'] = resolvedBranchId;
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }
  if (method !== 'GET') {
    const csrfToken = readBrowserCookie('pc_csrf');
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return [
    `${NEXT_PUBLIC_API_BASE_URL}${normalizedPath}`,
    {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    },
  ];
}

/**
 * Rotasi sesi senyap: satu permintaan refresh bersama untuk seluruh panggilan yang gagal 401 secara bersamaan.
 * Refresh memakai cookie HttpOnly `pc_refresh` + header X-CSRF-Token (ADR-0011).
 */
let refreshInFlight: Promise<boolean> | null = null;

export function refreshSession(): Promise<boolean> {
  if (!readBrowserCookie('pc_csrf')) {
    return Promise.resolve(false);
  }
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const [url, init] = buildRequest('/auth/refresh', { method: 'POST', body: {} });
        const res = await fetch(url, init);
        if (!res.ok) {
          clearBrowserSessionHint();
        }
        return res.ok;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          refreshInFlight = null;
        }, 0);
      }
    })();
  }
  return refreshInFlight;
}

const PUBLIC_AUTH_EXACT_PATHS = new Set([
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-email',
  '/auth/resend-verification-public',
  '/auth/mfa/verify',
]);

const PUBLIC_AUTH_PREFIXES = ['/auth/oauth/', '/auth/passkeys/login/', '/auth/email-otp/'] as const;

function isPublicAuthEndpoint(path: string): boolean {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const pathname = normalized.split('?')[0] ?? normalized;
  if (PUBLIC_AUTH_EXACT_PATHS.has(pathname)) {
    return true;
  }
  return PUBLIC_AUTH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Klien HTTP kanonis Pawsnora (wire `snake_case`, cookie HttpOnly + double-submit CSRF,
 * header X-Organization-Id & X-Branch-Id eksplisit dari konteks URL — AR-36).
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccessEnvelope<T>> {
  const isAuthEndpoint = isPublicAuthEndpoint(path);
  let [url, init] = buildRequest(path, options);
  let response = await fetch(url, init);

  if (response.status === 401 && !isAuthEndpoint && (await refreshSession())) {
    [url, init] = buildRequest(path, options);
    response = await fetch(url, init);
  }

  let json: ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  try {
    json = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    throw new ApiClientError(response.status, {
      code: 'INTERNAL_ERROR',
      sub_code: null,
      message: 'Server mengirim respons yang tidak dapat dibaca.',
      details: [],
      request_id: 'unknown',
    });
  }

  if (!response.ok || 'error' in json) {
    const errBody =
      'error' in json
        ? json.error
        : {
            code: 'INTERNAL_ERROR' as const,
            sub_code: null,
            message: 'Terjadi kesalahan saat menghubungi server.',
            details: [],
            request_id: 'unknown',
          };
    throw new ApiClientError(response.status, errBody);
  }

  return json;
}

const ACTIONABLE_FORBIDDEN_SUBCODES = new Set([
  'ENTITLEMENT_REQUIRED',
  'SUBSCRIPTION_SUSPENDED',
  'PRIVILEGE_ESCALATION_DENIED',
  'MFA_REQUIRED',
  'BRANCH_ACCESS_DENIED',
  'BRANCH_SCOPE_MISMATCH',
  'EMAIL_VERIFICATION_REQUIRED',
  'ORGANIZATION_CREATION_NOT_ALLOWED',
  'APPROVER_ROLE_REQUIRED',
]);

/** Pesan galat yang aman ditampilkan ke pengguna. */
export function describeApiError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.isForbidden) {
      if (error.subCode && ACTIONABLE_FORBIDDEN_SUBCODES.has(error.subCode) && error.message) {
        return error.message;
      }
      return 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
    }
    return error.message;
  }
  if (error instanceof TypeError) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi Anda atau pastikan API sedang berjalan.';
  }
  return fallback;
}
