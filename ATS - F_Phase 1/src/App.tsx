import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useMocks } from './api/client';
import { CurrentUserProvider } from './auth/CurrentUserContext';
import DevUserSwitcher from './auth/DevUserSwitcher';
import JobDescriptionsPage from './pages/JobDescriptionsPage';
import RecruiterDashboardPage from './pages/RecruiterDashboardPage';
import RequisitionsPage from './pages/RequisitionsPage';

/* Only the pages in scope so far. Other screens are added as their tasks start. */
const TABS = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/requisitions', label: 'Requisitions' },
  { to: '/job-descriptions', label: 'Job Descriptions' },
];

export default function App() {
  return (
    <CurrentUserProvider>
      <header className="topbar">
        <h1>ATS · Recruitment</h1>
        <div className="row" style={{ margin: 0 }}>
          {useMocks && <span className="tag">Sample data mode</span>}
          <DevUserSwitcher />
        </div>
      </header>
      <nav className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} className={({ isActive }) => (isActive ? 'on' : undefined)}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<RecruiterDashboardPage />} />
          <Route path="/requisitions" element={<RequisitionsPage />} />
          <Route path="/job-descriptions" element={<JobDescriptionsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </CurrentUserProvider>
  );
}
