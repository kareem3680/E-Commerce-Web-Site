import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema.js';
import { z } from 'zod';
import { ApiError } from '../../../common/exceptions/api-error.js';

const REQUEST_TIMEOUT_MS = 10_000;
const PAYMENT_KEY_TTL_SECONDS = 3600;

const tokenResponse = z.object({ token: z.string().min(1) });
const orderResponse = z.object({
  id: z.union([z.number(), z.string().min(1)]),
});

export interface BillingData {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  street: string;
  city: string;
  country: string;
  postalCode: string;
}

export interface CheckoutSession {
  paymobOrderId: string;
  iframeUrl: string;
}

/**
 * Paymob Accept: authenticate, register the order, get a payment key, build the iframe
 * URL. Each call has a timeout and none is retried, since registering an order is not
 * idempotent.
 */
@Injectable()
export class PaymobClient {
  private readonly logger = new Logger(PaymobClient.name);

  constructor(private readonly config: ConfigService<Env, true>) {}

  get configured(): boolean {
    return Boolean(
      this.config.get('PAYMOB_API_KEY', { infer: true }) &&
      this.config.get('PAYMOB_INTEGRATION_ID', { infer: true }) &&
      this.config.get('PAYMOB_IFRAME_ID', { infer: true }),
    );
  }

  async createCheckout(
    amountCents: number,
    billing: BillingData,
  ): Promise<CheckoutSession> {
    if (!this.configured) {
      throw new ApiError(
        'Online payment is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const base = this.config.get('PAYMOB_BASE_URL', { infer: true });
    try {
      const { token } = await this.post(
        `${base}/api/auth/tokens`,
        tokenResponse,
        {
          api_key: this.config.get('PAYMOB_API_KEY', { infer: true }),
        },
      );
      const order = await this.post(
        `${base}/api/ecommerce/orders`,
        orderResponse,
        {
          auth_token: token,
          delivery_needed: false,
          amount_cents: String(amountCents),
          currency: 'EGP',
          items: [],
        },
      );
      const paymentKey = await this.post(
        `${base}/api/acceptance/payment_keys`,
        tokenResponse,
        {
          auth_token: token,
          amount_cents: String(amountCents),
          expiration: PAYMENT_KEY_TTL_SECONDS,
          order_id: order.id,
          billing_data: {
            apartment: 'N/A',
            email: billing.email,
            floor: 'N/A',
            first_name: billing.firstName,
            street: billing.street,
            building: 'N/A',
            phone_number: billing.phone,
            shipping_method: 'PKG',
            postal_code: billing.postalCode,
            city: billing.city,
            country: billing.country,
            last_name: billing.lastName,
            state: billing.city,
          },
          currency: 'EGP',
          integration_id: this.config.get('PAYMOB_INTEGRATION_ID', {
            infer: true,
          }),
        },
      );
      const iframeId =
        this.config.get('PAYMOB_IFRAME_ID', { infer: true }) ?? '';
      return {
        paymobOrderId: String(order.id),
        iframeUrl: `${base}/api/acceptance/iframes/${encodeURIComponent(iframeId)}?payment_token=${encodeURIComponent(paymentKey.token)}`,
      };
    } catch (error) {
      this.logger.error('Paymob checkout failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError(
        'Error in payment session',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private async post<T>(
    url: string,
    schema: z.ZodType<T>,
    body: unknown,
  ): Promise<T> {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `Paymob ${new URL(url).pathname} answered ${response.status}`,
      );
    }
    return schema.parse(await response.json());
  }
}
