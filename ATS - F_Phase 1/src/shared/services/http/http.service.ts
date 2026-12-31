import { environment } from '../../../environments/environment';
import { apiInterceptor } from '../../http-interceptors/api-interceptor';
import { ApiError } from '../../models/api-error';

/**
 * Low-level HTTP calls (same role as the company project's http.service).
 * Feature services in shared/services/api call these; pages never call fetch directly.
 */
/** Development only: API calls slower than this are reported in the browser console. */
const SLOW_CALL_MS = 1000;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const started = performance.now();
  try {
    return await send<T>(path, init);
  } finally {
    const ms = Math.round(performance.now() - started);
    if (import.meta.env.DEV && ms > SLOW_CALL_MS) console.warn(`[ATS] Slow API call: ${init.method ?? 'GET'} ${path} took ${ms} ms`);
  }
}

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${environment.apiBaseUrl}${path}`, {
      ...init,
      headers: apiInterceptor.addAuthHeaders({
        Accept: 'application/json',
        ...((init.headers as Record<string, string> | undefined) ?? {}),
      }),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const body: unknown = text ? safeJson(text) : undefined;

  if (!response.ok) {
    throw apiInterceptor.toApiError(response.status, body);
  }
  return unwrap<T>(body);
}

/** Accepts either a bare payload or the standard envelope { data: ... }. */
function unwrap<T>(body: unknown): T {
  if (body && typeof body === 'object' && 'data' in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** A downloaded file and the name the server gave it (Content-Disposition). */
export interface FileContent {
  blob: Blob;
  fileName: string | null;
}

/** GET a file (resume, PAN copy) with the sign-in headers, so it can be shown inside the app. */
async function getFile(path: string): Promise<FileContent> {
  let response: Response;
  try {
    response = await fetch(`${environment.apiBaseUrl}${path}`, { headers: apiInterceptor.addAuthHeaders({ Accept: '*/*' }) });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
  if (!response.ok) {
    const text = await response.text();
    throw apiInterceptor.toApiError(response.status, text ? safeJson(text) : undefined);
  }
  return { blob: await response.blob(), fileName: fileNameOf(response.headers.get('Content-Disposition')) };
}

/** inline; filename="a.pdf"; filename*=UTF-8''a.pdf  ->  a.pdf */
export function fileNameOf(disposition: string | null): string | null {
  if (!disposition) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (star) {
    try {
      return decodeURIComponent(star[1].trim());
    } catch {
      /* fall through to the plain name */
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain ? plain[1].trim() : null;
}

function sendJson<T>(method: 'PUT' | 'POST' | 'PATCH', path: string, body: unknown) {
  return request<T>(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const httpService = {
  get: <T>(path: string) => request<T>(path),
  getFile,
  put: <T>(path: string, body: unknown) => sendJson<T>('PUT', path, body),
  post: <T>(path: string, body: unknown) => sendJson<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => sendJson<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  postFile: <T>(path: string, file: File, fieldName = 'file') => {
    const form = new FormData();
    form.append(fieldName, file);
    return request<T>(path, { method: 'POST', body: form });
  },
};
