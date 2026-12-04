/**
 * Keeps who is signed in (same role as the company project's token.service).
 * For now: the development user id (X-User-Id). Later: the login token (T08).
 */
const TOKEN_KEY = 'ats.token';
const DEV_USER_KEY = 'ats.devUserId';

export const tokenService = {
  getAccessToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },

  getDevUserId(): number | null {
    try {
      const raw = localStorage.getItem(DEV_USER_KEY);
      const id = raw ? Number(raw) : NaN;
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      return null;
    }
  },

  setDevUserId(userId: number): void {
    try {
      localStorage.setItem(DEV_USER_KEY, String(userId));
    } catch {
      /* storage unavailable: selection lasts for this page only */
    }
  },
};
