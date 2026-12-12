import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtSigner, JwtVerifier, type Duration } from '@nestjs/authentication';
import type { Types } from 'mongoose';
import type { Env } from '../../../config/env.schema.js';

export interface AccessClaims {
  userId: string;
  iat: number;
}

const MIN_HS256_BYTES = 32;

/**
 * The legacy token format, kept so tokens issued before the cutover stay valid:
 * HS256 over `{ userId, iat, exp }` with `JWT_SECRET` as given.
 */
@Injectable()
export class AccessTokenService {
  private readonly logger = new Logger(AccessTokenService.name);
  private readonly signer: JwtSigner;
  private readonly verifier: JwtVerifier;

  constructor(config: ConfigService<Env, true>) {
    const key = config.get('JWT_SECRET', { infer: true });
    const allowShortSecret = Buffer.byteLength(key) < MIN_HS256_BYTES;
    if (allowShortSecret) {
      this.logger.warn(
        `JWT_SECRET is shorter than ${MIN_HS256_BYTES} bytes; rotate it to a longer secret.`,
      );
    }
    this.signer = new JwtSigner({
      key,
      allowShortSecret,
      ttl: config.get('JWT_ACCESS_EXPIRE', { infer: true }) as Duration,
    });
    this.verifier = new JwtVerifier({
      key,
      allowShortSecret,
      required: ['userId', 'iat', 'exp'],
    });
  }

  issue(userId: Types.ObjectId | string): string {
    return this.signer.sign({ userId: String(userId) });
  }

  /** Throws `JwtError` for a bad, expired or malformed token. */
  async verify(token: string): Promise<AccessClaims> {
    const claims = await this.verifier.verify(token);
    if (typeof claims.userId !== 'string' || typeof claims.iat !== 'number') {
      throw new TypeError('Malformed access token claims');
    }
    return { userId: claims.userId, iat: claims.iat };
  }
}
