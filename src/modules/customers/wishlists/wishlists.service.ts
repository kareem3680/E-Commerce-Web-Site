import { HttpStatus, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import type { ValidationLocation } from '../../../common/exceptions/request-validation.exception.js';
import {
  presentProduct,
  type ProductResponse,
} from '../../catalog/products/product.presenter.js';
import { ProductsRepository } from '../../catalog/products/products.repository.js';
import { UsersRepository } from '../../identity/users/users.repository.js';

export interface WishlistChange {
  status: string;
  message: string;
  data: Types.ObjectId[];
}

/** The caller's wishlist, stored on their user document. */
@Injectable()
export class WishlistsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly products: ProductsRepository,
  ) {}

  async list(
    userId: Types.ObjectId,
  ): Promise<{ status: string; results: number; data: ProductResponse[] }> {
    const ids = await this.users.wishlistOf(userId);
    const found = new Map(
      (await this.products.findViews(ids)).map((p) => [String(p._id), p]),
    );
    const data = ids.flatMap((id) => {
      const product = found.get(String(id));
      return product ? [presentProduct(product)] : [];
    });
    return { status: 'success', results: data.length, data };
  }

  async add(
    userId: Types.ObjectId,
    productId: string,
  ): Promise<WishlistChange> {
    await this.assertProduct(productId, 'productId', 'body');
    const data = await this.users.changeWishlist(userId, {
      add: new Types.ObjectId(productId),
    });
    return {
      status: 'success',
      message: 'Product added successfully to your wishlist',
      data,
    };
  }

  async remove(
    userId: Types.ObjectId,
    productId: string,
  ): Promise<WishlistChange> {
    await this.assertProduct(productId, 'id', 'params');
    const data = await this.users.changeWishlist(userId, {
      remove: new Types.ObjectId(productId),
    });
    return {
      status: 'success',
      message: 'Product removed successfully from your wishlist',
      data,
    };
  }

  private async assertProduct(
    id: string,
    path: string,
    location: ValidationLocation,
  ): Promise<void> {
    if (!(await this.products.exists(id))) {
      throw RequestValidationException.field(
        path,
        'This product not available',
        {
          location,
          value: id,
          status: HttpStatus.NOT_FOUND,
        },
      );
    }
  }
}
