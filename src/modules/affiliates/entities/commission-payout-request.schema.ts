import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const PAYOUT_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'paid',
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** Collection `commissionpayoutrequests`, as the legacy model. */
@Schema({ timestamps: true, collection: 'commissionpayoutrequests' })
export class CommissionPayoutRequest {
  @Prop({ type: Types.ObjectId, ref: 'Affiliate', required: true })
  affiliate: Types.ObjectId;

  @Prop({ required: true })
  amount: number;

  @Prop({ type: String, enum: PAYOUT_STATUSES, default: 'pending' })
  status: PayoutStatus;

  /** The accountant who reviewed it. */
  @Prop({ type: Types.ObjectId, ref: 'User' })
  reviewedBy?: Types.ObjectId;

  @Prop()
  notes?: string;
}

export const CommissionPayoutRequestSchema = SchemaFactory.createForClass(
  CommissionPayoutRequest,
);
