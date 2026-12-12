import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Match } from '../../../../common/validation/match.decorator.js';
import { NormalizeEmail } from '../../../../common/validation/transforms.js';

const toCodeString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'number' ? String(value) : value;

export class SendResetCodeDto {
  @NormalizeEmail()
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;
}

export class VerifyResetCodeDto {
  @Transform(toCodeString)
  @IsString({ message: 'resetCode is required' })
  @IsNotEmpty({ message: 'resetCode is required' })
  resetCode: string;

  /** Optional for compatibility; when sent, the code is checked against this account only. */
  @ValidateIf((_, value) => value !== undefined)
  @NormalizeEmail()
  @IsEmail({}, { message: 'Invalid email format' })
  email?: string;
}

export class ResetPasswordDto {
  @NormalizeEmail()
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;

  @IsString({ message: 'newPassword is required' })
  @MinLength(6, { message: 'newPassword must be at least 6 characters' })
  @Match<ResetPasswordDto>('confirmNewPassword', {
    message: 'Passwords do not match',
  })
  newPassword: string;

  @IsString({ message: 'confirmNewPassword is required' })
  @IsNotEmpty({ message: 'confirmNewPassword is required' })
  confirmNewPassword: string;

  /** Optional for compatibility; when sent, it must be the code that was verified. */
  @ValidateIf((_, value) => value !== undefined)
  @Transform(toCodeString)
  @IsString({ message: 'resetCode must be a string' })
  resetCode?: string;
}
