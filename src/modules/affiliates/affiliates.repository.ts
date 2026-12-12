import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, type ClientSession, type Types } from 'mongoose';
import type { Lean } from '../../shared/database/lean.js';
import { Affiliate } from './entities/affiliate.schema.js';

export type AffiliateRecord = Lean<Affiliate>;

export type AffiliateWithOrders = Omit<AffiliateRecord, 'commissions'> & {
  commissions: (Omit<AffiliateRecord['commissions'][number], 'order'> & {
    order:
      | {
          _id: Types.ObjectId;
          totalOrderPrice?: number;
          status?: string;
          createdAt?: Date;
        }
      | Types.ObjectId
      | null;
  })[];
};

export type AffiliateWithUser = Omit<AffiliateRecord, 'user'> & {
  user: { _id: Types.ObjectId; name: string; email: string } | null;
};

/** Thrown by `create` when the referral code is already taken. */
export class ReferralCodeTakenError extends Error {}

@Injectable()
export class AffiliatesRepository {
  constructor(
    @InjectModel(Affiliate.name) private readonly affiliates: Model<Affiliate>,
  ) {}

  async findByUser(user: Types.ObjectId): Promise<AffiliateRecord | null> {
    return this.affiliates
      .findOne({ user })
      .select('-__v')
      .lean<AffiliateRecord>()
      .exec();
  }

  async findByUserWithOrders(
    user: Types.ObjectId,
  ): Promise<AffiliateWithOrders | null> {
    return this.affiliates
      .findOne({ user })
      .select('-__v')
      .populate({
        path: 'commissions.order',
        select: 'totalOrderPrice status createdAt',
      })
      .lean<AffiliateWithOrders>()
      .exec();
  }

  async create(
    user: Types.ObjectId,
    referralCode: string,
    session: ClientSession,
  ): Promise<void> {
    try {
      await this.affiliates.create([{ user, referralCode }], { session });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ReferralCodeTakenError();
      }
      throw error;
    }
  }

  /** Atomic: concurrent clicks are all counted. */
  async recordClick(referralCode: string): Promise<boolean> {
    const result = await this.affiliates
      .updateOne({ referralCode }, { $inc: { totalClicks: 1 } })
      .exec();
    return result.matchedCount === 1;
  }

  async listWithUsers(): Promise<AffiliateWithUser[]> {
    return this.affiliates
      .find()
      .select('-__v')
      .populate({ path: 'user', select: 'name email' })
      .lean<AffiliateWithUser[]>()
      .exec();
  }
}
