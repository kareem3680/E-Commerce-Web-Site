import { Injectable } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';

/** The transactional emails, with the legacy subjects and texts. */
@Injectable()
export class EmailService {
  constructor(private readonly mailer: Mailer) {}

  async sendTwoFactorCode(
    to: string,
    code: string,
    resend = false,
  ): Promise<void> {
    await this.mailer.send({
      to,
      subject: resend ? 'Your new 2FA Code' : 'Your 2FA Code',
      text: resend
        ? `Your new verification code is ${code}. It will expire in 5 minutes.`
        : `Your verification code is ${code}. It will expire in 5 minutes.`,
    });
  }

  async sendPasswordResetCode(
    to: string,
    name: string,
    code: string,
  ): Promise<void> {
    await this.mailer.send({
      to,
      subject: 'Reset your password',
      text: `Hello ${name},\n\nTo reset your password, please use the following code: ${code}\n\nThis code will expire in 10 minutes.\n\nThank you.`,
    });
  }
}
