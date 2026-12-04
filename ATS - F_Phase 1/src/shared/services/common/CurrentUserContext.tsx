import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usersService } from '../api/users.service';
import type { UserSummary } from '../../models/common';

interface CurrentUserState {
  user: UserSummary | null;
  loading: boolean;
  error: string | null;
}

const CurrentUserContext = createContext<CurrentUserState>({ user: null, loading: true, error: null });

/** Loads the signed-in user once (GET /api/auth/me) for role-based UI. */
export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CurrentUserState>({ user: null, loading: true, error: null });

  useEffect(() => {
    let active = true;
    usersService
      .me()
      .then((user) => active && setState({ user, loading: false, error: null }))
      .catch((e: unknown) =>
        active && setState({ user: null, loading: false, error: e instanceof Error ? e.message : 'Not signed in.' }),
      );
    return () => {
      active = false;
    };
  }, []);

  return <CurrentUserContext.Provider value={state}>{children}</CurrentUserContext.Provider>;
}

export const useCurrentUser = () => useContext(CurrentUserContext);
