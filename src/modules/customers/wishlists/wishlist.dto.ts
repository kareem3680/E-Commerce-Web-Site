import { IsMongoId } from 'class-validator';

export class AddToWishlistDto {
  @IsMongoId({ message: 'Invalid product Id Format' })
  productId: string;
}
