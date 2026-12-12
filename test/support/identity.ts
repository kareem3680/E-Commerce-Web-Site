import { createHmac } from 'node:crypto';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import { TEST_JWT_SECRET, type TestApp } from './test-app.js';

export const PASSWORD = 'secret123';

export function db(t: TestApp): Connection {
  return t.app.get<Connection>(getConnectionToken());
}

function lastCode(t: TestApp, email: string): string {
  const text = t.mailbox.assertSent({ to: email }).text ?? '';
  const code = /\b(\d{6})\b/.exec(text)?.[1];
  if (!code) throw new Error(`No 6-digit code in the mail to ${email}`);
  return code;
}

/** Signs up through the API; returns the user id and the token from sign-up. */
export async function signUp(
  t: TestApp,
  email: string,
  name = 'Test User',
): Promise<{ id: string; token: string }> {
  const res = await request(t.app.getHttpServer())
    .post('/api/v1/auth/signUp')
    .send({ name, email, password: PASSWORD, passwordConfirmation: PASSWORD })
    .expect(201);
  return { id: String(res.body.data.id), token: String(res.body.token) };
}

/** The legacy two-step sign-in: password, then the emailed code. */
export async function logIn(
  t: TestApp,
  email: string,
  password = PASSWORD,
): Promise<string> {
  await request(t.app.getHttpServer())
    .post('/api/v1/auth/logIn')
    .send({ email, password })
    .expect(200);
  const res = await request(t.app.getHttpServer())
    .post('/api/v1/auth/verify-2FA')
    .send({ email, OTP: lastCode(t, email) })
    .expect(200);
  return String(res.body.token);
}

export async function setRole(
  t: TestApp,
  email: string,
  role: string,
): Promise<void> {
  await db(t).collection('users').updateOne({ email }, { $set: { role } });
}

export async function userWithRole(
  t: TestApp,
  email: string,
  role: string,
): Promise<{ id: string; token: string }> {
  const user = await signUp(t, email);
  await setRole(t, email, role);
  return user;
}

export function resetCodeFrom(t: TestApp, email: string): string {
  return lastCode(t, email);
}

/** A token as the legacy `jsonwebtoken` code signed it: HS256, `{ userId, iat, exp }`. */
export function legacyToken(
  userId: string,
  iat = Math.floor(Date.now() / 1000),
): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ userId, iat, exp: iat + 3600 })}`;
  const signature = createHmac('sha256', TEST_JWT_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${signature}`;
}
