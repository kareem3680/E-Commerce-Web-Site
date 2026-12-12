import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type ClientSession, type Types } from 'mongoose';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Cart, type CartItem } from './entities/cart.schema.js';

export type CartRecord = Lean<Cart>;
export interface CartItemData {
  _id?: Types.ObjectId;
  product: Types.ObjectId;
  quantity: number;
  color?: string;
  price: number;
}

/** A mutable copy of a stored item, with only the cart item fields. */
export function copyItem(
  item: CartItem & { _id?: Types.ObjectId },
): CartItemData {
  return {
    _id: item._id,
    product: item.product,
    quantity: item.quantity,
    color: item.color,
    price: item.price,
  };
}

/** Thrown when a cart changed between read and write: the caller retries. */
export class CartChangedError extends Error {}

@Injectable()
export class CartsRepository {
  constructor(@InjectModel(Cart.name) private readonly carts: Model<Cart>) {}

  async findByUser(user: Types.ObjectId): Promise<CartRecord | null> {
    return this.carts
      .findOne({ user })
      .select('-__v')
      .lean<CartRecord>()
      .exec();
  }

  /** The cart only when it belongs to `user`. */
  async findOwned(
    id: string,
    user: Types.ObjectId,
  ): Promise<CartRecord | null> {
    if (!isObjectId(id)) return null;
    return this.carts
      .findOne({ _id: id, user })
      .select('-__v')
      .lean<CartRecord>()
      .exec();
  }

  async findByPaymobOrderId(paymobOrderId: string): Promise<CartRecord | null> {
    return this.carts
      .findOne({ paymobOrderId })
      .select('-__v')
      .lean<CartRecord>()
      .exec();
  }

  async create(
    user: Types.ObjectId,
    items: CartItemData[],
    totalPrice: number,
  ): Promise<CartRecord> {
    const created = await this.carts.create({
      user,
      cartItems: items,
      totalPrice,
    });
    const { __v: _version, ...cart } = created.toObject<
      CartRecord & { __v?: number }
    >();
    return cart;
  }

  /**
   * Replaces the items and totals, only if the cart is unchanged since `seen` was read
   * (optimistic concurrency on `updatedAt`): concurrent edits can't overwrite each other.
   */
  async replaceContents(
    seen: CartRecord,
    contents: {
      items: CartItemData[];
      totalPrice: number;
      totalPriceAfterDiscount?: number;
    },
  ): Promise<CartRecord> {
    const update =
      contents.totalPriceAfterDiscount === undefined
        ? {
            $set: {
              cartItems: contents.items,
              totalPrice: contents.totalPrice,
            },
            $unset: { totalPriceAfterDiscount: '' },
          }
        : {
            $set: {
              cartItems: contents.items,
              totalPrice: contents.totalPrice,
              totalPriceAfterDiscount: contents.totalPriceAfterDiscount,
            },
          };
    const cart = await this.carts
      .findOneAndUpdate({ _id: seen._id, updatedAt: seen.updatedAt }, update, {
        returnDocument: 'after',
        runValidators: true,
      })
      .select('-__v')
      .lean<CartRecord>()
      .exec();
    if (!cart) throw new CartChangedError();
    return cart;
  }

  async setPaymobOrderId(
    id: Types.ObjectId,
    paymobOrderId: string,
  ): Promise<void> {
    await this.carts.updateOne({ _id: id }, { $set: { paymobOrderId } }).exec();
  }

  async deleteByUser(user: Types.ObjectId): Promise<void> {
    await this.carts.deleteOne({ user }).exec();
  }

  /** Deletes the cart inside the caller's transaction; false if it was already gone. */
  async deleteInSession(
    id: Types.ObjectId,
    session: ClientSession,
  ): Promise<boolean> {
    const result = await this.carts.deleteOne({ _id: id }, { session }).exec();
    return result.deletedCount === 1;
  }
}
