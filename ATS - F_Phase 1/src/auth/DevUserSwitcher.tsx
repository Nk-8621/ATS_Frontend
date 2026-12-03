import { useEffect, useState } from 'react';
import { devAuth, getDevUserId, setDevUserId, useMocks } from '../api/client';
import { usersApi } from '../api/users';
import type { UserSummary } from '../api/types';

/**
 * DEVELOPMENT ONLY: "Sign in as" picker that sets the X-User-Id header.
 * Shown when VITE_DEV_AUTH=true or in sample data mode. Removed when real login (T08) arrives.
 */
export default function DevUserSwitcher() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const enabled = devAuth || useMocks;

  useEffect(() => {
    if (!enabled) return;
    usersApi.devUsers().then(setUsers).catch(() => setUsers([]));
  }, [enabled]);

  if (!enabled || users.length === 0) return null;

  const current = getDevUserId() ?? (useMocks ? 2 : '');

  return (
    <label className="dev-switch">
      <span className="mu">Sign in as (dev)</span>
      <select
        value={current}
        onChange={(e) => {
          setDevUserId(Number(e.target.value));
          window.location.reload();
        }}
      >
        {current === '' && <option value="">Choose a user…</option>}
        {users.map((u) => (
          <option key={u.userId} value={u.userId}>
            {u.fullName} ({u.role})
          </option>
        ))}
      </select>
    </label>
  );
}
