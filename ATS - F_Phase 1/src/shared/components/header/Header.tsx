import { NavLink } from 'react-router-dom';
import { appRoutes } from '../../../app/app.routes';
import { environment } from '../../../environments/environment';
import DevUserSwitcher from '../dev-user-switcher/DevUserSwitcher';

/** Top bar with the app title, the dev sign-in picker and the page tabs. */
export default function Header() {
  return (
    <>
      <header className="topbar">
        <h1>ATS · Recruitment</h1>
        <div className="row" style={{ margin: 0 }}>
          {environment.useMocks && <span className="tag">Sample data mode</span>}
          <DevUserSwitcher />
        </div>
      </header>
      <nav className="tabs" aria-label="Main">
        {appRoutes.map((r) => (
          <NavLink key={r.path} to={r.path} className={({ isActive }) => (isActive ? 'on' : undefined)}>
            {r.label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}
