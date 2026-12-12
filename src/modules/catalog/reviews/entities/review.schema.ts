import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

/** Collection `reviews`, as the legacy model. Ratings are recomputed by ReviewsService. */
@Schema({ timestamps: true })
export class Review {
  @Prop()
  title?: string;

  @Prop({
    required: [true, 'review rating is required'],
    min: [1, 'rating must be at least 1'],
    max: [5, 'rating must be maximum 5'],
  })
  rating: number;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: [true, 'review must belong to User'],
  })
  user: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'Product',
    required: [true, 'review must belong to product'],
  })
  product: Types.ObjectId;
}

export const ReviewSchema = SchemaFactory.createForClass(Review);
