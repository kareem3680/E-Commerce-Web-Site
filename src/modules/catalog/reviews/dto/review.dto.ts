import { Type } from 'class-transformer';
import {
  IsMongoId,
  IsNumber,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';

const present = (_: object, value: unknown): boolean => value !== undefined;

export class UpdateReviewDto {
  @ValidateIf(present)
  @IsString({ message: 'title must be a string' })
  title?: string;

  @Type(() => Number)
  @IsNumber({}, { message: 'rating must be between 1 and 5' })
  @Min(1, { message: 'rating must be between 1 and 5' })
  @Max(5, { message: 'rating must be between 1 and 5' })
  rating: number;
}

export class CreateReviewDto extends UpdateReviewDto {
  /** Required unless the route is nested under `/products/:productId`. */
  @ValidateIf(present)
  @IsMongoId({ message: 'Invalid product Id Format' })
  product?: string;
}
