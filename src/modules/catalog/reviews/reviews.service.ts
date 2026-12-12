import { HttpStatus, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
  type ListResult,
} from '../../../common/query/list-query.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { ProductsRepository } from '../products/products.repository.js';
import type { CreateReviewDto, UpdateReviewDto } from './dto/review.dto.js';
import { ReviewsRepository, type ReviewView } from './reviews.repository.js';

const REVIEWS_QUERY: ListQueryConfig = {
  searchFields: ['title'],
  filterFields: {
    rating: 'number',
    user: 'objectId',
    product: 'objectId',
    title: 'string',
  },
  selectableFields: [
    'title',
    'rating',
    'user',
    'product',
    'createdAt',
    'updatedAt',
  ],
};

@Injectable()
export class ReviewsService {
  constructor(
    private readonly reviews: ReviewsRepository,
    private readonly products: ProductsRepository,
  ) {}

  async list(
    query: Record<string, unknown>,
    productId?: string,
  ): Promise<ListResult<ReviewView>> {
    const scope: Record<string, unknown> = {};
    if (productId !== undefined) {
      if (!(await this.products.exists(productId))) {
        throw RequestValidationException.field(
          'productId',
          `No document For This Id: ${productId}`,
          {
            location: 'params',
            value: productId,
            status: HttpStatus.NOT_FOUND,
          },
        );
      }
      scope.product = new Types.ObjectId(productId);
    }
    const listQuery = parseListQuery(query, REVIEWS_QUERY, scope);
    const { total, items } = await this.reviews.list(listQuery);
    return {
      results: items.length,
      paginationResult: paginationResult(
        total,
        listQuery.page,
        listQuery.limit,
      ),
      data: items,
    };
  }

  async get(id: string): Promise<{ data: ReviewView }> {
    const review = await this.reviews.findView(id);
    if (!review) {
      throw new ApiError(
        `No document For This id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: review };
  }

  /** The author is always the caller: a `user` in the body is ignored (D-09). */
  async create(
    user: AuthUser,
    dto: CreateReviewDto,
    productId?: string,
  ): Promise<{ data: ReviewView }> {
    const target = dto.product ?? productId;
    if (target === undefined) {
      throw RequestValidationException.field(
        'product',
        'Invalid product Id Format',
      );
    }
    if (!(await this.products.exists(target))) {
      throw RequestValidationException.field(
        'product',
        `No document For This Id: ${target}`,
        {
          value: target,
          status: HttpStatus.NOT_FOUND,
        },
      );
    }
    const product = new Types.ObjectId(target);
    if (await this.reviews.existsFor(user._id, product)) {
      throw RequestValidationException.field(
        'product',
        'You are already reviewed to this product',
        {
          value: target,
        },
      );
    }
    const id = await this.reviews.create({
      title: dto.title,
      rating: dto.rating,
      user: user._id,
      product,
    });
    await this.refreshRatings(product);
    return this.get(String(id));
  }

  /** Only the author may edit, and only the title and rating (D-10). */
  async update(
    user: AuthUser,
    id: string,
    dto: UpdateReviewDto,
  ): Promise<{ data: ReviewView }> {
    const review = await this.reviews.findById(id);
    if (!review) {
      throw RequestValidationException.field('id', 'Review not found', {
        location: 'params',
        value: id,
        status: HttpStatus.NOT_FOUND,
      });
    }
    if (!review.user.equals(user._id)) {
      throw RequestValidationException.field(
        'id',
        'Unauthorized to update this review',
        {
          location: 'params',
          value: id,
          status: HttpStatus.FORBIDDEN,
        },
      );
    }
    await this.reviews.update(id, {
      rating: dto.rating,
      ...(dto.title !== undefined ? { title: dto.title } : {}),
    });
    await this.refreshRatings(review.product);
    return this.get(id);
  }

  /** The author or an admin (D-10). */
  async delete(user: AuthUser, id: string): Promise<{ msg: string }> {
    const review = await this.reviews.findById(id);
    if (!review) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    if (user.role !== 'admin' && !review.user.equals(user._id)) {
      throw RequestValidationException.field(
        'id',
        'Unauthorized to delete this review',
        {
          location: 'params',
          value: id,
          status: HttpStatus.FORBIDDEN,
        },
      );
    }
    if (await this.reviews.delete(id))
      await this.refreshRatings(review.product);
    return { msg: 'document Deleted Successfully' };
  }

  private async refreshRatings(product: Types.ObjectId): Promise<void> {
    const { average, quantity } = await this.reviews.ratingsOf(product);
    await this.products.setRatings(product, average, quantity);
  }
}
