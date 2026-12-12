import { cartPriceOf, orderTotals } from './order-totals.js';

describe('order totals', () => {
  it('prices from the coupon price when there is one', () => {
    expect(cartPriceOf({ totalPrice: 300, totalPriceAfterDiscount: 270 })).toBe(
      270,
    );
    expect(cartPriceOf({ totalPrice: 300 })).toBe(300);
  });

  it('adds percentage taxes and flat shipping', () => {
    expect(orderTotals(215, 14, 50)).toEqual({
      cartPrice: 215,
      taxes: 30.1,
      shipping: 50,
      totalOrderPrice: 295.1,
    });
    expect(orderTotals(215, 14, 50, { roundTaxes: true }).totalOrderPrice).toBe(
      295,
    );
  });
});
