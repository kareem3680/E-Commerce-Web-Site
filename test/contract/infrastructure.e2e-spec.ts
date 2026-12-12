import request from 'supertest';
import { createTestApp, type TestApp } from '../support/test-app.js';

describe('Infrastructure contract', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('GET /health answers without touching dependencies', async () => {
    await request(t.app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it('GET /ready checks the database', async () => {
    const res = await request(t.app.getHttpServer()).get('/ready').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.info.database.status).toBe('up');
  });

  it('answers unknown routes with the legacy 404 body', async () => {
    const res = await request(t.app.getHttpServer())
      .get('/api/v1/nope')
      .expect(404);
    expect(res.body).toEqual({
      status: 'fail',
      message: 'Can not find this route: /api/v1/nope',
    });
  });

  it('echoes a valid X-Request-Id and sets security headers', async () => {
    const res = await request(t.app.getHttpServer())
      .get('/health')
      .set('x-request-id', 'abc-123')
      .expect(200);
    expect(res.headers['x-request-id']).toBe('abc-123');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('rejects malformed JSON with 400 and no stack trace', async () => {
    const res = await request(t.app.getHttpServer())
      .post('/api/v1/nope')
      .set('content-type', 'application/json')
      .send('{"broken":')
      .expect(400);
    expect(res.body.status).toBe('fail');
    expect(res.body).not.toHaveProperty('stack');
  });
});
