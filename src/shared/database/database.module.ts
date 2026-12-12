import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import type { Env } from '../../config/env.schema.js';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const ca = config.get('MONGODB_TLS_CA', { infer: true });
        const tls =
          config.get('MONGODB_TLS', { infer: true }) ??
          config.get('NODE_ENV', { infer: true }) === 'production';
        return {
          uri: config.get('MONGODB_URI', { infer: true }),
          ...(tls ? { tls: true } : {}),
          ...(ca ? { ca: ca.replace(/\\n/g, '\n') } : {}),
          serverSelectionTimeoutMS: 10_000,
        };
      },
    }),
  ],
})
export class DatabaseModule {}
