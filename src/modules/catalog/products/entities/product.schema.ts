import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

/** Collection `products`, as the legacy model. `priceAfterDiscount` is derived (see pricing.ts). */
@Schema({
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true },
})
export class Product {
  @Prop({
    required: [true, 'product title is required'],
    trim: true,
    minlength: [3, 'Too short product name'],
    maxlength: [100, 'Too long product name'],
  })
  title: string;

  @Prop({ required: true, lowercase: true })
  slug: string;

  @Prop({
    required: [true, 'product description is required'],
    minlength: [10, 'Too short product description'],
    maxlength: [500, 'Too long product description'],
  })
  description: string;

  @Prop({
    required: [true, 'product quantity is required'],
    min: [1, 'Quantity must be at least 1'],
  })
  quantity: number;

  @Prop({ default: 0 })
  sold: number;

  @Prop({
    required: [true, 'product price is required'],
    max: [250000, 'Too long product Price'],
  })
  price: number;

  @Prop({
    min: [0, 'Too short product discountPercentage'],
    max: [100, 'Too long product discountPercentage'],
    default: 0,
  })
  discountPercentage: number;

  @Prop({ max: [2000000, 'Too long product PriceAfterDiscount'], default: 0 })
  priceAfterDiscount: number;

  @Prop({ type: [String] })
  colors: string[];

  @Prop({ required: [true, 'Image cover image is required'] })
  imageCover: string;

  @Prop({ type: [String] })
  images: string[];

  @Prop({
    type: Types.ObjectId,
    ref: 'Category',
    required: [true, 'Product must belong to main category'],
  })
  category: Types.ObjectId;

  @Prop({
    min: [1, 'rating must be above or equal 1'],
    max: [5, 'rating must be below or equal 5'],
  })
  ratingsAverage?: number;

  @Prop({ default: 0 })
  ratingsQuantity: number;
}

export const ProductSchema = SchemaFactory.createForClass(Product);

ProductSchema.virtual('reviews', {
  ref: 'Review',
  localField: '_id',
  foreignField: 'product',
});
