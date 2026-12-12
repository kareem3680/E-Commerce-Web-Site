import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import bcrypt from 'bcryptjs';

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$/;
const LEGACY_BCRYPT_COST = 8;

export interface PasswordCheck {
  valid: boolean;
  /** Store a fresh scrypt hash: the stored one is legacy bcrypt or uses old parameters. */
  needsRehash: boolean;
}

/**
 * scrypt through `PasswordHasher`, plus verification of the legacy bcrypt hashes
 * still in the database. Every check runs one scrypt and one bcrypt comparison
 * (one of them against a dummy hash), so the response time doesn't reveal whether
 * the account exists or which hash it has.
 */
@Injectable()
export class PasswordService {
  private dummyBcrypt?: Promise<string>;

  constructor(private readonly hasher: PasswordHasher) {}

  hash(password: string): Promise<string> {
    return this.hasher.hash(password);
  }

  async verify(
    password: string,
    stored: string | undefined,
  ): Promise<PasswordCheck> {
    this.dummyBcrypt ??= bcrypt.hash('dummy-password', LEGACY_BCRYPT_COST);
    if (stored && BCRYPT_HASH.test(stored)) {
      const [valid] = await Promise.all([
        bcrypt.compare(password, stored),
        this.hasher.verify(password, undefined),
      ]);
      return { valid, needsRehash: valid };
    }
    const [valid] = await Promise.all([
      this.hasher.verify(password, stored),
      this.dummyBcrypt.then((dummy) => bcrypt.compare(password, dummy)),
    ]);
    return {
      valid,
      needsRehash:
        valid && stored !== undefined && this.hasher.needsRehash(stored),
    };
  }
}
