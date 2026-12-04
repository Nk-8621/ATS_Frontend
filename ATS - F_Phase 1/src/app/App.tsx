import { Navigate, Route, Routes } from 'react-router-dom';
import Header from '../shared/components/header/Header';
import { CurrentUserProvider } from '../shared/services/common/CurrentUserContext';
import { appRoutes, defaultRoute } from './app.routes';

/** Root component (same role as the company project's app.component). */
export default function App() {
  return (
    <CurrentUserProvider>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Navigate to={defaultRoute} replace />} />
          {appRoutes.map((r) => (
            <Route key={r.path} path={r.path} element={r.element} />
          ))}
          <Route path="*" element={<Navigate to={defaultRoute} replace />} />
        </Routes>
      </main>
    </CurrentUserProvider>
  );
}
