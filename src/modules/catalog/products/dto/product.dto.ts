import { Type } from 'class-transformer';
import {
  IsArray,
  IsMongoId,
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../../../common/validation/transforms.js';

const present = (_: object, value: unknown): boolean => value !== undefined;

class ProductFields {
  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'Product quantity must be a number' })
  sold?: number;

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'Product discountPercentage must be a number' })
  @Min(0, { message: 'Too short product discountPercentage' })
  @Max(100, { message: 'Too long product discountPercentage' })
  discountPercentage?: number;

  /** Accepted for compatibility; the stored value is always derived from price and discount. */
  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'Product priceAfterDiscount must be a number' })
  priceAfterDiscount?: number;

  @ValidateIf(present)
  @IsArray({ message: 'Colors should be array of string' })
  @IsString({ each: true, message: 'Colors should be array of string' })
  colors?: string[];

  @ValidateIf(present)
  @IsArray({ message: 'images should be array of string' })
  @IsString({ each: true, message: 'images should be array of string' })
  images?: string[];

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'ratingsAverage must be a number' })
  @Min(1, { message: 'Rating must be above or equal 1.0' })
  @Max(5, { message: 'Rating must be below or equal 5.0' })
  ratingsAverage?: number;

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'ratingsQuantity must be a number' })
  ratingsQuantity?: number;
}

export class CreateProductDto extends ProductFields {
  @Trim()
  @IsString({ message: 'Product required' })
  @IsNotEmpty({ message: 'Product required' })
  @MinLength(3, { message: 'must be at least 3 chars' })
  title: string;

  @IsString({ message: 'Product description is required' })
  @IsNotEmpty({ message: 'Product description is required' })
  @MaxLength(2000, { message: 'Too long description' })
  description: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'Product quantity must be a number' })
  quantity: number;

  @Type(() => Number)
  @IsNumber({}, { message: 'Product price must be a number' })
  price: number;

  @IsString({ message: 'Image cover image is required' })
  @IsNotEmpty({ message: 'Image cover image is required' })
  imageCover: string;

  @IsNotEmpty({ message: 'Product must be belong to a category' })
  @IsMongoId({ message: 'Invalid ID formate' })
  category: string;
}

export class UpdateProductDto extends ProductFields {
  @ValidateIf(present)
  @Trim()
  @IsString({ message: 'must be at least 3 chars' })
  @MinLength(3, { message: 'must be at least 3 chars' })
  title?: string;

  @ValidateIf(present)
  @IsString({ message: 'Too long description' })
  @MaxLength(2000, { message: 'Too long description' })
  description?: string;

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'Product quantity must be a number' })
  quantity?: number;

  @ValidateIf(present)
  @Type(() => Number)
  @IsNumber({}, { message: 'Product price must be a number' })
  price?: number;

  @ValidateIf(present)
  @IsString({ message: 'Image cover image is required' })
  imageCover?: string;

  @ValidateIf(present)
  @IsMongoId({ message: 'Invalid ID formate' })
  category?: string;
}
