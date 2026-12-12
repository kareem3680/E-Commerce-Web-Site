import { Injectable, type ExecutionContext } from '@nestjs/common';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
} from '@nestjs/authentication';
import {
  AccessTokenService,
  type AccessClaims,
} from '../credentials/access-token.service.js';
import { UsersRepository } from '../users/users.repository.js';
import type { AuthUser } from './authentication.types.js';

/**
 * The legacy `protect` middleware: a Bearer token for an active user whose password
 * hasn't changed since the token was issued. The user is loaded on every request,
 * so deactivation and role changes apply at once.
 */
@Injectable()
export class LegacyJwtAuthProvider extends AuthenticationProvider<AuthUser> {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async authenticate(
    context: ExecutionContext,
  ): Promise<{ user: AuthUser } | null> {
    const header = this.header(context, 'authorization');
    const token = header?.startsWith('Bearer')
      ? header.split(' ')[1]
      : undefined;
    if (!token) {
      return null;
    }

    let claims: AccessClaims;
    try {
      claims = await this.tokens.verify(token);
    } catch {
      throw new AuthenticationError('Invalid token, please login again', {
        challenge: 'Bearer',
      });
    }

    const user = await this.users.findActiveById(claims.userId);
    if (!user) {
      throw new AuthenticationError('User not found or not activated');
    }
    if (
      user.changedPasswordAt &&
      Math.floor(user.changedPasswordAt.getTime() / 1000) > claims.iat
    ) {
      throw new AuthenticationError(
        'The password is changed, please login again',
      );
    }
    return { user };
  }

  override challenge(): string {
    return 'Bearer';
  }
}
