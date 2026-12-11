import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '../shared/components/app-shell/AppShell';
import { ToastProvider } from '../shared/components/toast/Toast';
import { CurrentUserProvider } from '../shared/services/common/CurrentUserContext';
import { appRoutes, defaultRoute } from './app.routes';

/** Root component (same role as the company project's app.component). */
export default function App() {
  return (
    <CurrentUserProvider>
      <ToastProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<Navigate to={defaultRoute} replace />} />
            {appRoutes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
            <Route path="*" element={<Navigate to={defaultRoute} replace />} />
          </Routes>
        </AppShell>
      </ToastProvider>
    </CurrentUserProvider>
  );
}
