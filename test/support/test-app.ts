import type { TestingModuleBuilder } from '@nestjs/testing';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { ThrottlerGuard } from '@nestjs/throttler';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

export interface TestApp {
  app: NestExpressApplication;
  mailbox: InMemoryMailTransport;
  close: () => Promise<void>;
}

export const TEST_JWT_SECRET = 'test-secret-of-at-least-thirty-two-bytes!!';

/**
 * Boots the real AppModule against a fresh in-memory replica set (transactions need one).
 * One per test file: Vitest runs files in parallel.
 */
export async function createTestApp(
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
  options: { throttle?: boolean } = {},
): Promise<TestApp> {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  Object.assign(process.env, {
    NODE_ENV: 'test',
    MONGODB_URI: replSet.getUri('e2e'),
    JWT_SECRET: TEST_JWT_SECRET,
    JWT_ACCESS_EXPIRE: '1h',
    MAIL_TRANSPORT: 'log',
    MAIL_FROM: 'noreply@example.com',
    BASE_URL: 'http://localhost:8000',
    PAYMOB_HMAC_SECRET: 'test-hmac-secret',
    PAYMOB_API_KEY: 'test-key',
    PAYMOB_INTEGRATION_ID: '1',
    PAYMOB_IFRAME_ID: '2',
  });

  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/app.setup.js');
  const mailbox = new InMemoryMailTransport();

  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }));
  if (!options.throttle) {
    builder = builder
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true });
  }
  const moduleRef = await customize(builder).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    logger: ['error', 'fatal'],
  });
  configureApp(app);
  await app.init();

  return {
    app,
    mailbox,
    close: async () => {
      await app.close();
      await replSet.stop();
    },
  };
}
