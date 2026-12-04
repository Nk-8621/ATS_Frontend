import { useEffect, useState } from 'react';
import { devAuth, getDevUserId, setDevUserId, useMocks } from '../api/client';
import { usersApi } from '../api/users';
import type { UserSummary } from '../api/types';

/**
 * DEVELOPMENT ONLY: "Sign in as" picker that sets the X-User-Id header.
 * Shown when dev sign-in is on (default in `npm run dev`) or in sample data mode.
 * Removed when real login (T08) arrives.
 */
export default function DevUserSwitcher() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const enabled = devAuth || useMocks;

  useEffect(() => {
    if (!enabled) return;
    usersApi
      .devUsers()
      .then((list) => {
        setUsers(list);
        setError(list.length === 0 ? 'No active users found in the database.' : null);
      })
      .catch((e: unknown) => {
        setUsers([]);
        setError(e instanceof Error ? e.message : 'Could not load users.');
      });
  }, [enabled]);

  if (!enabled) return null;

  if (error) {
    return (
      <span className="dev-switch er" title="GET /api/dev/users failed. Check that the API is running and the database tables exist.">
        Dev sign-in unavailable: {error}
      </span>
    );
  }

  if (users.length === 0) return null;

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
