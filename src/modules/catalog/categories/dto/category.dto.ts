import {
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../../../common/validation/transforms.js';

const present = (_: object, value: unknown): boolean => value !== undefined;

export class CreateCategoryDto {
  @Trim()
  @IsString({ message: 'Category name is required' })
  @IsNotEmpty({ message: 'Category name is required' })
  @MinLength(3, { message: 'Category name must be at least 3 characters' })
  @MaxLength(32, { message: 'Category name must be at most 32 characters' })
  name: string;

  @ValidateIf(present)
  @IsString({ message: 'image must be a string' })
  image?: string;
}

export class UpdateCategoryDto {
  @ValidateIf(present)
  @Trim()
  @IsString({ message: 'must be at least 3 chars' })
  @MinLength(3, { message: 'must be at least 3 chars' })
  name?: string;

  @ValidateIf(present)
  @IsString({ message: 'image must be a string' })
  image?: string;
}
