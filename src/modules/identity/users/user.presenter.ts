import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema.js';
import { pickDefined } from '../../../common/utils/pick.js';
import type { UserRecord } from './users.repository.js';

const PUBLIC_FIELDS = [
  '_id',
  'name',
  'slug',
  'email',
  'phone',
  'profileImage',
  'role',
  'active',
  'wishlist',
  'addresses',
  'changedPasswordAt',
  'createdAt',
  'updatedAt',
] as const satisfies readonly (keyof UserRecord)[];

export type UserResponse = Partial<
  Pick<UserRecord, (typeof PUBLIC_FIELDS)[number]>
>;

export interface SanitizedUser {
  id: UserRecord['_id'];
  name: string;
  email: string;
}

/** User response shapes: the legacy document minus every secret, and `sanitizeUser`. */
@Injectable()
export class UserPresenter {
  private readonly baseUrl: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    this.baseUrl = config.get('BASE_URL', { infer: true });
  }

  present(user: Partial<UserRecord>): UserResponse {
    const response = pickDefined(user as UserRecord, PUBLIC_FIELDS);
    if (
      response.profileImage &&
      this.baseUrl &&
      !/^https?:\/\//.test(response.profileImage)
    ) {
      response.profileImage = `${this.baseUrl}/users/${response.profileImage}`;
    }
    return response;
  }

  sanitize(user: UserRecord): SanitizedUser {
    return { id: user._id, name: user.name, email: user.email };
  }
}
