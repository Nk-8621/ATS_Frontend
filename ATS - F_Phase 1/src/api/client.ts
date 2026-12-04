import type { ApiErrorBody } from './types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';
const TOKEN_KEY = 'ats.token';
const DEV_USER_KEY = 'ats.devUserId';

export const useMocks = import.meta.env.VITE_USE_MOCKS === 'true';

/**
 * Development sign-in (X-User-Id header) until username/password login (T08) is built.
 * On by default when running `npm run dev`; never on in a production build unless VITE_DEV_AUTH=true.
 */
export const devAuth =
  import.meta.env.VITE_DEV_AUTH === 'true' ||
  (import.meta.env.VITE_DEV_AUTH === undefined && import.meta.env.DEV);

export function getDevUserId(): number | null {
  try {
    const raw = localStorage.getItem(DEV_USER_KEY);
    const id = raw ? Number(raw) : NaN;
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

export function setDevUserId(userId: number): void {
  try {
    localStorage.setItem(DEV_USER_KEY, String(userId));
  } catch {
    /* storage unavailable: selection lasts for this page only */
  }
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function authHeader(): Record<string, string> {
  if (devAuth) {
    const id = getDevUserId();
    return id ? { 'X-User-Id': String(id) } : {};
  }
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

/** Accepts either a bare payload or the standard envelope { data: ... }. */
function unwrap<T>(body: unknown): T {
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...authHeader(), ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const body: unknown = text ? safeJson(text) : undefined;

  if (!response.ok) {
    const err = (body ?? {}) as ApiErrorBody;
    throw new ApiError(response.status, err.message ?? defaultMessage(response.status), err.errors ?? {});
  }
  return unwrap<T>(body);
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function defaultMessage(status: number): string {
  if (status === 401) return 'Your session has expired. Please log in again.';
  if (status === 403) return 'You do not have access to this item.';
  if (status === 404) return 'The requested item was not found.';
  if (status === 413) return 'The file is too large.';
  if (status >= 500) return 'Something went wrong on the server. Please try again.';
  return 'The request could not be completed.';
}

function sendJson<T>(method: 'PUT' | 'POST' | 'PATCH', path: string, body: unknown) {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const http = {
  get: <T>(path: string) => request<T>(path),
  put: <T>(path: string, body: unknown) => sendJson<T>('PUT', path, body),
  post: <T>(path: string, body: unknown) => sendJson<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => sendJson<T>('PATCH', path, body),
  postFile: <T>(path: string, file: File, fieldName = 'file') => {
    const form = new FormData();
    form.append(fieldName, file);
    return request<T>(path, { method: 'POST', body: form });
  },
};

/** Small delay used by mock adapters so loading states are visible in development. */
export const mockDelay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));
