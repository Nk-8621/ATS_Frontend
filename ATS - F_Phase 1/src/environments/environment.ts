/**
 * App settings, read from Vite env variables (.env.local) - same idea as the company project's
 * src/environments/environment.ts. Defaults work for `npm run dev` against the local API.
 */
export const environment = {
  production: import.meta.env.PROD,

  /** Base path for API calls from the browser. Keep /api when using the dev proxy (vite.config.ts). */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api',

  /** true = no API needed: pages use in-memory sample data (shared/services/api/mock). */
  useMocks: import.meta.env.VITE_USE_MOCKS === 'true',

  /**
   * Development sign-in (X-User-Id header) until username/password login (T08) is built.
   * On by default when running `npm run dev`; never on in a production build unless VITE_DEV_AUTH=true.
   */
  /**
   * "Generate ATS score" buttons in Requisitions → Profiles. Off until the Data Science scoring app is live
   * (VITE_ATS_SCORING=true turns them on). Scores already saved are still shown.
   */
  atsScoring: import.meta.env.VITE_ATS_SCORING === 'true',

  devAuth:
    import.meta.env.VITE_DEV_AUTH === 'true' ||
    (import.meta.env.VITE_DEV_AUTH === undefined && import.meta.env.DEV),
};
