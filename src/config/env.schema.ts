import { z } from 'zod';

const optionalString = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const booleanFlag = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8000),

    MONGODB_URI: z.string().min(1),
    MONGODB_TLS: booleanFlag.optional(),
    MONGODB_TLS_CA: optionalString,

    JWT_SECRET: z.string().min(1),
    JWT_ACCESS_EXPIRE: z.string().min(1).default('90d'),

    MAIL_TRANSPORT: z.enum(['smtp', 'log']).optional(),
    SMTP_URL: optionalString,
    MAIL_FROM: z.string().min(3),
    MAIL_BRAND_NAME: z.string().default('E-Commerce'),

    THROTTLE_TTL: z.coerce.number().int().positive().default(900_000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(50),
    TRUST_PROXY: z.string().default('1'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'verbose'])
      .default('info'),
    ALLOWED_ORIGINS: optionalString,
    BASE_URL: optionalString,

    GOOGLE_CLIENT_ID: optionalString,

    PAYMOB_API_KEY: optionalString,
    PAYMOB_INTEGRATION_ID: optionalString,
    PAYMOB_IFRAME_ID: optionalString,
    PAYMOB_HMAC_SECRET: optionalString,
    PAYMOB_BASE_URL: z.url().default('https://accept.paymob.com'),

    OBSERVE_APP_KEY: optionalString,
    OBSERVE_APP_SECRET: optionalString,
    OBSERVE_SERVICE_VERSION: optionalString,

    ADMIN_NAME: optionalString,
    ADMIN_EMAIL: optionalString,
    ADMIN_PASSWORD: optionalString,
  })
  .transform((env) => ({
    ...env,
    MAIL_TRANSPORT:
      env.MAIL_TRANSPORT ?? (env.NODE_ENV === 'production' ? 'smtp' : 'log'),
  }))
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'SMTP_URL is required when MAIL_TRANSPORT=smtp',
      });
    }
    if (env.NODE_ENV === 'production' && env.MAIL_TRANSPORT !== 'smtp') {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_TRANSPORT'],
        message: 'Only the smtp transport is allowed in production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;
