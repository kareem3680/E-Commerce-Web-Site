import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import { toSlug } from '../../../common/utils/slug.js';
import { EmailService } from '../../../shared/email/email.service.js';
import { AccessTokenService } from '../credentials/access-token.service.js';
import {
  codeMatches,
  generateCode,
  hashCode,
  MAX_CODE_ATTEMPTS,
} from '../credentials/one-time-code.js';
import { PasswordService } from '../credentials/password.service.js';
import { UserPresenter, type SanitizedUser } from '../users/user.presenter.js';
import { UsersRepository, type UserRecord } from '../users/users.repository.js';
import type { LogInDto, SignUpDto } from './dto/auth.dto.js';
import { GoogleIdTokenVerifier } from './google-id-token.verifier.js';

const TWO_FACTOR_TTL_MS = 5 * 60 * 1000;
const INACTIVE_MESSAGE =
  'Your account is not active, please contact the administrator.';
const INVALID_CODE_MESSAGE = 'Invalid verification code.';

export interface SignedIn {
  data: SanitizedUser;
  token: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly passwords: PasswordService,
    private readonly tokens: AccessTokenService,
    private readonly presenter: UserPresenter,
    private readonly email: EmailService,
    private readonly google: GoogleIdTokenVerifier,
  ) {}

  async signUp(dto: SignUpDto): Promise<SignedIn> {
    if (await this.users.exists({ email: dto.email })) {
      throw RequestValidationException.field('email', 'Email already exists', {
        value: dto.email,
      });
    }
    const user = await this.users.create({
      name: dto.name,
      slug: toSlug(dto.name),
      email: dto.email,
      phone: dto.phone,
      passwordHash: await this.passwords.hash(dto.password),
    });
    return this.signedIn(user);
  }

  /** Checks the password, then emails a sign-in code (the second step is `verifyTwoFactor`). */
  async logIn(dto: LogInDto): Promise<{ message: string }> {
    const found = await this.users.findCredentials(dto.email);
    const check = await this.passwords.verify(
      dto.password,
      found?.passwordHash,
    );
    if (!found || !check.valid) {
      throw RequestValidationException.field(
        'password',
        'E-Mail or password is wrong',
      );
    }
    if (check.needsRehash) {
      await this.users.setPassword(
        { id: String(found.user._id) },
        await this.passwords.hash(dto.password),
        undefined,
      );
    }
    if (!found.user.active) {
      throw new ApiError(INACTIVE_MESSAGE, HttpStatus.FORBIDDEN);
    }
    await this.sendTwoFactorCode(found.user, false);
    return { message: 'Please check your email for the verification code.' };
  }

  async verifyTwoFactor(email: string, code: string): Promise<SignedIn> {
    const state = await this.users.findTwoFactorState(email);
    if (!state?.codeHash) {
      throw new ApiError(INVALID_CODE_MESSAGE, HttpStatus.UNAUTHORIZED);
    }
    const now = new Date();
    if (!state.expiresAt || state.expiresAt <= now) {
      throw new ApiError(
        'Verification code has expired. Please request a new code.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      !codeMatches(code, state.codeHash) ||
      !(await this.users.consumeTwoFactor(state.user._id, hashCode(code), now))
    ) {
      await this.users.recordTwoFactorFailure(
        state.user._id,
        MAX_CODE_ATTEMPTS,
      );
      throw new ApiError(INVALID_CODE_MESSAGE, HttpStatus.UNAUTHORIZED);
    }
    return this.signedIn(state.user);
  }

  /** Only while a password-verified sign-in is pending: never a password-less sign-in. */
  async resendTwoFactor(email: string): Promise<{ message: string }> {
    const state = await this.users.findTwoFactorState(email);
    if (!state?.expiresAt) {
      throw new ApiError(
        'No pending verification. Please log in first.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!state.user.active) {
      throw new ApiError(INACTIVE_MESSAGE, HttpStatus.FORBIDDEN);
    }
    await this.sendTwoFactorCode(state.user, true);
    return { message: 'New verification code has been sent to your email.' };
  }

  async signInWithGoogle(idToken: string): Promise<SignedIn> {
    if (!this.google.configured) {
      throw new ApiError(
        'Google sign-in is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const profile = await this.google.verify(idToken);
    if (!profile) {
      throw new ApiError('Invalid Google token', HttpStatus.BAD_REQUEST);
    }
    if (!profile.emailVerified) {
      throw new ApiError(
        'Google account email is not verified',
        HttpStatus.BAD_REQUEST,
      );
    }

    const existing = await this.users.findCredentials(profile.email);
    if (existing && !existing.googleId) {
      throw new ApiError(
        'Email already used with password. Please login manually.',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (existing && !existing.user.active) {
      throw new ApiError(INACTIVE_MESSAGE, HttpStatus.FORBIDDEN);
    }
    const user =
      existing?.user ??
      (await this.users.create({
        name: profile.name,
        slug: toSlug(profile.name),
        email: profile.email,
        googleId: profile.googleId,
        active: true,
      }));
    return this.signedIn(user);
  }

  private signedIn(user: UserRecord): SignedIn {
    return {
      data: this.presenter.sanitize(user),
      token: this.tokens.issue(user._id),
    };
  }

  private async sendTwoFactorCode(
    user: UserRecord,
    resend: boolean,
  ): Promise<void> {
    const code = generateCode();
    await this.users.startTwoFactor(
      user._id,
      hashCode(code),
      new Date(Date.now() + TWO_FACTOR_TTL_MS),
    );
    await this.email.sendTwoFactorCode(user.email, code, resend);
    this.logger.log('Sign-in code sent', { userId: String(user._id), resend });
  }
}
