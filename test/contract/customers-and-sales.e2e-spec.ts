import request from 'supertest';
import { signUp, userWithRole } from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const MISSING_ID = '0123456789abcdef01234567';

function futureDate(days: number): string {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${mm}/${dd}/${date.getFullYear()}`;
}

describe('Customers and sales contract', () => {
  let t: TestApp;
  let admin: string;
  let customer: string;
  let otherCustomer: string;
  let product: string;
  const http = () => request(t.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    t = await createTestApp();
    admin = (await userWithRole(t, 'sales-admin@example.com', 'admin')).token;
    customer = (await signUp(t, 'shopper@example.com')).token;
    otherCustomer = (await signUp(t, 'shopper2@example.com')).token;

    const category = await http()
      .post('/api/v1/categories')
      .set(bearer(admin))
      .send({ name: 'Books' })
      .expect(201);
    const created = await http()
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({
        title: 'Novel',
        description: 'A long and winding novel',
        quantity: 5,
        price: 50,
        imageCover: 'novel.png',
        category: category.body.data._id,
      })
      .expect(201);
    product = String(created.body.data._id);
  });

  afterAll(async () => {
    await t.close();
  });

  describe('/wishlists', () => {
    it('adds, lists populated products and removes', async () => {
      const added = await http()
        .post('/api/v1/wishlists')
        .set(bearer(customer))
        .send({ productId: product })
        .expect(200);
      expect(added.body).toEqual({
        status: 'success',
        message: 'Product added successfully to your wishlist',
        data: [product],
      });
      await http()
        .post('/api/v1/wishlists')
        .set(bearer(customer))
        .send({ productId: product })
        .expect(200)
        .expect((res) => expect(res.body.data).toEqual([product]));

      const list = await http()
        .get('/api/v1/wishlists')
        .set(bearer(customer))
        .expect(200);
      expect(list.body).toMatchObject({ status: 'success', results: 1 });
      expect(list.body.data[0]).toMatchObject({
        title: 'Novel',
        category: { name: 'Books' },
      });

      const other = await http()
        .get('/api/v1/wishlists')
        .set(bearer(otherCustomer))
        .expect(200);
      expect(other.body.results).toBe(0);

      const removed = await http()
        .delete(`/api/v1/wishlists/${product}`)
        .set(bearer(customer))
        .expect(200);
      expect(removed.body.data).toEqual([]);
    });

    it('404 for an unknown product, 403 for non-customers', async () => {
      const res = await http()
        .post('/api/v1/wishlists')
        .set(bearer(customer))
        .send({ productId: MISSING_ID })
        .expect(404);
      expect(res.body.errors[0].msg).toBe('This product not available');
      await http().get('/api/v1/wishlists').set(bearer(admin)).expect(403);
    });
  });

  describe('/addresses', () => {
    const address = {
      alias: 'Home',
      details: '12 Nile Street, Apt 4',
      phone: '01012345678',
      country: 'Egypt',
      city: 'Cairo',
      postalCode: '11511',
    };

    it('adds, lists and removes the caller’s addresses only', async () => {
      const added = await http()
        .post('/api/v1/addresses')
        .set(bearer(customer))
        .send(address)
        .expect(200);
      expect(added.body).toMatchObject({
        status: 'success',
        message: 'Address added successfully',
      });
      const addressId = String(added.body.data[0]._id);

      await http()
        .delete(`/api/v1/addresses/${addressId}`)
        .set(bearer(otherCustomer))
        .expect(404)
        .expect((res) =>
          expect(res.body.errors[0].msg).toBe('No Address found'),
        );

      const list = await http()
        .get('/api/v1/addresses')
        .set(bearer(customer))
        .expect(200);
      expect(list.body.results).toBe(1);

      const removed = await http()
        .delete(`/api/v1/addresses/${addressId}`)
        .set(bearer(customer))
        .expect(200);
      expect(removed.body.data).toEqual([]);
    });

    it('validates with the legacy messages', async () => {
      const res = await http()
        .post('/api/v1/addresses')
        .set(bearer(customer))
        .send({ ...address, alias: 'ab', phone: '123' })
        .expect(400);
      const messages = res.body.errors.map((e: { msg: string }) => e.msg);
      expect(messages).toContain('alias must be at least 3 characters');
      expect(messages).toContain('MobilePhone must be valid');
    });
  });

  describe('/coupons', () => {
    it('is admin-only, including GET /:id', async () => {
      const created = await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'save2030', discount: 10, expire: futureDate(30) })
        .expect(201);
      expect(created.body.data).toMatchObject({
        code: 'SAVE2030',
        discount: 10,
      });
      expect(created.body.data.__v).toBeUndefined();
      const id = String(created.body.data._id);

      await http().get(`/api/v1/coupons/${id}`).expect(401);
      await http()
        .get(`/api/v1/coupons/${id}`)
        .set(bearer(customer))
        .expect(403);
      await http().get(`/api/v1/coupons/${id}`).set(bearer(admin)).expect(200);
    });

    it('validates code, discount and expiry', async () => {
      const duplicate = await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'DUPLI123', discount: 5, expire: futureDate(5) })
        .expect(201)
        .then(() =>
          http()
            .post('/api/v1/coupons')
            .set(bearer(admin))
            .send({ code: 'dupli123', discount: 5, expire: futureDate(5) })
            .expect(400),
        );
      expect(duplicate.body.errors[0].msg).toBe('code already exists');

      const past = await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'OLDCODE1', discount: 5, expire: '01/01/2020' })
        .expect(400);
      expect(past.body.errors[0].msg).toBe('expire must be a future date');

      const format = await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'BADDATE1', discount: 5, expire: '2030-01-01' })
        .expect(400);
      expect(format.body.errors[0].msg).toBe(
        'expire must be a valid date in the format MM/DD/YYYY',
      );

      await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'SHORT', discount: 500, expire: futureDate(5) })
        .expect(400);
    });

    it('updates and deletes', async () => {
      const created = await http()
        .post('/api/v1/coupons')
        .set(bearer(admin))
        .send({ code: 'UPDATE12', discount: 5, expire: futureDate(5) })
        .expect(201);
      const id = String(created.body.data._id);
      const updated = await http()
        .put(`/api/v1/coupons/${id}`)
        .set(bearer(admin))
        .send({ discount: 25 })
        .expect(200);
      expect(updated.body.data.discount).toBe(25);
      await http()
        .delete(`/api/v1/coupons/${id}`)
        .set(bearer(admin))
        .expect(202, { msg: 'document Deleted Successfully' });
    });
  });

  describe('/settings', () => {
    it('admin creates, lists and updates settings', async () => {
      await http()
        .post('/api/v1/settings')
        .set(bearer(customer))
        .send({ key: 'taxes', value: 14 })
        .expect(403);

      const created = await http()
        .post('/api/v1/settings')
        .set(bearer(admin))
        .send({ key: 'taxes', value: 14 })
        .expect(201);
      expect(created.body.setting).toMatchObject({ key: 'taxes', value: 14 });
      const id = String(created.body.setting._id);

      await http()
        .post('/api/v1/settings')
        .set(bearer(admin))
        .send({ key: 'taxes', value: 10 })
        .expect(409);

      const list = await http()
        .get('/api/v1/settings')
        .set(bearer(admin))
        .expect(200);
      expect(list.body.status).toBe('success');
      expect(list.body.data).toHaveLength(1);

      const updated = await http()
        .put(`/api/v1/settings/${id}`)
        .set(bearer(admin))
        .send({ value: 10, key: 'renamed' })
        .expect(200);
      expect(updated.body).toMatchObject({
        message: 'Setting updated successfully!',
        setting: { key: 'taxes', value: 10 },
      });

      await http()
        .put(`/api/v1/settings/${MISSING_ID}`)
        .set(bearer(admin))
        .send({ value: 1 })
        .expect(404);
    });
  });
});
