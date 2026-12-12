import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { RequestValidationPipe } from './common/pipes/request-validation.pipe.js';
import { envSchema, type Env } from './config/env.schema.js';
import { AffiliatesModule } from './modules/affiliates/affiliates.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { CouponsModule } from './modules/sales/coupons/coupons.module.js';
import { CartsModule } from './modules/sales/carts/carts.module.js';
import { OrdersModule } from './modules/sales/orders/orders.module.js';
import { SettingsModule } from './modules/sales/settings/settings.module.js';
import { AuthModule } from './modules/identity/auth/auth.module.js';
import { PasswordResetModule } from './modules/identity/password/password-reset.module.js';
import { UsersModule } from './modules/identity/users/users.module.js';
import { ObserveModule } from './observe.js';
import { DatabaseModule } from './shared/database/database.module.js';
import { HealthModule } from './shared/health/health.module.js';
import { RateLimitModule } from './shared/rate-limit/rate-limit.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envSchema,
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    ObserveModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const appKey = config.get('OBSERVE_APP_KEY', { infer: true });
        const appSecret = config.get('OBSERVE_APP_SECRET', { infer: true });
        return {
          enabled:
            config.get('NODE_ENV', { infer: true }) === 'production' &&
            Boolean(appKey && appSecret),
          appKey: appKey ?? '',
          appSecret: appSecret ?? '',
          serviceId: 'e-commerce-api',
          serviceVersion: config.get('OBSERVE_SERVICE_VERSION', {
            infer: true,
          }),
          http: { ignore: ['/health', '/ready'] },
        };
      },
    }),
    DatabaseModule,
    AuthenticationModule.forRoot({}),
    AuthorizationModule.forRoot(),
    RateLimitModule,
    HealthModule,
    AuthModule,
    UsersModule,
    PasswordResetModule,
    CatalogModule,
    CustomersModule,
    CouponsModule,
    SettingsModule,
    CartsModule,
    OrdersModule,
    AffiliatesModule,
  ],
  providers: [
    { provide: APP_PIPE, useClass: RequestValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
