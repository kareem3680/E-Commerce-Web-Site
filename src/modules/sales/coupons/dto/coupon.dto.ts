import { Transform, Type } from 'class-transformer';
import {
  IsNotEmpty,
  IsNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const present = (_: object, value: unknown): boolean => value !== undefined;
const upperCase = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateCouponDto {
  @Transform(upperCase)
  @IsNotEmpty({ message: 'code is required' })
  @IsString({ message: 'code must be 8 characters' })
  @Length(8, 8, { message: 'code must be 8 characters' })
  code: string;

  @Type(() => Number)
  @IsNotEmpty({ message: 'discount is required' })
  @IsNumber({}, { message: 'discount must be a number' })
  @Min(1, { message: 'Discount must be between 1 and 100' })
  @Max(100, { message: 'Discount must be between 1 and 100' })
  discount: number;

  /** `MM/DD/YYYY`, in the future: checked by CouponsService. */
  @IsNotEmpty({ message: 'expire is required' })
  @IsString({ message: 'expire must be a valid date in the format MM/DD/YYYY' })
  expire: string;
}

export class UpdateCouponDto {
  @ValidateIf(present)
  @Transform(upperCase)
  @IsString({ message: 'code must be 8 characters' })
  @Length(8, 8, { message: 'code must be 8 characters' })
  code?: string;

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'discount must be a number' })
  @Min(1, { message: 'Discount must be between 1 and 100' })
  @Max(100, { message: 'Discount must be between 1 and 100' })
  discount?: number;

  @ValidateIf(present)
  @IsString({ message: 'expire must be a valid date in the format MM/DD/YYYY' })
  expire?: string;
}
