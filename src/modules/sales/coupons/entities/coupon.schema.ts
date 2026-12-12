import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/** Collection `coupons`, as the legacy model (no timestamps). */
@Schema()
export class Coupon {
  @Prop({
    required: [true, 'Coupon code is required'],
    unique: true,
    trim: true,
  })
  code: string;

  @Prop({
    required: [true, 'Coupon discount is required'],
    min: [0, 'Discount must be at least 0'],
    max: [100, 'Discount must be maximum 100'],
  })
  discount: number;

  @Prop({ required: [true, 'Coupon expire is required'] })
  expire: Date;
}

export const CouponSchema = SchemaFactory.createForClass(Coupon);
