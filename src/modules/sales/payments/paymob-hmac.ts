import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The fields Paymob signs in a transaction callback, in its documented order: their
 * values are concatenated and signed with HMAC-SHA512 under the account's HMAC secret.
 */
const SIGNED_FIELDS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

function valueAt(source: unknown, path: string): string {
  let current: unknown = source;
  for (const key of path.split('.')) {
    if (typeof current !== 'object' || current === null) return '';
    current = (current as Record<string, unknown>)[key];
  }
  if (
    typeof current === 'string' ||
    typeof current === 'number' ||
    typeof current === 'boolean'
  ) {
    return String(current);
  }
  return current === undefined || current === null
    ? ''
    : JSON.stringify(current);
}

export function transactionHmac(transaction: unknown, secret: string): string {
  const message = SIGNED_FIELDS.map((field) =>
    valueAt(transaction, field),
  ).join('');
  return createHmac('sha512', secret).update(message).digest('hex');
}

export function isValidTransactionHmac(
  transaction: unknown,
  received: string,
  secret: string,
): boolean {
  const expected = Buffer.from(transactionHmac(transaction, secret), 'hex');
  const actual = Buffer.from(received.toLowerCase(), 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
