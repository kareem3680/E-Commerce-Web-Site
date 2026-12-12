import { AdminSeeder } from '../../src/modules/identity/users/admin-seeder.js';
import { db, logIn } from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

describe('admin seed', () => {
  let t: TestApp;

  beforeAll(async () => {
    Object.assign(process.env, {
      ADMIN_NAME: 'Root Admin',
      ADMIN_EMAIL: 'Root@Example.com',
      ADMIN_PASSWORD: 'rootpass1',
    });
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
    for (const key of ['ADMIN_NAME', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'])
      delete process.env[key];
  });

  it('creates the first admin once, and the admin can sign in', async () => {
    const seeder = t.app.get(AdminSeeder);
    expect(await seeder.run()).toBe('created');
    expect(await seeder.run()).toBe('exists');

    const admins = await db(t)
      .collection('users')
      .find({ role: 'admin' })
      .toArray();
    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({
      email: 'root@example.com',
      slug: 'root-admin',
    });
    await logIn(t, 'root@example.com', 'rootpass1');
  });
});
