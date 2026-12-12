import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo, type ClientSession, type Types } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Order, type OrderStatus } from './entities/order.schema.js';

export type OrderRecord = Lean<Order>;

/** As the legacy find hook returned it: customer contact and product title/cover populated. */
export type OrderView = Omit<OrderRecord, 'customer' | 'items'> & {
  customer:
    | { name: string; email: string; addresses?: unknown[] }
    | Types.ObjectId
    | null;
  items: (Omit<OrderRecord['items'][number], 'product'> & {
    product:
      | { _id: Types.ObjectId; title: string; imageCover: string }
      | Types.ObjectId
      | null;
  })[];
};

export type NewOrder = Omit<Order, 'isPaid' | 'status'> &
  Partial<Pick<Order, 'isPaid' | 'status'>>;

const CUSTOMER = { path: 'customer', select: 'name email addresses -_id' };
const PRODUCTS = { path: 'items.product', select: 'title imageCover' };

/** Thrown by `create` when an order already exists for the Paymob order. */
export class DuplicatePaymobOrderError extends Error {}

@Injectable()
export class OrdersRepository {
  constructor(@InjectModel(Order.name) private readonly orders: Model<Order>) {}

  async list(query: ListQuery): Promise<{ total: number; items: OrderView[] }> {
    const [total, items] = await Promise.all([
      this.orders.countDocuments(query.filter).exec(),
      this.orders
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .populate(CUSTOMER)
        .populate(PRODUCTS)
        .lean<OrderView[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async findView(id: string | Types.ObjectId): Promise<OrderView | null> {
    if (!isObjectId(String(id))) return null;
    return this.orders
      .findById(id)
      .select('-__v')
      .populate(CUSTOMER)
      .populate(PRODUCTS)
      .lean<OrderView>()
      .exec();
  }

  async existsForPaymobOrder(paymobOrderId: string): Promise<boolean> {
    return (await this.orders.exists({ paymobOrderId }).exec()) !== null;
  }

  async create(
    data: NewOrder,
    session: ClientSession,
  ): Promise<Types.ObjectId> {
    try {
      const [created] = await this.orders.create([data], { session });
      if (!created) throw new Error('Order was not created');
      return created._id;
    } catch (error) {
      if (
        error instanceof mongo.MongoServerError &&
        error.code === 11000 &&
        data.paymobOrderId
      ) {
        throw new DuplicatePaymobOrderError();
      }
      throw error;
    }
  }

  async update(
    id: string,
    changes: {
      status?: OrderStatus;
      isPaid?: boolean;
      paidAt?: Date;
      deliveredAt?: Date;
    },
  ): Promise<boolean> {
    if (!isObjectId(id)) return false;
    const result = await this.orders
      .updateOne({ _id: id }, { $set: changes }, { runValidators: true })
      .exec();
    return result.matchedCount === 1;
  }

  async delete(id: string): Promise<boolean> {
    if (!isObjectId(id)) return false;
    return (await this.orders.findByIdAndDelete(id).exec()) !== null;
  }

  async findViews(ids: readonly Types.ObjectId[]): Promise<OrderView[]> {
    return this.orders
      .find({ _id: { $in: ids } })
      .select('-__v')
      .sort({ createdAt: -1 })
      .populate(CUSTOMER)
      .populate(PRODUCTS)
      .lean<OrderView[]>()
      .exec();
  }

  /** Paid orders with the payer's name and email, newest first, and their revenue. */
  async paidOrdersReport(): Promise<{
    totalRevenue: number;
    orders: OrderView[];
  }> {
    const [orders, [totals]] = await Promise.all([
      this.orders
        .find({ isPaid: true })
        .select('-__v')
        .sort({ createdAt: -1 })
        .populate({ path: 'customer', select: 'name email' })
        .populate(PRODUCTS)
        .lean<OrderView[]>()
        .exec(),
      this.orders
        .aggregate<{ totalRevenue: number }>([
          { $match: { isPaid: true } },
          { $group: { _id: null, totalRevenue: { $sum: '$totalOrderPrice' } } },
        ])
        .exec(),
    ]);
    return { totalRevenue: totals?.totalRevenue ?? 0, orders };
  }
}
