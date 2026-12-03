import { ApiError, devAuth, getDevUserId, http, mockDelay, useMocks } from './client';
import { mockUsers } from './mock/mockStore';
import type { UserSummary } from './types';

/*
  GET /api/auth/me            -> UserSummary (signed-in user)
  GET /api/users/recruiters   -> UserSummary[] (active recruiters)
  GET /api/dev/users          -> UserSummary[] (Development only: "Sign in as" picker)
*/

/** In sample data mode the signed-in user is the picked dev user, or Anil by default. */
export function mockCurrentUser(): UserSummary {
  const id = getDevUserId() ?? 2;
  const user = mockUsers.find((u) => u.userId === id);
  if (!user) throw new ApiError(401, 'Unknown user.');
  return user;
}

export const usersApi = {
  async me(): Promise<UserSummary> {
    if (useMocks) {
      await mockDelay(100);
      return mockCurrentUser();
    }
    return http.get<UserSummary>('/auth/me');
  },

  async recruiters(): Promise<UserSummary[]> {
    if (useMocks) {
      await mockDelay(100);
      return mockUsers.filter((u) => u.role === 'Recruiter');
    }
    return http.get<UserSummary[]>('/users/recruiters');
  },

  /** Users for the development sign-in picker. Empty when dev sign-in is off. */
  async devUsers(): Promise<UserSummary[]> {
    if (useMocks) return mockUsers;
    if (!devAuth) return [];
    return http.get<UserSummary[]>('/dev/users');
  },
};
