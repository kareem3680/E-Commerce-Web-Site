export interface OrderTotals {
  cartPrice: number;
  taxes: number;
  shipping: number;
  totalOrderPrice: number;
}

/** The amount the order is priced from: the coupon price when one was applied. */
export function cartPriceOf(cart: {
  totalPrice?: number;
  totalPriceAfterDiscount?: number;
}): number {
  return cart.totalPriceAfterDiscount || cart.totalPrice || 0;
}

/**
 * Legacy pricing: `taxRate` is a percentage of the cart price, `shipping` a flat amount.
 * The cash order kept taxes unrounded; the card checkout rounded them (`roundTaxes`).
 */
export function orderTotals(
  cartPrice: number,
  taxRate: number,
  shipping: number,
  options: { roundTaxes?: boolean } = {},
): OrderTotals {
  const exactTaxes = (cartPrice * taxRate) / 100;
  const taxes = options.roundTaxes ? Math.round(exactTaxes) : exactTaxes;
  return {
    cartPrice,
    taxes,
    shipping,
    totalOrderPrice: cartPrice + taxes + shipping,
  };
}
