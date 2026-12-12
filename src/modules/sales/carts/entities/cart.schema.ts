import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema()
export class CartItem {
  @Prop({ type: Types.ObjectId, ref: 'Product' })
  product: Types.ObjectId;

  @Prop({ default: 1 })
  quantity: number;

  @Prop()
  color?: string;

  /** The product's price when it was added. */
  @Prop()
  price: number;
}
export const CartItemSchema = SchemaFactory.createForClass(CartItem);

/** Collection `carts`, as the legacy model. */
@Schema({ timestamps: true })
export class Cart {
  @Prop({ type: [CartItemSchema], default: [] })
  cartItems: (CartItem & { _id: Types.ObjectId })[];

  @Prop({ type: Types.ObjectId, ref: 'User' })
  user: Types.ObjectId;

  @Prop()
  totalPrice?: number;

  @Prop()
  totalPriceAfterDiscount?: number;

  @Prop()
  paymobOrderId?: string;
}

export const CartSchema = SchemaFactory.createForClass(Cart);

/**
 * Unique only when set. Legacy declared a plain unique index, which treats every cart
 * without a Paymob order as the same `null` key (D-18); scripts/migrations drops it.
 */
CartSchema.index(
  { paymobOrderId: 1 },
  {
    name: 'paymobOrderId_unique_when_set',
    unique: true,
    partialFilterExpression: { paymobOrderId: { $type: 'string' } },
  },
);
CartSchema.index({ user: 1 });
