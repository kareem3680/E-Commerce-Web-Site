import request from 'supertest';
import { createTestApp, type TestApp } from '../support/test-app.js';

const ID = '0123456789abcdef01234567';

/** Every route the legacy Express app mounted (src/legacy/routes, before its removal). */
const LEGACY_ROUTES: readonly [string, string][] = [
  ['post', '/auth/logIn'],
  ['post', '/auth/signUp'],
  ['post', '/auth/signUp-google'],
  ['post', '/auth/verify-2FA'],
  ['post', '/auth/resend-2FA'],
  ['post', '/forgetPassword/sendResetCode'],
  ['post', '/forgetPassword/verifyResetCode'],
  ['put', '/forgetPassword/resetPassword'],
  ['get', '/users/getMyData'],
  ['put', '/users/updateMyData'],
  ['put', '/users/updateMyPassword'],
  ['delete', '/users/deactivateMyUser'],
  ['put', '/admin/changePassword'],
  ['get', '/admin'],
  ['post', '/admin'],
  ['get', `/admin/${ID}`],
  ['put', `/admin/${ID}`],
  ['delete', `/admin/${ID}`],
  ['get', '/categories'],
  ['post', '/categories'],
  ['get', `/categories/${ID}`],
  ['put', `/categories/${ID}`],
  ['delete', `/categories/${ID}`],
  ['get', '/products'],
  ['post', '/products'],
  ['get', `/products/${ID}`],
  ['put', `/products/${ID}`],
  ['delete', `/products/${ID}`],
  ['get', '/reviews'],
  ['post', '/reviews'],
  ['get', `/reviews/${ID}`],
  ['put', `/reviews/${ID}`],
  ['delete', `/reviews/${ID}`],
  ['get', `/products/${ID}/reviews`],
  ['post', `/products/${ID}/reviews`],
  ['get', `/products/${ID}/reviews/${ID}`],
  ['put', `/products/${ID}/reviews/${ID}`],
  ['delete', `/products/${ID}/reviews/${ID}`],
  ['get', '/coupons'],
  ['post', '/coupons'],
  ['get', `/coupons/${ID}`],
  ['put', `/coupons/${ID}`],
  ['delete', `/coupons/${ID}`],
  ['get', '/wishlists'],
  ['post', '/wishlists'],
  ['delete', `/wishlists/${ID}`],
  ['get', '/addresses'],
  ['post', '/addresses'],
  ['delete', `/addresses/${ID}`],
  ['get', '/carts'],
  ['post', '/carts'],
  ['delete', '/carts'],
  ['put', '/carts/applyCoupon'],
  ['put', `/carts/${ID}`],
  ['delete', `/carts/${ID}`],
  ['post', '/orders/webhook-paymob'],
  ['get', '/orders'],
  ['post', `/orders/${ID}`],
  ['get', `/orders/checkout-session/${ID}`],
  ['put', `/orders/${ID}`],
  ['delete', `/orders/${ID}`],
  ['post', '/affiliates/register'],
  ['get', '/affiliates/dashboard'],
  ['get', '/affiliates/commissions'],
  ['get', '/affiliates/orders'],
  ['post', '/affiliates/track-click/ABCDEFGH'],
  ['post', '/affiliates/request-payout'],
  ['get', '/accountants/commission-requests'],
  ['put', `/accountants/commission-requests/${ID}/review`],
  ['put', `/accountants/commission-requests/${ID}/pay`],
  ['get', '/accountants/paid-orders'],
  ['get', '/accountants/affiliate-commissions'],
  ['get', '/settings'],
  ['post', '/settings'],
  ['put', `/settings/${ID}`],
];

describe('Legacy route coverage', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('lists all 75 legacy routes', () => {
    expect(LEGACY_ROUTES).toHaveLength(75);
  });

  it.each(LEGACY_ROUTES)('%s /api/v1%s has a handler', async (method, path) => {
    const agent = request(t.app.getHttpServer());
    const url = `/api/v1${path}`;
    const call =
      method === 'get'
        ? agent.get(url)
        : method === 'post'
          ? agent.post(url)
          : method === 'put'
            ? agent.put(url)
            : agent.delete(url);
    const res = await call.send({});
    expect(String(res.body?.message ?? '')).not.toMatch(
      /^Can not find this route/,
    );
  });
});
