import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './authentication.types.js';
import type { UserRole } from '../users/entities/user.schema.js';

function hasRole(user: AuthUser | null, ...roles: UserRole[]): boolean {
  return user !== null && roles.includes(user.role);
}

/** The legacy `allowedTo(...roles)` checks, as route abilities: `@Can(RolesPolicy, 'admin')`. */
@Policy()
export class RolesPolicy {
  admin(user: AuthUser | null): boolean {
    return hasRole(user, 'admin');
  }

  customer(user: AuthUser | null): boolean {
    return hasRole(user, 'customer');
  }

  accountant(user: AuthUser | null): boolean {
    return hasRole(user, 'accountant');
  }

  affiliate(user: AuthUser | null): boolean {
    return hasRole(user, 'affiliate');
  }

  customerOrAffiliate(user: AuthUser | null): boolean {
    return hasRole(user, 'customer', 'affiliate');
  }
}
