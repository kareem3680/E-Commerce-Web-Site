import { z } from 'zod';

/** The parts of a Paymob callback the app reads; everything else passes through unread. */
export const paymobCallback = z.object({
  type: z.string(),
  obj: z
    .object({
      success: z.boolean().optional(),
      amount_cents: z.coerce.number().optional(),
      order: z
        .object({
          id: z.union([z.number(), z.string()]),
          payment_status: z.string().optional(),
          shipping_data: z.record(z.string(), z.unknown()).nullish(),
        })
        .loose()
        .optional(),
    })
    .loose(),
});

export type PaymobCallback = z.infer<typeof paymobCallback>;

/** A successful, paid card transaction: the only event that creates an order. */
export function isPaidTransaction(event: PaymobCallback): boolean {
  return (
    event.type === 'TRANSACTION' &&
    event.obj.success === true &&
    event.obj.order?.payment_status === 'PAID'
  );
}

export function shippingAddressOf(
  event: PaymobCallback,
): Record<string, string> {
  const data = event.obj.order?.shipping_data ?? {};
  const text = (key: string): string => {
    const value = data[key];
    return typeof value === 'string' && value !== '' ? value : 'N/A';
  };
  return {
    details: text('street'),
    phone: text('phone_number'),
    city: text('city'),
    country: text('country'),
    postalCode: text('postal_code'),
  };
}
