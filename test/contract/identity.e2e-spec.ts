import bcrypt from 'bcryptjs';
import request from 'supertest';
import {
  PASSWORD,
  db,
  legacyToken,
  logIn,
  resetCodeFrom,
  signUp,
  userWithRole,
} from '../support/identity.js';
import { createTestApp, type TestApp } from '../support/test-app.js';

const SECRET_FIELDS = [
  'password',
  'twoFactorCode',
  'passwordResetCode',
  'googleId',
  '__v',
];

function expectNoSecrets(body: unknown): void {
  const json = JSON.stringify(body);
  for (const field of SECRET_FIELDS) expect(json).not.toContain(`"${field}"`);
}

describe('Identity contract', () => {
  let t: TestApp;
  const http = () => request(t.app.getHttpServer());

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  beforeEach(() => t.mailbox.clear());

  describe('auth', () => {
    it('signs up: 201 { data: { id, name, email }, token }', async () => {
      const res = await http()
        .post('/api/v1/auth/signUp')
        .send({
          name: 'Ada Lovelace',
          email: 'Ada@Example.com',
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        })
        .expect(201);
      expect(Object.keys(res.body.data).sort()).toEqual([
        'email',
        'id',
        'name',
      ]);
      expect(res.body.data.email).toBe('ada@example.com');
      expect(typeof res.body.token).toBe('string');
    });

    it('rejects a duplicate email with the legacy validation body', async () => {
      await signUp(t, 'dup@example.com');
      const res = await http()
        .post('/api/v1/auth/signUp')
        .send({
          name: 'Dup User',
          email: 'dup@example.com',
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
        })
        .expect(400);
      expect(res.body.errors[0]).toMatchObject({
        path: 'email',
        msg: 'Email already exists',
        location: 'body',
      });
    });

    it('rejects mismatched confirmation and unknown fields are stripped', async () => {
      const res = await http()
        .post('/api/v1/auth/signUp')
        .send({
          name: 'Bad User',
          email: 'bad@example.com',
          password: PASSWORD,
          passwordConfirmation: 'other1',
        })
        .expect(400);
      expect(res.body.errors.map((e: { msg: string }) => e.msg)).toContain(
        'Passwords do not match',
      );

      const { id } = await signUp(t, 'role-attempt@example.com');
      const user = await db(t)
        .collection('users')
        .findOne({ email: 'role-attempt@example.com' });
      expect(String(user?._id)).toBe(id);
      expect(user?.role).toBe('customer');
    });

    it('logs in with password + emailed code, and the code is single use', async () => {
      await signUp(t, 'login@example.com');
      await http()
        .post('/api/v1/auth/logIn')
        .send({ email: 'login@example.com', password: PASSWORD })
        .expect(200, {
          message: 'Please check your email for the verification code.',
        });
      const code = resetCodeFrom(t, 'login@example.com');
      const stored = await db(t)
        .collection('users')
        .findOne({ email: 'login@example.com' });
      expect(stored?.twoFactorCode).not.toBe(code);

      const ok = await http()
        .post('/api/v1/auth/verify-2FA')
        .send({ email: 'login@example.com', OTP: code })
        .expect(200);
      expect(ok.body.data.email).toBe('login@example.com');
      await http()
        .post('/api/v1/auth/verify-2FA')
        .send({ email: 'login@example.com', OTP: code })
        .expect(401);
    });

    it('answers a wrong password and an unknown email identically', async () => {
      await signUp(t, 'known@example.com');
      const wrong = await http()
        .post('/api/v1/auth/logIn')
        .send({ email: 'known@example.com', password: 'nope123' })
        .expect(400);
      const unknown = await http()
        .post('/api/v1/auth/logIn')
        .send({ email: 'ghost@example.com', password: 'nope123' })
        .expect(400);
      expect(wrong.body).toEqual(unknown.body);
      expect(wrong.body.errors[0]).toMatchObject({
        path: 'password',
        msg: 'E-Mail or password is wrong',
      });
    });

    it('locks the code after too many wrong attempts', async () => {
      await signUp(t, 'brute@example.com');
      await http()
        .post('/api/v1/auth/logIn')
        .send({ email: 'brute@example.com', password: PASSWORD })
        .expect(200);
      const code = resetCodeFrom(t, 'brute@example.com');
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/api/v1/auth/verify-2FA')
          .send({ email: 'brute@example.com', OTP: wrong })
          .expect(401);
      }
      await http()
        .post('/api/v1/auth/verify-2FA')
        .send({ email: 'brute@example.com', OTP: code })
        .expect(401);
    });

    it('resend-2FA needs a pending password-verified sign-in', async () => {
      await signUp(t, 'resend@example.com');
      await http()
        .post('/api/v1/auth/resend-2FA')
        .send({ email: 'resend@example.com' })
        .expect(400);
      await http()
        .post('/api/v1/auth/logIn')
        .send({ email: 'resend@example.com', password: PASSWORD })
        .expect(200);
      await http()
        .post('/api/v1/auth/resend-2FA')
        .send({ email: 'resend@example.com' })
        .expect(200);
      t.mailbox.assertSent({
        to: 'resend@example.com',
        subject: 'Your new 2FA Code',
      });
    });

    it('verifies legacy bcrypt hashes and upgrades them to scrypt', async () => {
      await signUp(t, 'legacy@example.com');
      const users = db(t).collection('users');
      await users.updateOne(
        { email: 'legacy@example.com' },
        { $set: { password: await bcrypt.hash(PASSWORD, 8) } },
      );
      await logIn(t, 'legacy@example.com');
      const upgraded = await users.findOne({ email: 'legacy@example.com' });
      expect(String(upgraded?.password)).not.toMatch(/^\$2[aby]\$/);
      await logIn(t, 'legacy@example.com');
    });

    it('google sign-in is 503 when not configured', async () => {
      await http()
        .post('/api/v1/auth/signUp-google')
        .send({ idToken: 'x' })
        .expect(503);
    });
  });

  describe('bearer tokens', () => {
    it('accepts tokens in the legacy format', async () => {
      const { id } = await signUp(t, 'token@example.com');
      const res = await http()
        .get('/api/v1/users/getMyData')
        .set('Authorization', `Bearer ${legacyToken(id)}`)
        .expect(200);
      expect(res.body.data.email).toBe('token@example.com');
      expectNoSecrets(res.body);
    });

    it('401 with the legacy message without a token', async () => {
      await http().get('/api/v1/users/getMyData').expect(401, {
        status: 'fail',
        message: 'You are not login , please login and try again.',
      });
    });

    it('401 for a forged token, a deactivated user and a token older than a password change', async () => {
      const { id, token } = await signUp(t, 'revoked@example.com');
      await http()
        .get('/api/v1/users/getMyData')
        .set('Authorization', `Bearer ${token}x`)
        .expect(401);

      const old = legacyToken(id, Math.floor(Date.now() / 1000) - 60);
      await db(t)
        .collection('users')
        .updateOne(
          { email: 'revoked@example.com' },
          { $set: { changedPasswordAt: new Date() } },
        );
      await http()
        .get('/api/v1/users/getMyData')
        .set('Authorization', `Bearer ${old}`)
        .expect(401);

      await db(t)
        .collection('users')
        .updateOne(
          { email: 'revoked@example.com' },
          { $set: { active: false } },
        );
      await http()
        .get('/api/v1/users/getMyData')
        .set('Authorization', `Bearer ${legacyToken(id)}`)
        .expect(401);
    });
  });

  describe('/users (self service)', () => {
    it('updates only the allowed fields of the caller', async () => {
      const { token } = await signUp(t, 'me@example.com');
      const res = await http()
        .put('/api/v1/users/updateMyData')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Renamed', role: 'admin', active: false })
        .expect(200);
      expect(res.body.data).toMatchObject({
        name: 'Renamed',
        role: 'customer',
        active: true,
      });
      expectNoSecrets(res.body);
    });

    it('changes the password with the current one and returns a new token', async () => {
      const { token } = await signUp(t, 'pw@example.com');
      await http()
        .put('/api/v1/users/updateMyPassword')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: 'wrong1',
          newPassword: 'newpass1',
          newPasswordConfirm: 'newpass1',
        })
        .expect(400);
      const res = await http()
        .put('/api/v1/users/updateMyPassword')
        .set('Authorization', `Bearer ${token}`)
        .send({
          currentPassword: PASSWORD,
          newPassword: 'newpass1',
          newPasswordConfirm: 'newpass1',
        })
        .expect(200);
      expectNoSecrets(res.body);
      await logIn(t, 'pw@example.com', 'newpass1');
    });

    it('deactivates the caller', async () => {
      const { token } = await signUp(t, 'bye@example.com');
      await http()
        .delete('/api/v1/users/deactivateMyUser')
        .set('Authorization', `Bearer ${token}`)
        .expect(200, {
          message: 'Deactivated Success',
        });
      await http()
        .get('/api/v1/users/getMyData')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('/admin', () => {
    it('403 with the legacy message for non-admins', async () => {
      const { token } = await signUp(t, 'customer@example.com');
      await http()
        .get('/api/v1/admin')
        .set('Authorization', `Bearer ${token}`)
        .expect(403, {
          status: 'fail',
          message: 'You are not allowed to use this route',
        });
    });

    it('creates, lists, gets, updates and deletes users with the legacy shapes', async () => {
      const { token } = await userWithRole(t, 'admin@example.com', 'admin');
      const auth = { Authorization: `Bearer ${token}` };

      const created = await http()
        .post('/api/v1/admin')
        .set(auth)
        .send({
          name: 'Staff Member',
          email: 'staff@example.com',
          password: PASSWORD,
          passwordConfirmation: PASSWORD,
          role: 'accountant',
        })
        .expect(201);
      expect(created.body.data).toMatchObject({
        name: 'Staff Member',
        slug: 'staff-member',
        role: 'accountant',
      });
      expectNoSecrets(created.body);
      const id = String(created.body.data._id);

      const list = await http()
        .get('/api/v1/admin?keyword=Staff')
        .set(auth)
        .expect(200);
      expect(list.body).toMatchObject({
        results: 1,
        paginationResult: { currentPage: 1 },
      });
      expectNoSecrets(list.body);

      await http().get(`/api/v1/admin/${id}`).set(auth).expect(200);
      await http().get('/api/v1/admin/not-an-id').set(auth).expect(400);

      const updated = await http()
        .put(`/api/v1/admin/${id}`)
        .set(auth)
        .send({ active: false })
        .expect(200);
      expect(updated.body.data.active).toBe(false);

      await http()
        .delete(`/api/v1/admin/${id}`)
        .set(auth)
        .expect(202, { msg: 'document Deleted Successfully' });
      await http()
        .get(`/api/v1/admin/${id}`)
        .set(auth)
        .expect(404, {
          status: 'fail',
          message: `No document For This id : ${id}`,
        });
    });

    it('changePassword requires the admin password and sets the target password', async () => {
      const { token } = await userWithRole(t, 'admin2@example.com', 'admin');
      await signUp(t, 'target@example.com');
      await http()
        .put('/api/v1/admin/changePassword')
        .set('Authorization', `Bearer ${token}`)
        .send({
          email: 'target@example.com',
          currentPassword: 'wrong1',
          newPassword: 'targetpw',
          newPasswordConfirm: 'targetpw',
        })
        .expect(400);
      const res = await http()
        .put('/api/v1/admin/changePassword')
        .set('Authorization', `Bearer ${token}`)
        .send({
          email: 'target@example.com',
          currentPassword: PASSWORD,
          newPassword: 'targetpw',
          newPasswordConfirm: 'targetpw',
        })
        .expect(200);
      expectNoSecrets(res.body);
      await logIn(t, 'target@example.com', 'targetpw');
    });
  });

  describe('/forgetPassword', () => {
    it('sends, verifies and spends a reset code', async () => {
      await signUp(t, 'forgot@example.com');
      await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: 'forgot@example.com' })
        .expect(200, {
          status: 'success',
          message: 'Reset code sent to your email',
        });
      const code = resetCodeFrom(t, 'forgot@example.com');

      await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: 'forgot@example.com',
          newPassword: 'resetpw',
          confirmNewPassword: 'resetpw',
        })
        .expect(400, { status: 'fail', message: 'Reset code is not verified' });

      await http()
        .post('/api/v1/forgetPassword/verifyResetCode')
        .send({ resetCode: code })
        .expect(200, { status: 'success' });
      const res = await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: 'forgot@example.com',
          newPassword: 'resetpw',
          confirmNewPassword: 'resetpw',
        })
        .expect(200);
      expect(res.body).toMatchObject({
        status: 'success',
        message: 'Password reset successfully',
      });

      await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: 'forgot@example.com',
          newPassword: 'again1',
          confirmNewPassword: 'again1',
        })
        .expect(400);
      await logIn(t, 'forgot@example.com', 'resetpw');
    });

    it('a code verified for one account cannot reset another', async () => {
      await signUp(t, 'victim@example.com');
      await signUp(t, 'attacker@example.com');
      await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: 'attacker@example.com' })
        .expect(200);
      const code = resetCodeFrom(t, 'attacker@example.com');
      await http()
        .post('/api/v1/forgetPassword/verifyResetCode')
        .send({ resetCode: code })
        .expect(200);
      await http()
        .put('/api/v1/forgetPassword/resetPassword')
        .send({
          email: 'victim@example.com',
          newPassword: 'pwned1',
          confirmNewPassword: 'pwned1',
        })
        .expect(400);
    });

    it('404 for an unknown email and 401 for a wrong code', async () => {
      await http()
        .post('/api/v1/forgetPassword/sendResetCode')
        .send({ email: 'nobody@example.com' })
        .expect(404);
      await http()
        .post('/api/v1/forgetPassword/verifyResetCode')
        .send({ resetCode: '123456' })
        .expect(401, {
          status: 'fail',
          message: 'Invalid or expired reset code',
        });
    });
  });
});
