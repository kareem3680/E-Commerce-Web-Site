import { priceAfterDiscount, roundPrice } from './pricing.js';

describe('pricing', () => {
  it('rounds prices up to a multiple of 5', () => {
    expect(roundPrice(101)).toBe(105);
    expect(roundPrice(105)).toBe(105);
    expect(roundPrice(0.5)).toBe(5);
  });

  it('derives the discounted price, rounded up', () => {
    expect(priceAfterDiscount(105, 0)).toBe(105);
    expect(priceAfterDiscount(105, 10)).toBe(95);
    expect(priceAfterDiscount(99, 33)).toBe(67);
    expect(priceAfterDiscount(100, 100)).toBe(0);
  });
});
