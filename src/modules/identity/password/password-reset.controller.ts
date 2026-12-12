import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import {
  ResetPasswordDto,
  SendResetCodeDto,
  VerifyResetCodeDto,
} from './dto/password-reset.dto.js';
import { PasswordResetService } from './password-reset.service.js';

@Public()
@Controller('forgetPassword')
export class PasswordResetController {
  constructor(private readonly reset: PasswordResetService) {}

  @Post('sendResetCode')
  @HttpCode(HttpStatus.OK)
  sendResetCode(@Body() dto: SendResetCodeDto) {
    return this.reset.sendResetCode(dto.email);
  }

  @Post('verifyResetCode')
  @HttpCode(HttpStatus.OK)
  verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.reset.verifyResetCode(dto);
  }

  @Put('resetPassword')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.reset.resetPassword(dto);
  }
}
