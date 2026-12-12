import { createHmac } from 'node:crypto';
import { isValidTransactionHmac, transactionHmac } from './paymob-hmac.js';

const transaction = {
  amount_cents: 29500,
  created_at: '2026-01-01T10:00:00.000000',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  id: 192036465,
  integration_id: 4097558,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  order: { id: 217503754 },
  owner: 1,
  pending: false,
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
  success: true,
};

describe('Paymob transaction HMAC', () => {
  it('signs the documented fields concatenated in order', () => {
    const message =
      '295002026-01-01T10:00:00.000000EGPfalsefalse1920364654097558truefalsefalsefalsetruefalse2175037541false2346MasterCardcardtrue';
    const expected = createHmac('sha512', 'secret')
      .update(message)
      .digest('hex');
    expect(transactionHmac(transaction, 'secret')).toBe(expected);
  });

  it('accepts the right signature in any hex case and rejects others', () => {
    const hmac = transactionHmac(transaction, 'secret');
    expect(isValidTransactionHmac(transaction, hmac, 'secret')).toBe(true);
    expect(
      isValidTransactionHmac(transaction, hmac.toUpperCase(), 'secret'),
    ).toBe(true);
    expect(isValidTransactionHmac(transaction, hmac, 'other')).toBe(false);
    expect(
      isValidTransactionHmac(
        { ...transaction, amount_cents: 1 },
        hmac,
        'secret',
      ),
    ).toBe(false);
    expect(isValidTransactionHmac(transaction, 'not-hex', 'secret')).toBe(
      false,
    );
  });
});
