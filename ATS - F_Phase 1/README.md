# ATS - F_Phase 1 (Frontend)

React + TypeScript (Vite) app for the Application Tracking System, Phase 1.
The API and database scripts live in the separate **ATS - B_Phase 1** folder.

## Structure

The folders follow the company's TechEff frontend (Angular), adapted to React:

```
ATS - F_Phase 1/
├── package.json, vite.config.ts, tsconfig.json, index.html
├── .env.example                    copy to .env.local (optional)
└── src/
    ├── main.tsx                    starts the app
    ├── styles.css
    ├── app/
    │   ├── App.tsx                 root component (header + routes)
    │   └── app.routes.tsx          pages, URLs and tab names
    ├── environments/
    │   └── environment.ts          settings (API base URL, sample data mode, dev sign-in)
    ├── pages/                      one folder per screen
    │   ├── requisitions/           RequisitionsPage.tsx
    │   ├── job-descriptions/       JobDescriptionsPage.tsx
    │   └── recruiter-dashboard/    RecruiterDashboardPage.tsx
    └── shared/
        ├── components/             reusable UI, one folder each: header, dev-user-switcher,
        │                           banner, empty-state, loading, kpi-tile, progress-bar
        ├── constants/apiCodes.ts   every backend API path in one place
        ├── http-interceptors/      api-interceptor.ts: adds the sign-in header, turns API errors into ApiError
        ├── models/                 common.ts (API types), api-error.ts
        ├── services/
        │   ├── http/               http.service.ts: low-level fetch calls
        │   ├── api/                one service per area: requisitions, users, job-descriptions, dashboard
        │   │   └── mock/           sample data used when VITE_USE_MOCKS=true
        │   ├── token/              token.service.ts: who is signed in (dev user id, later the login token)
        │   └── common/             CurrentUserContext.tsx: the signed-in user for role-based UI
        └── validators/             form validation rules (+ unit tests)
```

**Adding a new screen** (for example Screening & Calling):
1. Add the API paths to `shared/constants/apiCodes.ts` and the types to `shared/models/common.ts`.
2. Add `shared/services/api/<area>.service.ts` that calls `httpService` with those paths.
3. Add `pages/<screen-name>/<ScreenName>Page.tsx`, using components from `shared/components`.
4. Add one line to `app/app.routes.tsx` (URL, tab name, page).

## Pages

| Page | Status |
| --- | --- |
| Requisitions | List, status change, HR Manager reassignment, **Duration** (start – end date) for closed requisitions, and **Profiles**: candidates on a requisition (Add new / Edit in a centered pop-up, resume and PAN upload; duplicate mobile/email blocked). New requisitions are created from Job Descriptions → Add new. Job posting ticks are not included yet. |
| Job Descriptions | List with JD status, view/edit, JD file upload, and **+ Add new**: role name, location, openings (+ recruiter for the HR Manager) and the JD in one save, which creates the next REQ ID. |
| Recruiter Dashboard | UI only; waiting for Sameer's `GET /api/dashboard/recruiter` |

## Run

Requires Node.js 18 or later.

```bash
cp .env.example .env.local
npm install
npm run dev          # http://localhost:5173
npm test             # validation unit tests
npm run build        # type-check + production build
```

### Settings (`.env.local`, optional)

**No `.env.local` is needed to run against the local API.** By default `npm run dev` calls the real API at `http://localhost:5001` and shows the dev sign-in picker. Create `.env.local` (copy `.env.example`) only to change something, for example `VITE_USE_MOCKS=true` to work without the backend.

| Setting | Use |
| --- | --- |
| `VITE_USE_MOCKS=true` | No backend needed: Requisitions and Job Descriptions use sample data; the Dashboard shows its empty state |
| `VITE_USE_MOCKS=false` | Pages call the real API |
| `VITE_API_PROXY_TARGET` | Where `/api` is forwarded in development (default `http://localhost:5001`, the API's plain-HTTP port) |
| `VITE_DEV_AUTH` | Shows **"Sign in as (dev)"** at the top right and sends the `X-User-Id` header (temporary, until real login). On by default in `npm run dev`; set `false` to turn it off. |

**To run against the backend**, start the API in Visual Studio, run `npm run dev`, then open http://localhost:5173/requisitions. Switch between Anil (Recruiter) and the HR Manager with the picker.

API contracts the pages expect are in `src/shared/models/common.ts`. Each file in `src/shared/services/api/` lists its endpoints at the top.
