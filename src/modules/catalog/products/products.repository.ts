import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type ClientSession, type Types } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Product } from './entities/product.schema.js';

export type ProductRecord = Lean<Product>;

/** A product as the legacy queries returned it: category name and review titles populated. */
export type ProductView = Omit<ProductRecord, 'category'> & {
  category: { name: string } | Types.ObjectId | null;
  reviews?: { title?: string }[];
};

export type ProductData = Omit<Product, 'sold' | 'ratingsQuantity'> &
  Partial<Pick<Product, 'sold' | 'ratingsQuantity'>>;

const CATEGORY = { path: 'category', select: 'name -_id' };
const REVIEWS = { path: 'reviews', select: 'title product -_id' };

@Injectable()
export class ProductsRepository {
  constructor(
    @InjectModel(Product.name) private readonly products: Model<Product>,
  ) {}

  async list(
    query: ListQuery,
  ): Promise<{ total: number; items: ProductView[] }> {
    const [total, items] = await Promise.all([
      this.products.countDocuments(query.filter).exec(),
      this.products
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .populate(CATEGORY)
        .populate(REVIEWS)
        .lean<ProductView[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async findView(id: string): Promise<ProductView | null> {
    if (!isObjectId(id)) return null;
    return this.products
      .findById(id)
      .select('-__v')
      .populate(CATEGORY)
      .populate(REVIEWS)
      .lean<ProductView>()
      .exec();
  }

  async findViews(ids: readonly Types.ObjectId[]): Promise<ProductView[]> {
    return this.products
      .find({ _id: { $in: ids } })
      .select('-__v')
      .populate(CATEGORY)
      .populate(REVIEWS)
      .lean<ProductView[]>()
      .exec();
  }

  async findById(id: string | Types.ObjectId): Promise<ProductRecord | null> {
    if (!isObjectId(String(id))) return null;
    return this.products
      .findById(id)
      .select('-__v')
      .lean<ProductRecord>()
      .exec();
  }

  async findManyByIds(
    ids: readonly Types.ObjectId[],
  ): Promise<ProductRecord[]> {
    return this.products
      .find({ _id: { $in: ids } })
      .select('-__v')
      .lean<ProductRecord[]>()
      .exec();
  }

  async exists(id: string): Promise<boolean> {
    return (
      isObjectId(id) &&
      (await this.products.exists({ _id: id }).exec()) !== null
    );
  }

  async create(data: ProductData): Promise<ProductRecord> {
    const created = await this.products.create(data);
    const { __v: _version, ...product } = created.toObject<
      ProductRecord & { __v?: number }
    >();
    return product;
  }

  async update(id: string, changes: Partial<ProductData>): Promise<boolean> {
    if (!isObjectId(id)) return false;
    const result = await this.products
      .updateOne({ _id: id }, { $set: changes }, { runValidators: true })
      .exec();
    return result.matchedCount === 1;
  }

  async delete(id: string): Promise<boolean> {
    if (!isObjectId(id)) return false;
    return (await this.products.findByIdAndDelete(id).exec()) !== null;
  }

  async setRatings(
    id: Types.ObjectId,
    average: number,
    quantity: number,
  ): Promise<void> {
    await this.products
      .updateOne(
        { _id: id },
        { $set: { ratingsAverage: average, ratingsQuantity: quantity } },
      )
      .exec();
  }

  /**
   * Takes `quantity` of each product out of stock and adds it to `sold`, inside the
   * caller's transaction. Legacy did the same `$inc` with no stock floor.
   */
  async recordSale(
    items: readonly { product: Types.ObjectId; quantity: number }[],
    session: ClientSession,
  ): Promise<void> {
    if (items.length === 0) return;
    await this.products.bulkWrite(
      items.map((item) => ({
        updateOne: {
          filter: { _id: item.product },
          update: { $inc: { quantity: -item.quantity, sold: item.quantity } },
        },
      })),
      { session },
    );
  }
}
