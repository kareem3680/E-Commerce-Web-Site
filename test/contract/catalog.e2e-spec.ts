import request from 'supertest';
import { signUp, userWithRole } from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

describe('Catalog contract', () => {
  let t: TestApp;
  let admin: string;
  let customer: string;
  let otherCustomer: string;
  const http = () => request(t.app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function createCategory(name: string): Promise<string> {
    const res = await http()
      .post('/api/v1/categories')
      .set(bearer(admin))
      .send({ name })
      .expect(201);
    return String(res.body.data._id);
  }

  async function createProduct(
    category: string,
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const res = await http()
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({
        title: 'Phone X',
        description: 'A very good phone',
        quantity: 10,
        price: 101,
        imageCover: 'cover.png',
        category,
        ...overrides,
      })
      .expect(201);
    return String(res.body.data._id);
  }

  beforeAll(async () => {
    t = await createTestApp();
    admin = (await userWithRole(t, 'catalog-admin@example.com', 'admin')).token;
    customer = (await signUp(t, 'reviewer@example.com', 'Reviewer')).token;
    otherCustomer = (await signUp(t, 'other@example.com', 'Other')).token;
  });

  afterAll(async () => {
    await t.close();
  });

  describe('/categories', () => {
    it('is public to read and admin-only to write', async () => {
      await http()
        .post('/api/v1/categories')
        .send({ name: 'Nope' })
        .expect(401);
      await http()
        .post('/api/v1/categories')
        .set(bearer(customer))
        .send({ name: 'Nope' })
        .expect(403);

      const id = await createCategory('Mobile Phones');
      const one = await http().get(`/api/v1/categories/${id}`).expect(200);
      expect(one.body.data).toMatchObject({
        name: 'Mobile Phones',
        slug: 'mobile-phones',
      });
      expect(one.body.data.__v).toBeUndefined();

      const list = await http()
        .get('/api/v1/categories?keyword=mobile')
        .expect(200);
      expect(list.body.results).toBe(1);
      expect(list.body.paginationResult).toEqual({
        currentPage: 1,
        limit: 10,
        numberOfPages: 1,
      });
    });

    it('validates, conflicts on duplicate names, updates and deletes', async () => {
      const short = await http()
        .post('/api/v1/categories')
        .set(bearer(admin))
        .send({ name: 'ab' })
        .expect(400);
      expect(short.body.errors[0].msg).toBe(
        'Category name must be at least 3 characters',
      );

      const id = await createCategory('Laptops');
      await http()
        .post('/api/v1/categories')
        .set(bearer(admin))
        .send({ name: 'Laptops' })
        .expect(409);

      const updated = await http()
        .put(`/api/v1/categories/${id}`)
        .set(bearer(admin))
        .send({ name: 'Gaming Laptops' })
        .expect(200);
      expect(updated.body.data.slug).toBe('gaming-laptops');

      await http()
        .get('/api/v1/categories/bad-id')
        .expect(400)
        .expect((res) => {
          expect(res.body.errors[0]).toMatchObject({
            msg: 'Invalid Category Id Format',
            location: 'params',
          });
        });

      await http()
        .delete(`/api/v1/categories/${id}`)
        .set(bearer(admin))
        .expect(202, { msg: 'document Deleted Successfully' });
      await http().get(`/api/v1/categories/${id}`).expect(404);
    });
  });

  describe('/products', () => {
    it('rounds the price up to a multiple of 5 and derives the discounted price', async () => {
      const category = await createCategory('Tablets');
      const id = await createProduct(category, { discountPercentage: 10 });
      const res = await http().get(`/api/v1/products/${id}`).expect(200);
      expect(res.body.data).toMatchObject({
        price: 105,
        discountPercentage: 10,
        priceAfterDiscount: 95,
        slug: 'phone-x',
        category: { name: 'Tablets' },
        reviews: [],
        id,
      });

      const updated = await http()
        .put(`/api/v1/products/${id}`)
        .set(bearer(admin))
        .send({ price: 201 })
        .expect(200);
      expect(updated.body.data).toMatchObject({
        price: 205,
        priceAfterDiscount: 185,
      });
    });

    it('rejects an unknown category with 404 and a discounted price above the price', async () => {
      const missing = '0123456789abcdef01234567';
      const res = await http()
        .post('/api/v1/products')
        .set(bearer(admin))
        .send({
          title: 'Ghost',
          description: 'Belongs nowhere at all',
          quantity: 1,
          price: 10,
          imageCover: 'x.png',
          category: missing,
        })
        .expect(404);
      expect(res.body.errors[0].msg).toBe(
        `No category found with this ID: ${missing}`,
      );

      const category = await createCategory('Watches');
      await http()
        .post('/api/v1/products')
        .set(bearer(admin))
        .send({
          title: 'Watch',
          description: 'A watch that tells time',
          quantity: 1,
          price: 100,
          priceAfterDiscount: 150,
          imageCover: 'x.png',
          category,
        })
        .expect(400);
    });

    it('lists with keyword search, allowlisted filters and an accurate count', async () => {
      const category = await createCategory('Cameras');
      await createProduct(category, { title: 'Camera Alpha', price: 500 });
      await createProduct(category, { title: 'Camera Beta', price: 1000 });

      const search = await http()
        .get('/api/v1/products?keyword=camera')
        .expect(200);
      expect(search.body.results).toBe(2);

      const ranged = await http()
        .get(`/api/v1/products?category=${category}&price[gte]=600`)
        .expect(200);
      expect(ranged.body.results).toBe(1);
      expect(ranged.body.paginationResult.numberOfPages).toBe(1);
      expect(ranged.body.data[0].title).toBe('Camera Beta');

      const injected = await http()
        .get('/api/v1/products?title[$ne]=x')
        .expect(200);
      expect(injected.body.results).toBeGreaterThan(0);
    });
  });

  describe('reviews', () => {
    it('creates a review as the caller, recomputes ratings, lists nested', async () => {
      const category = await createCategory('Headphones');
      const product = await createProduct(category, { title: 'Headset' });

      const created = await http()
        .post(`/api/v1/products/${product}/reviews`)
        .set(bearer(customer))
        .send({
          title: 'Great',
          rating: 4,
          user: '0123456789abcdef01234567',
        })
        .expect(201);
      expect(created.body.data.user.name).toBe('Reviewer');

      await http()
        .post('/api/v1/reviews')
        .set(bearer(otherCustomer))
        .send({ title: 'Meh', rating: 2, product })
        .expect(201);

      const duplicate = await http()
        .post('/api/v1/reviews')
        .set(bearer(customer))
        .send({ rating: 5, product })
        .expect(400);
      expect(duplicate.body.errors[0].msg).toBe(
        'You are already reviewed to this product',
      );

      const productRes = await http()
        .get(`/api/v1/products/${product}`)
        .expect(200);
      expect(productRes.body.data).toMatchObject({
        ratingsAverage: 3,
        ratingsQuantity: 2,
      });
      expect(productRes.body.data.reviews).toHaveLength(2);
      expect(productRes.body.data.reviews[0]).toEqual({ title: 'Great' });

      const nested = await http()
        .get(`/api/v1/products/${product}/reviews`)
        .expect(200);
      expect(nested.body.results).toBe(2);

      await http()
        .get('/api/v1/products/0123456789abcdef01234567/reviews')
        .expect(404);
    });

    it('only the author edits; the author or an admin deletes', async () => {
      const category = await createCategory('Speakers');
      const product = await createProduct(category, { title: 'Speaker' });
      const created = await http()
        .post('/api/v1/reviews')
        .set(bearer(customer))
        .send({ title: 'Loud', rating: 5, product })
        .expect(201);
      const id = String(created.body.data._id);

      await http()
        .put(`/api/v1/reviews/${id}`)
        .set(bearer(otherCustomer))
        .send({ rating: 1 })
        .expect(403);
      await http()
        .delete(`/api/v1/reviews/${id}`)
        .set(bearer(otherCustomer))
        .expect(403);

      const updated = await http()
        .put(`/api/v1/reviews/${id}`)
        .set(bearer(customer))
        .send({ rating: 3, product: '0123456789abcdef01234567' })
        .expect(200);
      expect(updated.body.data).toMatchObject({ rating: 3, product });

      await http()
        .delete(`/api/v1/reviews/${id}`)
        .set(bearer(admin))
        .expect(202);
      const after = await http().get(`/api/v1/products/${product}`).expect(200);
      expect(after.body.data.ratingsQuantity).toBe(0);
    });
  });
});
