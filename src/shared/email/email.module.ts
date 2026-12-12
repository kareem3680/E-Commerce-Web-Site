import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LogMailTransport, MailModule, SmtpTransport } from '@nestjs/mail';
import type { Env } from '../../config/env.schema.js';
import { EmailService } from './email.service.js';

@Module({
  imports: [
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const smtpUrl = config.get('SMTP_URL', { infer: true });
        const transport =
          config.get('MAIL_TRANSPORT', { infer: true }) === 'smtp' && smtpUrl
            ? new SmtpTransport({ url: smtpUrl, pool: true })
            : // Never log bodies: they carry sign-in and password-reset codes.
              new LogMailTransport({ body: false });
        return {
          transport,
          from: {
            name: config.get('MAIL_BRAND_NAME', { infer: true }),
            address: config.get('MAIL_FROM', { infer: true }),
          },
        };
      },
    }),
  ],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
