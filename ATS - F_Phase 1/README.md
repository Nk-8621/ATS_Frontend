# ATS - F_Phase 1 (Frontend)

React + TypeScript (Vite) app for the Application Tracking System, Phase 1.
The API and database scripts live in the separate **ATS - B_Phase 1** folder.

## Structure

```
ATS - F_Phase 1/
├── package.json, vite.config.ts, tsconfig.json, index.html
├── .env.example            copy to .env.local
└── src/
    ├── pages/              Screens (UI): RequisitionsPage, JobDescriptionsPage, RecruiterDashboardPage
    ├── api/                Calls to the backend (one file per area) + types.ts (API contracts)
    │   └── mock/           Sample data used when VITE_USE_MOCKS=true
    ├── utils/              Validation rules (+ unit tests)
    ├── components/         Shared UI pieces (KPI tile, banner, empty state…)
    ├── auth/               Signed-in user context + development "Sign in as" picker
    ├── App.tsx             Tabs and routes
    └── styles.css
```

The layers mirror the backend:
- **pages** match the Api layer: what the user sees.
- **utils** match Logic: the same validation rules.
- **api** matches Repository: where data comes from.

## Pages

| Page | Status |
| --- | --- |
| Requisitions | Create (job title, location, openings), list, status change, HR Manager reassignment. Job posting and Profiles are not included yet. |
| Job Descriptions | Complete on sample data; waiting for the JD API |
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

API contracts the pages expect are in `src/api/types.ts`. Each file in `src/api/` lists its endpoints at the top.
