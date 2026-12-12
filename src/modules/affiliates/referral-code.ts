import { randomInt } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** 8 characters from A–Z and 0–9, as legacy, from a CSPRNG instead of Math.random. */
export function generateReferralCode(): string {
  return Array.from({ length: 8 }, () =>
    ALPHABET.charAt(randomInt(ALPHABET.length)),
  ).join('');
}
