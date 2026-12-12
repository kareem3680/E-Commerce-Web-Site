import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsNumberString,
  IsString,
  Length,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Match } from '../../../../common/validation/match.decorator.js';
import { IsLegacyPhone } from '../../../../common/validation/phone.decorator.js';
import {
  NormalizeEmail,
  Trim,
} from '../../../../common/validation/transforms.js';

export class SignUpDto {
  @Trim()
  @IsString({ message: 'User name is required' })
  @Length(3, 32, { message: 'User name must be between 3 and 32 characters' })
  name: string;
  @NormalizeEmail()
  @IsEmail({}, { message: 'User email must be valid' })
  email: string;
  @IsString({ message: 'password is required' })
  @MinLength(6, { message: 'password must be at least 6 characters' })
  @Match<SignUpDto>('passwordConfirmation', {
    message: 'Passwords do not match',
  })
  password: string;
  @IsString({ message: 'password confirmation is required' })
  @IsNotEmpty({ message: 'password confirmation is required' })
  passwordConfirmation: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsLegacyPhone({ message: 'MobilePhone must be valid' })
  phone?: string;
}

export class LogInDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;
  @IsString({ message: 'password is required' })
  @IsNotEmpty({ message: 'password is required' })
  password: string;
}

export class VerifyTwoFactorDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'number' ? String(value) : value,
  )
  @IsNumberString(
    { no_symbols: true },
    { message: 'OTP must be a 6-digit number' },
  )
  @Length(6, 6, { message: 'OTP must be a 6-digit number' })
  OTP: string;
}

export class EmailDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'Invalid email format' })
  email: string;
}

export class GoogleSignInDto {
  @IsString({ message: 'idToken is required' })
  @IsNotEmpty({ message: 'idToken is required' })
  idToken: string;
}
