/** Prices are stored rounded up to a multiple of 5 (legacy validator sanitizer). */
export function roundPrice(value: number): number {
  return Math.ceil(value / 5) * 5;
}

/** The legacy pre-save hook: always derived from price and discount, rounded up. */
export function priceAfterDiscount(
  price: number,
  discountPercentage: number,
): number {
  return Math.ceil(price * (1 - discountPercentage / 100));
}
