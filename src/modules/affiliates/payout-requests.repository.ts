import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type Types } from 'mongoose';
import { isObjectId } from '../../common/utils/object-id.js';
import type { Lean } from '../../shared/database/lean.js';
import {
  CommissionPayoutRequest,
  type PayoutStatus,
} from './entities/commission-payout-request.schema.js';

export type PayoutRequestRecord = Lean<CommissionPayoutRequest>;

@Injectable()
export class PayoutRequestsRepository {
  constructor(
    @InjectModel(CommissionPayoutRequest.name)
    private readonly requests: Model<CommissionPayoutRequest>,
  ) {}

  /** Newest first, with the affiliate and its user's name and email. */
  async listWithAffiliates(): Promise<PayoutRequestRecord[]> {
    return this.requests
      .find()
      .select('-__v')
      .sort({ createdAt: -1 })
      .populate({
        path: 'affiliate',
        populate: { path: 'user', select: 'name email' },
      })
      .lean<PayoutRequestRecord[]>()
      .exec();
  }

  async findById(id: string): Promise<PayoutRequestRecord | null> {
    if (!isObjectId(id)) return null;
    return this.requests
      .findById(id)
      .select('-__v')
      .lean<PayoutRequestRecord>()
      .exec();
  }

  /**
   * Moves the request on only if it is still in `from`: two accountants acting at once
   * cannot both succeed.
   */
  async transition(
    id: string,
    from: PayoutStatus,
    changes: {
      status: PayoutStatus;
      reviewedBy?: Types.ObjectId;
      notes?: string;
    },
  ): Promise<PayoutRequestRecord | null> {
    return this.requests
      .findOneAndUpdate(
        { _id: id, status: from },
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .select('-__v')
      .lean<PayoutRequestRecord>()
      .exec();
  }
}
