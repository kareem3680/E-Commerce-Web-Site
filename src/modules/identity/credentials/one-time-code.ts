import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/** A 6-digit code from a CSPRNG (the legacy reset code used `Math.random()`). */
export function generateCode(): string {
  return String(randomInt(100_000, 1_000_000));
}

export function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function codeMatches(
  code: string,
  storedHash: string | undefined,
): boolean {
  if (!storedHash) return false;
  const actual = Buffer.from(hashCode(code), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export const MAX_CODE_ATTEMPTS = 5;
