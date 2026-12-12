/** Legacy rounding: every cart amount is rounded up to a multiple of 5. */
const roundUpTo5 = (value: number): number => Math.ceil(value / 5) * 5;

export function cartTotal(
  items: readonly { price: number; quantity: number }[],
): number {
  return roundUpTo5(
    items.reduce((sum, item) => sum + item.price * item.quantity, 0),
  );
}

export function discountedTotal(
  total: number,
  discountPercentage: number,
): number {
  return roundUpTo5(total * (1 - discountPercentage / 100));
}
