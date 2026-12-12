import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { AuthService, type SignedIn } from './auth.service.js';
import {
  EmailDto,
  GoogleSignInDto,
  LogInDto,
  SignUpDto,
  VerifyTwoFactorDto,
} from './dto/auth.dto.js';

@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('logIn')
  @HttpCode(HttpStatus.OK)
  logIn(@Body() dto: LogInDto): Promise<{ message: string }> {
    return this.auth.logIn(dto);
  }

  @Post('signUp')
  signUp(@Body() dto: SignUpDto): Promise<SignedIn> {
    return this.auth.signUp(dto);
  }

  @Post('signUp-google')
  @HttpCode(HttpStatus.OK)
  signUpWithGoogle(@Body() dto: GoogleSignInDto): Promise<SignedIn> {
    return this.auth.signInWithGoogle(dto.idToken);
  }

  @Post('verify-2FA')
  @HttpCode(HttpStatus.OK)
  verifyTwoFactor(@Body() dto: VerifyTwoFactorDto): Promise<SignedIn> {
    return this.auth.verifyTwoFactor(dto.email, dto.OTP);
  }

  @Post('resend-2FA')
  @HttpCode(HttpStatus.OK)
  resendTwoFactor(@Body() dto: EmailDto): Promise<{ message: string }> {
    return this.auth.resendTwoFactor(dto.email);
  }
}
