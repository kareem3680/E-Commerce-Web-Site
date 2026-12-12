import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsMongoId,
  IsNotEmpty,
  IsString,
  Length,
  Min,
  ValidateIf,
} from 'class-validator';

export class AddToCartDto {
  @IsMongoId({ message: 'Invalid productId Format' })
  productId: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'color must be a string' })
  color?: string;
}

export class UpdateCartItemDto {
  @Type(() => Number)
  @IsInt({ message: 'quantity must be a positive integer' })
  @Min(1, { message: 'quantity must be a positive integer' })
  quantity: number;
}

export class ApplyCouponDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsNotEmpty({ message: 'code is required' })
  @IsString({ message: 'code must be 8 characters' })
  @Length(8, 8, { message: 'code must be 8 characters' })
  code: string;
}
