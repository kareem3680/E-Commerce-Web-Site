import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import helmet from 'helmet';
import { requestId } from './common/middleware/request-id.middleware.js';
import type { Env } from './config/env.schema.js';

export const API_PREFIX = 'api/v1';

function trustProxy(value: string): boolean | number | string {
  if (value === 'false') return false;
  return /^\d+$/.test(value) ? Number(value) : value;
}

/** HTTP setup shared by `main.ts` and the e2e tests. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const origins = config.get('ALLOWED_ORIGINS', { infer: true });

  app.set(
    'trust proxy',
    trustProxy(config.get('TRUST_PROXY', { infer: true })),
  );
  app.use(requestId);
  app.use(helmet());
  app.use(compression());
  app.enableCors({
    origin: origins ? origins.split(',').map((origin) => origin.trim()) : '*',
  });
  app.useBodyParser('json', { limit: '50kb' });
  app.setGlobalPrefix(API_PREFIX, { exclude: ['health', 'ready'] });
  app.enableShutdownHooks();
}
