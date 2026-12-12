import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { IsLegacyPhone } from '../../../../common/validation/phone.decorator.js';
import { Trim } from '../../../../common/validation/transforms.js';

export class AddAddressDto {
  @Trim()
  @IsString({ message: 'alias is required' })
  @IsNotEmpty({ message: 'alias is required' })
  @MinLength(3, { message: 'alias must be at least 3 characters' })
  @MaxLength(10, { message: 'alias must be at most 10 characters' })
  alias: string;

  @Trim()
  @IsString({ message: 'details is required' })
  @IsNotEmpty({ message: 'details is required' })
  @MinLength(10, { message: 'details must be at least 10 characters' })
  @MaxLength(40, { message: 'details must be at most 40 characters' })
  details: string;

  @IsNotEmpty({ message: 'phone is required' })
  @IsLegacyPhone({ message: 'MobilePhone must be valid' })
  phone: string;

  @IsString({ message: 'country is required' })
  @IsNotEmpty({ message: 'country is required' })
  country: string;

  @IsString({ message: 'postalCode is required' })
  @IsNotEmpty({ message: 'postalCode is required' })
  postalCode: string;

  @IsString({ message: 'city is required' })
  @IsNotEmpty({ message: 'city is required' })
  city: string;
}
