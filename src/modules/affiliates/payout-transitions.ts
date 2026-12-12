import type { PayoutStatus } from './entities/commission-payout-request.schema.js';

/** Legacy allowed any status change, e.g. rejected → paid (D-16). */
const ALLOWED: Readonly<Record<PayoutStatus, readonly PayoutStatus[]>> = {
  pending: ['approved', 'rejected'],
  approved: ['paid'],
  rejected: [],
  paid: [],
};

export function canMoveTo(from: PayoutStatus, to: PayoutStatus): boolean {
  return ALLOWED[from].includes(to);
}
