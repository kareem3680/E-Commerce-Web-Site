import { canMoveTo } from './payout-transitions.js';

describe('payout request transitions', () => {
  it('reviews pending requests and pays approved ones only', () => {
    expect(canMoveTo('pending', 'approved')).toBe(true);
    expect(canMoveTo('pending', 'rejected')).toBe(true);
    expect(canMoveTo('approved', 'paid')).toBe(true);
    expect(canMoveTo('pending', 'paid')).toBe(false);
    expect(canMoveTo('rejected', 'paid')).toBe(false);
    expect(canMoveTo('paid', 'approved')).toBe(false);
    expect(canMoveTo('approved', 'rejected')).toBe(false);
  });
});
