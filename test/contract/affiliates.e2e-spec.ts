import { Types } from 'mongoose';
import request from 'supertest';
import { db, signUp, userWithRole } from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

describe('Affiliates and accountants contract', () => {
  let t: TestApp;
  let accountant: { id: string; token: string };
  let customer: string;
  const http = () => request(t.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    t = await createTestApp();
    accountant = await userWithRole(t, 'accounts@example.com', 'accountant');
    customer = (await signUp(t, 'plain@example.com')).token;
  });

  afterAll(async () => {
    await t.close();
  });

  describe('/affiliates', () => {
    let affiliateToken: string;
    let referralCode: string;

    it('registers a customer as an affiliate once, changing the role', async () => {
      const { id, token } = await signUp(t, 'promoter@example.com', 'Promoter');
      const res = await http()
        .post('/api/v1/affiliates/register')
        .set(bearer(token))
        .expect(201);
      expect(res.body.message).toBe('Affiliate account created');
      expect(res.body.referralCode).toMatch(/^[A-Z0-9]{8}$/);
      referralCode = String(res.body.referralCode);

      const user = await db(t)
        .collection('users')
        .findOne({ _id: new Types.ObjectId(id) });
      expect(user?.role).toBe('affiliate');

      affiliateToken = token;
      await http()
        .post('/api/v1/affiliates/register')
        .set(bearer(affiliateToken))
        .expect(400, {
          status: 'fail',
          message: 'You are already an affiliate',
        });
    });

    it('tracks clicks publicly and atomically', async () => {
      await Promise.all(
        Array.from({ length: 5 }, () =>
          http()
            .post(`/api/v1/affiliates/track-click/${referralCode}`)
            .expect(200, {
              message: 'Click tracked',
            }),
        ),
      );
      await http()
        .post('/api/v1/affiliates/track-click/NOPE0000')
        .expect(404, { status: 'fail', message: 'Invalid referral code' });

      const dashboard = await http()
        .get('/api/v1/affiliates/dashboard')
        .set(bearer(affiliateToken))
        .expect(200);
      expect(dashboard.body).toEqual({
        referralCode,
        totalClicks: 5,
        totalConversions: 0,
        totalCommission: 0,
        recentCommissions: [],
      });
    });

    it('lists commissions and their orders', async () => {
      const order = await db(t).collection('orders').insertOne({
        items: [],
        totalOrderPrice: 300,
        isPaid: true,
        status: 'Approved',
        paymentMethod: 'Paymob',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await db(t)
        .collection<{
          referralCode: string;
          totalCommission: number;
          commissions: {
            _id: Types.ObjectId;
            order: Types.ObjectId;
            amount: number;
            createdAt: Date;
          }[];
        }>('affiliates')
        .updateOne(
          { referralCode },
          {
            $set: { totalCommission: 30 },
            $push: {
              commissions: {
                _id: new Types.ObjectId(),
                order: order.insertedId,
                amount: 30,
                createdAt: new Date(),
              },
            },
          },
        );

      const commissions = await http()
        .get('/api/v1/affiliates/commissions')
        .set(bearer(affiliateToken))
        .expect(200);
      expect(commissions.body.commissions[0]).toMatchObject({
        amount: 30,
        order: { totalOrderPrice: 300, status: 'Approved' },
      });

      const orders = await http()
        .get('/api/v1/affiliates/orders')
        .set(bearer(affiliateToken))
        .expect(200);
      expect(orders.body.orders).toHaveLength(1);
    });

    it('refuses a payout below 50 and accepts one above', async () => {
      await http()
        .post('/api/v1/affiliates/request-payout')
        .set(bearer(affiliateToken))
        .expect(400, {
          status: 'fail',
          message: 'affiliate amount must more 50',
        });
      await db(t)
        .collection('affiliates')
        .updateOne({ referralCode }, { $set: { totalCommission: 75 } });
      await http()
        .post('/api/v1/affiliates/request-payout')
        .set(bearer(affiliateToken))
        .expect(200, { message: 'Payout request submitted' });
    });

    it('is closed to other roles', async () => {
      await http()
        .get('/api/v1/affiliates/dashboard')
        .set(bearer(customer))
        .expect(403);
      await http()
        .post('/api/v1/affiliates/register')
        .set(bearer(accountant.token))
        .expect(403);
    });
  });

  describe('/accountants', () => {
    async function seedRequest(status = 'pending'): Promise<string> {
      const affiliate = await db(t).collection('affiliates').findOne({});
      const res = await db(t).collection('commissionpayoutrequests').insertOne({
        affiliate: affiliate?._id,
        amount: 75,
        status,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      return String(res.insertedId);
    }

    it('lists requests with the affiliate user', async () => {
      await seedRequest();
      const res = await http()
        .get('/api/v1/accountants/commission-requests')
        .set(bearer(accountant.token))
        .expect(200);
      expect(res.body.requests[0].affiliate.user).toMatchObject({
        name: 'Promoter',
        email: 'promoter@example.com',
      });
    });

    it('reviews pending requests, pays approved ones, and refuses other transitions', async () => {
      const id = await seedRequest();
      const auth = bearer(accountant.token);

      await http()
        .put(`/api/v1/accountants/commission-requests/${id}/review`)
        .set(auth)
        .send({ action: 'paid' })
        .expect(400, { status: 'fail', message: 'Invalid action' });
      await http()
        .put(`/api/v1/accountants/commission-requests/${id}/pay`)
        .set(auth)
        .expect(409);

      const approved = await http()
        .put(`/api/v1/accountants/commission-requests/${id}/review`)
        .set(auth)
        .send({ action: 'approved', notes: 'ok' })
        .expect(200);
      expect(approved.body).toMatchObject({
        message: 'Request approved',
        request: { status: 'approved', notes: 'ok', reviewedBy: accountant.id },
      });

      await http()
        .put(`/api/v1/accountants/commission-requests/${id}/review`)
        .set(auth)
        .send({ action: 'rejected' })
        .expect(409);
      const paid = await http()
        .put(`/api/v1/accountants/commission-requests/${id}/pay`)
        .set(auth)
        .expect(200);
      expect(paid.body).toMatchObject({
        message: 'Marked as paid',
        request: { status: 'paid' },
      });

      const rejected = await seedRequest();
      await http()
        .put(`/api/v1/accountants/commission-requests/${rejected}/review`)
        .set(auth)
        .send({ action: 'rejected' })
        .expect(200);
      await http()
        .put(`/api/v1/accountants/commission-requests/${rejected}/pay`)
        .set(auth)
        .expect(409);

      await http()
        .put(
          '/api/v1/accountants/commission-requests/0123456789abcdef01234567/pay',
        )
        .set(auth)
        .expect(404, { status: 'fail', message: 'Request not found' });
    });

    it('reports paid orders and affiliate commissions', async () => {
      await db(t).collection('orders').insertOne({
        items: [],
        totalOrderPrice: 100,
        isPaid: false,
        status: 'pending',
        paymentMethod: 'cash on delivery',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const paid = await http()
        .get('/api/v1/accountants/paid-orders')
        .set(bearer(accountant.token))
        .expect(200);
      expect(paid.body).toMatchObject({ totalRevenue: 300, count: 1 });

      const report = await http()
        .get('/api/v1/accountants/affiliate-commissions')
        .set(bearer(accountant.token))
        .expect(200);
      expect(report.body.report).toEqual([
        expect.objectContaining({
          name: 'Promoter',
          email: 'promoter@example.com',
          totalCommission: 75,
        }),
      ]);
    });

    it('is accountant-only', async () => {
      await http()
        .get('/api/v1/accountants/paid-orders')
        .set(bearer(customer))
        .expect(403);
      const admin = await userWithRole(t, 'boss@example.com', 'admin');
      await http()
        .get('/api/v1/accountants/paid-orders')
        .set(bearer(admin.token))
        .expect(403);
    });
  });
});
