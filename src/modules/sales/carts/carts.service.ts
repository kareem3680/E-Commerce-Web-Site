import { HttpStatus, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { ProductsRepository } from '../../catalog/products/products.repository.js';
import { CouponsRepository } from '../coupons/coupons.repository.js';
import { cartTotal, discountedTotal } from './cart-pricing.js';
import {
  CartChangedError,
  CartsRepository,
  copyItem,
  type CartItemData,
  type CartRecord,
} from './carts.repository.js';

const NO_CART = 'No cart found for this user';
const MAX_ATTEMPTS = 3;

export interface CartResponse {
  status: string;
  results?: number;
  message?: string;
  data: CartRecord;
}

/** The caller's cart: every operation is scoped to the authenticated user. */
@Injectable()
export class CartsService {
  constructor(
    private readonly carts: CartsRepository,
    private readonly products: ProductsRepository,
    private readonly coupons: CouponsRepository,
  ) {}

  async get(user: Types.ObjectId): Promise<CartResponse> {
    const cart = await this.requireCart(user);
    return { status: 'success', results: cart.cartItems.length, data: cart };
  }

  async add(
    user: Types.ObjectId,
    productId: string,
    color?: string,
  ): Promise<CartResponse> {
    const product = await this.products.findById(productId);
    if (!product) {
      throw new ApiError(
        `No product found for this id: ${productId}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const cart = await this.withRetry(async () => {
      const current = await this.carts.findByUser(user);
      const fresh: CartItemData = {
        product: product._id,
        color,
        price: product.price,
        quantity: 1,
      };
      if (!current) return this.carts.create(user, [fresh], cartTotal([fresh]));

      const items: CartItemData[] = current.cartItems.map(copyItem);
      const existing = items.find(
        (item) => item.product.equals(product._id) && item.color === color,
      );
      if (existing) existing.quantity += 1;
      else items.push(fresh);
      return this.carts.replaceContents(current, {
        items,
        totalPrice: cartTotal(items),
      });
    });
    return {
      status: 'success',
      results: cart.cartItems.length,
      message: 'Product added to cart',
      data: cart,
    };
  }

  async updateQuantity(
    user: Types.ObjectId,
    itemId: string,
    quantity: number,
  ): Promise<CartResponse> {
    const cart = await this.withRetry(async () => {
      const current = await this.requireCart(user);
      const items: CartItemData[] = current.cartItems.map(copyItem);
      const item = items.find((candidate) => String(candidate._id) === itemId);
      if (!item)
        throw new ApiError('Product not found in cart', HttpStatus.NOT_FOUND);
      item.quantity = quantity;
      return this.carts.replaceContents(current, {
        items,
        totalPrice: cartTotal(items),
      });
    });
    return {
      status: 'success',
      results: cart.cartItems.length,
      message: 'Product quantity updated',
      data: cart,
    };
  }

  async removeItem(
    user: Types.ObjectId,
    itemId: string,
  ): Promise<CartResponse> {
    const cart = await this.withRetry(async () => {
      const current = await this.requireCart(user);
      const items = current.cartItems.filter(
        (item) => String(item._id) !== itemId,
      );
      return this.carts.replaceContents(current, {
        items,
        totalPrice: cartTotal(items),
      });
    });
    return {
      status: 'success',
      message: 'Product removed from cart',
      data: cart,
    };
  }

  async clear(
    user: Types.ObjectId,
  ): Promise<{ status: string; message: string }> {
    await this.carts.deleteByUser(user);
    return { status: 'success', message: 'cart cleared successfully' };
  }

  /** `code` is required: legacy matched any valid coupon when it was missing (D-13). */
  async applyCoupon(user: Types.ObjectId, code: string): Promise<CartResponse> {
    const coupon = await this.coupons.findUsable(code, new Date());
    if (!coupon)
      throw new ApiError(
        'Invalid or expired coupon code',
        HttpStatus.BAD_REQUEST,
      );
    const cart = await this.withRetry(async () => {
      const current = await this.requireCart(user);
      const totalPrice = current.totalPrice ?? cartTotal(current.cartItems);
      return this.carts.replaceContents(current, {
        items: current.cartItems,
        totalPrice,
        totalPriceAfterDiscount: discountedTotal(totalPrice, coupon.discount),
      });
    });
    return {
      status: 'success',
      results: cart.cartItems.length,
      message: 'Coupon applied successfully',
      data: cart,
    };
  }

  private async requireCart(user: Types.ObjectId): Promise<CartRecord> {
    const cart = await this.carts.findByUser(user);
    if (!cart) throw new ApiError(NO_CART, HttpStatus.NOT_FOUND);
    return cart;
  }

  private async withRetry(
    operation: () => Promise<CartRecord>,
  ): Promise<CartRecord> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await operation();
      } catch (error) {
        if (!(error instanceof CartChangedError)) throw error;
        if (attempt >= MAX_ATTEMPTS) {
          throw new ApiError(
            'Cart was changed by another request, please retry',
            HttpStatus.CONFLICT,
          );
        }
      }
    }
  }
}
