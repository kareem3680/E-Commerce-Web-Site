import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { EmailService } from '../../../shared/email/email.service.js';
import { AccessTokenService } from '../credentials/access-token.service.js';
import {
  codeMatches,
  generateCode,
  hashCode,
  MAX_CODE_ATTEMPTS,
} from '../credentials/one-time-code.js';
import { PasswordService } from '../credentials/password.service.js';
import { UsersRepository } from '../users/users.repository.js';
import type {
  ResetPasswordDto,
  VerifyResetCodeDto,
} from './dto/password-reset.dto.js';

const RESET_TTL_MS = 10 * 60 * 1000;
const INVALID_CODE_MESSAGE = 'Invalid or expired reset code';

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: AccessTokenService,
    private readonly email: EmailService,
  ) {}

  async sendResetCode(
    email: string,
  ): Promise<{ status: string; message: string }> {
    const user = await this.users.findByEmail(email);
    if (!user) {
      throw new ApiError(
        `No user found with this email: ${email}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const code = generateCode();
    await this.users.startPasswordReset(
      user._id,
      hashCode(code),
      new Date(Date.now() + RESET_TTL_MS),
    );
    try {
      await this.email.sendPasswordResetCode(user.email, user.name, code);
    } catch (error) {
      await this.users.clearPasswordReset(user._id);
      this.logger.error('Password reset email failed', {
        userId: String(user._id),
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError(
        'Failed to send reset email',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return { status: 'success', message: 'Reset code sent to your email' };
  }

  async verifyResetCode(dto: VerifyResetCodeDto): Promise<{ status: string }> {
    const now = new Date();
    const codeHash = hashCode(dto.resetCode);

    if (dto.email) {
      const state = await this.users.findResetState({ email: dto.email });
      if (!state?.codeHash || !state.expiresAt || state.expiresAt <= now) {
        throw new ApiError(INVALID_CODE_MESSAGE, HttpStatus.UNAUTHORIZED);
      }
      if (!codeMatches(dto.resetCode, state.codeHash)) {
        await this.users.recordResetFailure(state.user._id, MAX_CODE_ATTEMPTS);
        throw new ApiError(INVALID_CODE_MESSAGE, HttpStatus.UNAUTHORIZED);
      }
      await this.users.markResetVerified(state.user._id, codeHash);
      return { status: 'success' };
    }

    const state = await this.users.findResetState({ codeHash, now });
    if (
      !state ||
      !(await this.users.markResetVerified(state.user._id, codeHash))
    ) {
      throw new ApiError(INVALID_CODE_MESSAGE, HttpStatus.UNAUTHORIZED);
    }
    return { status: 'success' };
  }

  async resetPassword(
    dto: ResetPasswordDto,
  ): Promise<{ status: string; message: string; token: string }> {
    const user = await this.users.findByEmail(dto.email);
    if (!user) {
      throw new ApiError(
        `No user found with this email: ${dto.email}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const updated = await this.users.completePasswordReset(
      user._id,
      await this.passwords.hash(dto.newPassword),
      new Date(),
      dto.resetCode === undefined ? undefined : hashCode(dto.resetCode),
    );
    if (!updated) {
      throw new ApiError('Reset code is not verified', HttpStatus.BAD_REQUEST);
    }
    return {
      status: 'success',
      message: 'Password reset successfully',
      token: this.tokens.issue(updated._id),
    };
  }
}
