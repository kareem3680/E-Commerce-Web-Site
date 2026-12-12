import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Match } from '../../../../common/validation/match.decorator.js';
import { IsLegacyPhone } from '../../../../common/validation/phone.decorator.js';
import {
  NormalizeEmail,
  Trim,
} from '../../../../common/validation/transforms.js';
import { USER_ROLES, type UserRole } from '../entities/user.schema.js';

const present = (_: object, value: unknown): boolean => value !== undefined;

export class UpdateMyDataDto {
  @ValidateIf(present)
  @Trim()
  @IsString({ message: 'User name must be a string' })
  @MinLength(3, { message: 'User name must be at least 3 characters' })
  @MaxLength(32, { message: 'User name must be at most 32 characters' })
  name?: string;
  @ValidateIf(present)
  @NormalizeEmail()
  @IsEmail({}, { message: 'User email must valid' })
  email?: string;
  @ValidateIf(present)
  @IsLegacyPhone({ message: 'MobilePhone must be valid' })
  phone?: string;
  @ValidateIf(present)
  @IsString({ message: 'profileImage must be a string' })
  profileImage?: string;
}

export class ChangeMyPasswordDto {
  @IsString({ message: 'Current password is required' })
  @IsNotEmpty({ message: 'Current password is required' })
  currentPassword: string;
  @IsString({ message: 'newPassword is required' })
  @MinLength(6, { message: 'newPassword must be at least 6 characters' })
  @Match<ChangeMyPasswordDto>('newPasswordConfirm', {
    message: 'Passwords do not match',
  })
  newPassword: string;
  @IsString({ message: 'password confirmation is required' })
  @IsNotEmpty({ message: 'password confirmation is required' })
  newPasswordConfirm: string;
}

export class AdminChangePasswordDto extends ChangeMyPasswordDto {
  @NormalizeEmail()
  @IsEmail({}, { message: 'User email must valid' })
  email: string;
}

export class CreateUserDto {
  @Trim()
  @IsString({ message: 'User name is required' })
  @IsNotEmpty({ message: 'User name is required' })
  @MinLength(3, { message: 'User name must be at least 3 characters' })
  @MaxLength(32, { message: 'User name must be at most 32 characters' })
  name: string;
  @NormalizeEmail()
  @IsEmail({}, { message: 'User email must valid' })
  email: string;
  @IsString({ message: 'password is required' })
  @MinLength(6, { message: 'password must be at least 6 characters' })
  @Match<CreateUserDto>('passwordConfirmation', {
    message: 'Passwords do not match',
  })
  password: string;
  @IsString({ message: 'password confirmation is required' })
  @IsNotEmpty({ message: 'password confirmation is required' })
  passwordConfirmation: string;
  @ValidateIf(present)
  @IsLegacyPhone({ message: 'MobilePhone must be valid' })
  phone?: string;
  @ValidateIf(present)
  @IsString({ message: 'profileImage must be a string' })
  profileImage?: string;
  @ValidateIf(present)
  @IsIn(USER_ROLES, {
    message: `role must be one of: ${USER_ROLES.join(', ')}`,
  })
  role?: UserRole;
  @ValidateIf(present)
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: 'active must be a boolean' })
  active?: boolean;
}

export class UpdateUserDto extends UpdateMyDataDto {
  @ValidateIf(present)
  @IsIn(USER_ROLES, {
    message: `role must be one of: ${USER_ROLES.join(', ')}`,
  })
  role?: UserRole;
  @ValidateIf(present)
  @IsBoolean({ message: 'active must be a boolean' })
  active?: boolean;
}
