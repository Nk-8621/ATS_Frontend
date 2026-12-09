 import { environment } from '../../../environments/environment';
import { apis } from '../../constants/apiCodes';
import { ApiError } from '../../models/api-error';
import type { UserSummary } from '../../models/common';
import { httpService } from '../http/http.service';
import { tokenService } from '../token/token.service';
import { mockDelay, mockUsers } from './mock/mockStore';

/*
  GET /api/auth/me            -> UserSummary (signed-in user)
  GET /api/users/recruiters   -> UserSummary[] (active recruiters)
  GET /api/dev/users          -> UserSummary[] (Development only: "Sign in as" picker)
*/

/** In sample data mode the signed-in user is the picked dev user, or Anil by default. */
export function mockCurrentUser(): UserSummary {
  const id = tokenService.getDevUserId() ?? 2;
  const user = mockUsers.find((u) => u.userId === id);
  if (!user) throw new ApiError(401, 'Unknown user.');
  return user;
}

export const usersService = {
  async me(): Promise<UserSummary> {
    if (environment.useMocks) {
      await mockDelay(100);
      return mockCurrentUser();
    }
    return httpService.get<UserSummary>(apis.currentUser);
  },

  async recruiters(): Promise<UserSummary[]> {
    if (environment.useMocks) {
      await mockDelay(100);
      return mockUsers.filter((u) => u.role === 'Recruiter');
    }
    return httpService.get<UserSummary[]>(apis.recruiters);
  },

  /** Users for the development sign-in picker. Empty when dev sign-in is off. */
  async devUsers(): Promise<UserSummary[]> {
    if (environment.useMocks) return mockUsers;
    if (!environment.devAuth) return [];
    return httpService.get<UserSummary[]>(apis.devUsers);
  },
};
