import { environment } from '../../environments/environment';
import { ApiError } from '../models/api-error';
import type { ApiErrorBody } from '../models/common';
import { tokenService } from '../services/token/token.service';

/**
 * Runs on every API call (same role as the company project's api-interceptor):
 * - before the call: adds the sign-in header;
 * - after the call: turns error responses into ApiError with the API's message and field errors.
 */
export const apiInterceptor = {
  addAuthHeaders(headers: Record<string, string>): Record<string, string> {
    if (environment.devAuth) {
      const id = tokenService.getDevUserId();
      return id ? { ...headers, 'X-User-Id': String(id) } : headers;
    }
    const token = tokenService.getAccessToken();
    return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
  },

  toApiError(status: number, body: unknown): ApiError {
    const err = (body ?? {}) as ApiErrorBody;
    let message = err.message ?? defaultMessage(status);
    if (!environment.production && err.details) message += ` [Development detail: ${err.details}]`;
    return new ApiError(status, message, err.errors ?? {});
  },
};

function defaultMessage(status: number): string {
  if (status === 401) return 'Your session has expired. Please log in again.';
  if (status === 403) return 'You do not have access to this item.';
  if (status === 404) return 'The requested item was not found.';
  if (status === 413) return 'The file is too large.';
  if (status >= 500) return 'Something went wrong on the server. Please try again.';
  return 'The request could not be completed.';
}
