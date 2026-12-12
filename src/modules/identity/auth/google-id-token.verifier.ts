import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtVerifier } from '@nestjs/authentication';
import type { Env } from '../../../config/env.schema.js';

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/** Verifies Google ID tokens (RS256, Google's JWKS, this app's client id as audience). */
@Injectable()
export class GoogleIdTokenVerifier {
  private readonly verifier: JwtVerifier | undefined;

  constructor(config: ConfigService<Env, true>) {
    const clientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
    this.verifier = clientId
      ? new JwtVerifier({
          jwks: GOOGLE_JWKS,
          issuer: GOOGLE_ISSUERS,
          audience: clientId,
        })
      : undefined;
  }

  get configured(): boolean {
    return this.verifier !== undefined;
  }

  /** The profile, or `null` for a token that doesn't verify or lacks an email or subject. */
  async verify(idToken: string): Promise<GoogleProfile | null> {
    if (!this.verifier) return null;
    try {
      const claims = await this.verifier.verify(idToken);
      const { sub, email, name, email_verified: emailVerified } = claims;
      if (typeof sub !== 'string' || typeof email !== 'string') return null;
      return {
        googleId: sub,
        email: email.toLowerCase(),
        name: typeof name === 'string' ? name : (email.split('@')[0] ?? email),
        emailVerified: emailVerified === true || emailVerified === 'true',
      };
    } catch {
      return null;
    }
  }
}
