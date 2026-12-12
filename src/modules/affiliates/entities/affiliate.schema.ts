import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema()
export class Commission {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  order: Types.ObjectId;

  @Prop({ required: true })
  amount: number;

  @Prop({ default: Date.now })
  createdAt: Date;
}
export const CommissionSchema = SchemaFactory.createForClass(Commission);

/** Collection `affiliates`, as the legacy model. */
@Schema({ timestamps: true, collection: 'affiliates' })
export class Affiliate {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user: Types.ObjectId;

  @Prop({ required: true, unique: true })
  referralCode: string;

  @Prop({ default: 0 }) totalClicks: number;
  @Prop({ default: 0 }) totalConversions: number;
  @Prop({ default: 0 }) totalCommission: number;

  @Prop({ type: [CommissionSchema], default: [] })
  commissions: (Commission & { _id: Types.ObjectId })[];
}

export const AffiliateSchema = SchemaFactory.createForClass(Affiliate);
AffiliateSchema.index({ user: 1 });
