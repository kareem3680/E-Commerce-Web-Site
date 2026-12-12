import { cartTotal, discountedTotal } from './cart-pricing.js';

describe('cart pricing', () => {
  it('sums price × quantity and rounds up to a multiple of 5', () => {
    expect(cartTotal([])).toBe(0);
    expect(
      cartTotal([
        { price: 101, quantity: 2 },
        { price: 10, quantity: 1 },
      ]),
    ).toBe(215);
    expect(cartTotal([{ price: 100, quantity: 3 }])).toBe(300);
  });

  it('applies a coupon percentage and rounds up to a multiple of 5', () => {
    expect(discountedTotal(300, 10)).toBe(270);
    expect(discountedTotal(215, 15)).toBe(185);
    expect(discountedTotal(100, 100)).toBe(0);
  });
});
