import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type Types } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import { Coupon } from './entities/coupon.schema.js';

export type CouponRecord = { [K in keyof Coupon]: Coupon[K] } & {
  _id: Types.ObjectId;
};

@Injectable()
export class CouponsRepository {
  constructor(
    @InjectModel(Coupon.name) private readonly coupons: Model<Coupon>,
  ) {}

  async list(
    query: ListQuery,
  ): Promise<{ total: number; items: CouponRecord[] }> {
    const [total, items] = await Promise.all([
      this.coupons.countDocuments(query.filter).exec(),
      this.coupons
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean<CouponRecord[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async findById(id: string): Promise<CouponRecord | null> {
    if (!isObjectId(id)) return null;
    return this.coupons.findById(id).select('-__v').lean<CouponRecord>().exec();
  }

  /** A coupon that can still be used `now`. */
  async findUsable(code: string, now: Date): Promise<CouponRecord | null> {
    return this.coupons
      .findOne({ code, expire: { $gt: now } })
      .select('-__v')
      .lean<CouponRecord>()
      .exec();
  }

  async codeExists(code: string, exceptId?: string): Promise<boolean> {
    const filter: Record<string, unknown> = { code };
    if (exceptId) filter._id = { $ne: exceptId };
    return (await this.coupons.exists(filter).exec()) !== null;
  }

  async create(data: Coupon): Promise<CouponRecord> {
    const created = await this.coupons.create(data);
    const { __v: _version, ...coupon } = created.toObject<
      CouponRecord & { __v?: number }
    >();
    return coupon;
  }

  async update(
    id: string,
    changes: Partial<Coupon>,
  ): Promise<CouponRecord | null> {
    if (!isObjectId(id)) return null;
    return this.coupons
      .findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .select('-__v')
      .lean<CouponRecord>()
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    if (!isObjectId(id)) return false;
    return (await this.coupons.findByIdAndDelete(id).exec()) !== null;
  }
}
