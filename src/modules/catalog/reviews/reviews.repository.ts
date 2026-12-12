import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Review } from './entities/review.schema.js';

export type ReviewRecord = Lean<Review>;

/** As the legacy find hook returned it: the author's name populated. */
export type ReviewView = Omit<ReviewRecord, 'user'> & {
  user: { _id: Types.ObjectId; name: string } | Types.ObjectId | null;
};

const AUTHOR = { path: 'user', select: 'name' };

@Injectable()
export class ReviewsRepository {
  constructor(
    @InjectModel(Review.name) private readonly reviews: Model<Review>,
  ) {}

  async list(
    query: ListQuery,
  ): Promise<{ total: number; items: ReviewView[] }> {
    const [total, items] = await Promise.all([
      this.reviews.countDocuments(query.filter).exec(),
      this.reviews
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .populate(AUTHOR)
        .lean<ReviewView[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async findView(id: string | Types.ObjectId): Promise<ReviewView | null> {
    if (!isObjectId(String(id))) return null;
    return this.reviews
      .findById(id)
      .select('-__v')
      .populate(AUTHOR)
      .lean<ReviewView>()
      .exec();
  }

  async findById(id: string): Promise<ReviewRecord | null> {
    if (!isObjectId(id)) return null;
    return this.reviews.findById(id).select('-__v').lean<ReviewRecord>().exec();
  }

  async existsFor(
    user: Types.ObjectId,
    product: Types.ObjectId,
  ): Promise<boolean> {
    return (await this.reviews.exists({ user, product }).exec()) !== null;
  }

  async create(
    data: Pick<Review, 'title' | 'rating' | 'user' | 'product'>,
  ): Promise<Types.ObjectId> {
    const created = await this.reviews.create(data);
    return created._id;
  }

  async update(
    id: string,
    changes: Partial<Pick<Review, 'title' | 'rating'>>,
  ): Promise<void> {
    await this.reviews
      .updateOne({ _id: id }, { $set: changes }, { runValidators: true })
      .exec();
  }

  async delete(id: string): Promise<ReviewRecord | null> {
    if (!isObjectId(id)) return null;
    return this.reviews.findByIdAndDelete(id).lean<ReviewRecord>().exec();
  }

  async ratingsOf(
    product: Types.ObjectId,
  ): Promise<{ average: number; quantity: number }> {
    const [result] = await this.reviews
      .aggregate<{ average: number; quantity: number }>([
        { $match: { product } },
        {
          $group: {
            _id: '$product',
            average: { $avg: '$rating' },
            quantity: { $sum: 1 },
          },
        },
      ])
      .exec();
    return result ?? { average: 0, quantity: 0 };
  }
}
