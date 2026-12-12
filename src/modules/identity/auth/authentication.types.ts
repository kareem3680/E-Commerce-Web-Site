import type { UserRecord } from '../users/users.repository.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UserRecord;
  }
}

export type AuthUser = UserRecord;
