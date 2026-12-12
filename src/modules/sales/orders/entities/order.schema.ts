import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const PAYMENT_METHODS = [
  'cash on delivery',
  'online payment',
  'Paymob',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ORDER_STATUSES = [
  'pending',
  'Approved',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

@Schema()
export class OrderItem {
  @Prop({ type: Types.ObjectId, ref: 'Product' })
  product: Types.ObjectId;

  @Prop({ default: 1 })
  quantity: number;

  @Prop()
  color?: string;

  @Prop()
  price: number;
}
export const OrderItemSchema = SchemaFactory.createForClass(OrderItem);

@Schema({ _id: false })
export class ShippingAddress {
  @Prop() details?: string;
  @Prop() phone?: string;
  @Prop() city?: string;
  @Prop() country?: string;
  @Prop() postalCode?: string;
}
export const ShippingAddressSchema =
  SchemaFactory.createForClass(ShippingAddress);

/**
 * Collection `orders`, as the legacy model, plus two additive fields: `shippingAddress`
 * (legacy set it from Paymob but the schema dropped it) and `paymobOrderId` (webhook
 * idempotency).
 */
@Schema({ timestamps: true })
export class Order {
  @Prop({ type: Types.ObjectId, ref: 'User' })
  customer: Types.ObjectId;

  @Prop({ type: [OrderItemSchema], default: [] })
  items: (OrderItem & { _id?: Types.ObjectId })[];

  @Prop({ type: ShippingAddressSchema })
  shippingAddress?: ShippingAddress;

  @Prop()
  cartPrice: number;

  @Prop({ default: 0 })
  taxes: number;

  @Prop({ default: 0 })
  shipping: number;

  @Prop()
  totalOrderPrice: number;

  @Prop({
    type: String,
    enum: PAYMENT_METHODS,
    default: 'cash on delivery',
    required: [true, 'Payment method is required'],
  })
  paymentMethod: PaymentMethod;

  @Prop({ default: false })
  isPaid: boolean;

  @Prop()
  paidAt?: Date;

  @Prop({ type: String, enum: ORDER_STATUSES, default: 'pending' })
  status: OrderStatus;

  @Prop()
  deliveredAt?: Date;

  @Prop()
  paymobOrderId?: string;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

OrderSchema.index(
  { paymobOrderId: 1 },
  {
    name: 'paymobOrderId_unique_when_set',
    unique: true,
    partialFilterExpression: { paymobOrderId: { $type: 'string' } },
  },
);
OrderSchema.index({ customer: 1, createdAt: -1 });
