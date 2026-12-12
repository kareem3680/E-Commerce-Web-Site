import { Types } from 'mongoose';
import request from 'supertest';
import { PaymobClient } from '../../src/modules/sales/payments/paymob.client.js';
import { transactionHmac } from '../../src/modules/sales/payments/paymob-hmac.js';
import { db, signUp, userWithRole } from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const HMAC_SECRET = 'test-hmac-secret';

function futureDate(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${mm}/${dd}/${date.getFullYear()}`;
}

function paidTransaction(paymobOrderId: string, amountCents: number) {
  return {
    amount_cents: amountCents,
    created_at: '2026-12-12T10:00:00.000000',
    currency: 'EGP',
    error_occured: false,
    has_parent_transaction: false,
    id: 1001,
    integration_id: 1,
    is_3d_secure: true,
    is_auth: false,
    is_capture: false,
    is_refunded: false,
    is_standalone_payment: true,
    is_voided: false,
    order: {
      id: Number(paymobOrderId),
      payment_status: 'PAID',
      shipping_data: {
        street: 'Tahrir St',
        city: 'Cairo',
        phone_number: '+201000000001',
      },
    },
    owner: 1,
    pending: false,
    source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
    success: true,
  };
}

describe('Carts and orders contract', () => {
  let t: TestApp;
  let admin: string;
  let accountant: string;
  let alice: { id: string; token: string };
  let bob: { id: string; token: string };
  let productA: string;
  let productB: string;
  let nextPaymobOrder = 5000;
  const http = () => request(t.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function addToCart(token: string, productId: string, color?: string) {
    return http()
      .post('/api/v1/carts')
      .set(bearer(token))
      .send({ productId, color })
      .expect(200);
  }

  async function stockOf(productId: string) {
    const res = await http().get(`/api/v1/products/${productId}`).expect(200);
    return { quantity: res.body.data.quantity, sold: res.body.data.sold };
  }

  beforeAll(async () => {
    t = await createTestApp((builder) =>
      builder.overrideProvider(PaymobClient).useValue({
        configured: true,
        createCheckout: async () => ({
          paymobOrderId: String(nextPaymobOrder++),
          iframeUrl: 'https://paymob.test/iframe?payment_token=abc',
        }),
      }),
    );
    admin = (await userWithRole(t, 'orders-admin@example.com', 'admin')).token;
    accountant = (await userWithRole(t, 'accountant@example.com', 'accountant'))
      .token;
    alice = await signUp(t, 'alice@example.com', 'Alice Smith');
    bob = await signUp(t, 'bob@example.com', 'Bob Jones');

    const category = await http()
      .post('/api/v1/categories')
      .set(bearer(admin))
      .send({ name: 'Gadgets' })
      .expect(201);
    const make = async (title: string, price: number) => {
      const res = await http()
        .post('/api/v1/products')
        .set(bearer(admin))
        .send({
          title,
          description: `${title} description text`,
          quantity: 20,
          price,
          imageCover: 'img.png',
          category: category.body.data._id,
        })
        .expect(201);
      return String(res.body.data._id);
    };
    productA = await make('Gadget A', 101);
    productB = await make('Gadget B', 10);

    for (const [key, value] of [
      ['taxes', 14],
      ['shipping', 50],
    ] as const) {
      await http()
        .post('/api/v1/settings')
        .set(bearer(admin))
        .send({ key, value })
        .expect(201);
    }
    await http()
      .post('/api/v1/coupons')
      .set(bearer(admin))
      .send({ code: 'TENOFF10', discount: 10, expire: futureDate(10) })
      .expect(201);
  });

  afterAll(async () => {
    await t.close();
  });

  describe('/carts', () => {
    it('adds items, merges the same product and color, and rounds the total', async () => {
      await addToCart(alice.token, productA, 'red');
      const merged = await addToCart(alice.token, productA, 'red');
      expect(merged.body.data.cartItems).toHaveLength(1);
      expect(merged.body.data.cartItems[0]).toMatchObject({
        quantity: 2,
        price: 105,
        color: 'red',
      });

      const res = await addToCart(alice.token, productB, 'blue');
      expect(res.body).toMatchObject({
        status: 'success',
        results: 2,
        message: 'Product added to cart',
      });
      expect(res.body.data.totalPrice).toBe(220);
      expect(res.body.data.__v).toBeUndefined();
    });

    it('applies a coupon only with a valid code; any change clears it', async () => {
      await http()
        .put('/api/v1/carts/applyCoupon')
        .set(bearer(alice.token))
        .send({})
        .expect(400);
      await http()
        .put('/api/v1/carts/applyCoupon')
        .set(bearer(alice.token))
        .send({ code: 'NOPENOPE' })
        .expect(400, {
          status: 'fail',
          message: 'Invalid or expired coupon code',
        });

      const applied = await http()
        .put('/api/v1/carts/applyCoupon')
        .set(bearer(alice.token))
        .send({ code: 'tenoff10' })
        .expect(200);
      expect(applied.body.data.totalPriceAfterDiscount).toBe(200);

      const item = applied.body.data.cartItems[1]._id;
      await http()
        .put(`/api/v1/carts/${item}`)
        .set(bearer(alice.token))
        .send({ quantity: 0 })
        .expect(400);
      const updated = await http()
        .put(`/api/v1/carts/${item}`)
        .set(bearer(alice.token))
        .send({ quantity: 3 })
        .expect(200);
      expect(updated.body.data.totalPrice).toBe(240);
      expect(updated.body.data.totalPriceAfterDiscount).toBeUndefined();
    });

    it('removes items, clears, and 404s without a cart', async () => {
      await addToCart(bob.token, productB);
      const cart = await http()
        .get('/api/v1/carts')
        .set(bearer(bob.token))
        .expect(200);
      const item = cart.body.data.cartItems[0]._id;
      const removed = await http()
        .delete(`/api/v1/carts/${item}`)
        .set(bearer(bob.token))
        .expect(200);
      expect(removed.body.data.cartItems).toEqual([]);
      expect(removed.body.data.totalPrice).toBe(0);

      await http().delete('/api/v1/carts').set(bearer(bob.token)).expect(202, {
        status: 'success',
        message: 'cart cleared successfully',
      });
      await http().get('/api/v1/carts').set(bearer(bob.token)).expect(404, {
        status: 'fail',
        message: 'No cart found for this user',
      });
    });
  });

  describe('cash orders', () => {
    it('orders only the caller’s own cart', async () => {
      const cart = await http()
        .get('/api/v1/carts')
        .set(bearer(alice.token))
        .expect(200);
      await http()
        .post(`/api/v1/orders/${cart.body.data._id}`)
        .set(bearer(bob.token))
        .expect(404);
    });

    it('creates the order, moves stock and removes the cart in one transaction', async () => {
      const before = await stockOf(productA);
      const cart = await http()
        .get('/api/v1/carts')
        .set(bearer(alice.token))
        .expect(200);
      const cartId = cart.body.data._id;

      const res = await http()
        .post(`/api/v1/orders/${cartId}`)
        .set(bearer(alice.token))
        .expect(201);
      expect(res.body.message).toBe('Order complete');
      expect(res.body.data).toMatchObject({
        cartPrice: 240,
        taxes: 33.6,
        shipping: 50,
        totalOrderPrice: 323.6,
        paymentMethod: 'cash on delivery',
        status: 'pending',
        isPaid: false,
        customer: { name: 'Alice Smith', email: 'alice@example.com' },
      });
      expect(res.body.data.items[0].product).toMatchObject({
        title: 'Gadget A',
        imageCover: 'img.png',
      });

      expect(await stockOf(productA)).toEqual({
        quantity: before.quantity - 2,
        sold: before.sold + 2,
      });
      await http().get('/api/v1/carts').set(bearer(alice.token)).expect(404);
      await http()
        .post(`/api/v1/orders/${cartId}`)
        .set(bearer(alice.token))
        .expect(404);
    });

    it('rejects an empty cart', async () => {
      await addToCart(bob.token, productB);
      const cart = await http()
        .get('/api/v1/carts')
        .set(bearer(bob.token))
        .expect(200);
      await http()
        .delete(`/api/v1/carts/${cart.body.data.cartItems[0]._id}`)
        .set(bearer(bob.token))
        .expect(200);
      await http()
        .post(`/api/v1/orders/${cart.body.data._id}`)
        .set(bearer(bob.token))
        .expect(400, { status: 'fail', message: 'Cart is empty' });
      await http().delete('/api/v1/carts').set(bearer(bob.token)).expect(202);
    });
  });

  describe('online payment', () => {
    it('checkout returns the iframe URL and links the Paymob order to the cart', async () => {
      await addToCart(bob.token, productB);
      const cart = await http()
        .get('/api/v1/carts')
        .set(bearer(bob.token))
        .expect(200);
      const res = await http()
        .get(`/api/v1/orders/checkout-session/${cart.body.data._id}`)
        .set(bearer(bob.token))
        .expect(200);
      expect(res.body).toEqual({
        message: 'success',
        data: { iframeURL: 'https://paymob.test/iframe?payment_token=abc' },
      });
      const stored = await db(t)
        .collection('carts')
        .findOne({ _id: new Types.ObjectId(String(cart.body.data._id)) });
      expect(stored?.paymobOrderId).toBe('5000');
    });

    it('rejects unsigned and mis-signed callbacks', async () => {
      const obj = paidTransaction('5000', 6700);
      await http()
        .post('/api/v1/orders/webhook-paymob')
        .send({ type: 'TRANSACTION', obj })
        .expect(401);
      await http()
        .post('/api/v1/orders/webhook-paymob?hmac=deadbeef')
        .send({ type: 'TRANSACTION', obj })
        .expect(401);
      const forged = transactionHmac({ ...obj, amount_cents: 1 }, HMAC_SECRET);
      await http()
        .post(`/api/v1/orders/webhook-paymob?hmac=${forged}`)
        .send({ type: 'TRANSACTION', obj })
        .expect(401);
      expect(
        await db(t)
          .collection('orders')
          .countDocuments({ paymobOrderId: '5000' }),
      ).toBe(0);
    });

    it('a signed paid callback creates one paid order for the cart owner, once', async () => {
      const obj = paidTransaction('5000', 6700);
      const hmac = transactionHmac(obj, HMAC_SECRET);
      for (let i = 0; i < 2; i++) {
        const res = await http()
          .post(`/api/v1/orders/webhook-paymob?hmac=${hmac}`)
          .send({ type: 'TRANSACTION', obj })
          .expect(200);
        expect(res.text).toBe('Received');
      }
      const orders = await db(t)
        .collection('orders')
        .find({ paymobOrderId: '5000' })
        .toArray();
      expect(orders).toHaveLength(1);
      expect(orders[0]).toMatchObject({
        isPaid: true,
        status: 'Approved',
        paymentMethod: 'Paymob',
        totalOrderPrice: 67,
        shippingAddress: {
          details: 'Tahrir St',
          city: 'Cairo',
          country: 'N/A',
        },
      });
      expect(String(orders[0]?.customer)).toBe(bob.id);
      await http().get('/api/v1/carts').set(bearer(bob.token)).expect(404);
    });

    it('ignores unpaid and non-transaction events', async () => {
      const obj = { ...paidTransaction('7777', 100), success: false };
      await http()
        .post(
          `/api/v1/orders/webhook-paymob?hmac=${transactionHmac(obj, HMAC_SECRET)}`,
        )
        .send({ type: 'TRANSACTION', obj })
        .expect(200);
      expect(
        await db(t)
          .collection('orders')
          .countDocuments({ paymobOrderId: '7777' }),
      ).toBe(0);
    });

    it('two carts without a Paymob order can coexist (D-18)', async () => {
      await addToCart(alice.token, productB);
      await addToCart(bob.token, productB);
      expect(
        await db(t)
          .collection('carts')
          .countDocuments({ paymobOrderId: { $exists: false } }),
      ).toBe(2);
    });
  });

  describe('/orders listing and administration', () => {
    it('customers see their own orders; admins and accountants see all', async () => {
      const own = await http()
        .get('/api/v1/orders')
        .set(bearer(alice.token))
        .expect(200);
      expect(own.body.results).toBe(1);
      expect(own.body.data[0].customer.email).toBe('alice@example.com');

      const spoofed = await http()
        .get(`/api/v1/orders?customer=${bob.id}`)
        .set(bearer(alice.token))
        .expect(200);
      expect(spoofed.body.results).toBe(1);
      expect(spoofed.body.data[0].customer.email).toBe('alice@example.com');

      for (const token of [admin, accountant]) {
        const all = await http()
          .get('/api/v1/orders')
          .set(bearer(token))
          .expect(200);
        expect(all.body.results).toBe(2);
      }
    });

    it('admin updates status and payment, and deletes', async () => {
      const list = await http()
        .get('/api/v1/orders?paymentMethod=cash%20on%20delivery')
        .set(bearer(admin))
        .expect(200);
      const id = list.body.data[0]._id;

      await http()
        .put(`/api/v1/orders/${id}`)
        .set(bearer(alice.token))
        .send({ status: 'delivered' })
        .expect(403);
      await http()
        .put(`/api/v1/orders/${id}`)
        .set(bearer(admin))
        .send({ status: 'shipped' })
        .expect(400);

      const res = await http()
        .put(`/api/v1/orders/${id}`)
        .set(bearer(admin))
        .send({ status: 'delivered', isPaid: true })
        .expect(200);
      expect(res.body.message).toBe('Order updated successfully');
      expect(res.body.data).toMatchObject({
        status: 'delivered',
        isPaid: true,
      });
      expect(res.body.data.deliveredAt).toBeDefined();
      expect(res.body.data.paidAt).toBeDefined();

      await http()
        .put('/api/v1/orders/0123456789abcdef01234567')
        .set(bearer(admin))
        .send({ status: 'cancelled' })
        .expect(404, {
          status: 'fail',
          message: 'No order found with this ID',
        });

      await http()
        .delete(`/api/v1/orders/${id}`)
        .set(bearer(admin))
        .expect(202, { msg: 'document Deleted Successfully' });
    });
  });
});
