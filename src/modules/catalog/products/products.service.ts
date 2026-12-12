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
import { toSlug } from '../../../common/utils/slug.js';
import { CategoriesRepository } from '../categories/categories.repository.js';
import type { CreateProductDto, UpdateProductDto } from './dto/product.dto.js';
import { presentProduct, type ProductResponse } from './product.presenter.js';
import { priceAfterDiscount, roundPrice } from './pricing.js';
import { ProductsRepository, type ProductData } from './products.repository.js';

const PRODUCTS_QUERY: ListQueryConfig = {
  searchFields: ['title', 'description'],
  filterFields: {
    title: 'string',
    slug: 'string',
    category: 'objectId',
    colors: 'string',
    price: 'number',
    priceAfterDiscount: 'number',
    discountPercentage: 'number',
    quantity: 'number',
    sold: 'number',
    ratingsAverage: 'number',
    ratingsQuantity: 'number',
  },
  selectableFields: [
    'title',
    'slug',
    'description',
    'quantity',
    'sold',
    'price',
    'discountPercentage',
    'priceAfterDiscount',
    'colors',
    'imageCover',
    'images',
    'category',
    'ratingsAverage',
    'ratingsQuantity',
    'createdAt',
    'updatedAt',
  ],
};

@Injectable()
export class ProductsService {
  constructor(
    private readonly products: ProductsRepository,
    private readonly categories: CategoriesRepository,
  ) {}

  async list(
    query: Record<string, unknown>,
  ): Promise<ListResult<ProductResponse>> {
    const listQuery = parseListQuery(query, PRODUCTS_QUERY);
    const { total, items } = await this.products.list(listQuery);
    return {
      results: items.length,
      paginationResult: paginationResult(
        total,
        listQuery.page,
        listQuery.limit,
      ),
      data: items.map(presentProduct),
    };
  }

  async get(id: string): Promise<{ data: ProductResponse }> {
    const product = await this.products.findView(id);
    if (!product) {
      throw new ApiError(
        `No document For This id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: presentProduct(product) };
  }

  async create(dto: CreateProductDto): Promise<{ data: ProductResponse }> {
    await this.assertCategory(dto.category);
    const price = roundPrice(dto.price);
    this.assertDiscountBelow(
      dto.priceAfterDiscount,
      price,
      'Product price must be lower than original price',
    );
    const discountPercentage = dto.discountPercentage ?? 0;
    const data: ProductData = {
      title: dto.title,
      slug: toSlug(dto.title),
      description: dto.description,
      quantity: dto.quantity,
      sold: dto.sold,
      price,
      discountPercentage,
      priceAfterDiscount: priceAfterDiscount(price, discountPercentage),
      colors: dto.colors ?? [],
      imageCover: dto.imageCover,
      images: dto.images ?? [],
      category: new Types.ObjectId(dto.category),
      ratingsAverage: dto.ratingsAverage,
      ratingsQuantity: dto.ratingsQuantity,
    };
    return { data: presentProduct(await this.products.create(data)) };
  }

  async update(
    id: string,
    dto: UpdateProductDto,
  ): Promise<{ data: ProductResponse }> {
    const current = await this.products.findById(id);
    if (!current) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    if (dto.category !== undefined) await this.assertCategory(dto.category);

    const price =
      dto.price === undefined ? current.price : roundPrice(dto.price);
    this.assertDiscountBelow(
      dto.priceAfterDiscount,
      price,
      `priceAfterDiscount cannot be greater than or equal to the original price ${price}`,
    );
    const discountPercentage =
      dto.discountPercentage ?? current.discountPercentage;

    const changes: Partial<ProductData> = {
      price,
      discountPercentage,
      priceAfterDiscount: priceAfterDiscount(price, discountPercentage),
    };
    if (dto.title !== undefined) {
      changes.title = dto.title;
      changes.slug = toSlug(dto.title);
    }
    if (dto.description !== undefined) changes.description = dto.description;
    if (dto.quantity !== undefined) changes.quantity = dto.quantity;
    if (dto.sold !== undefined) changes.sold = dto.sold;
    if (dto.colors !== undefined) changes.colors = dto.colors;
    if (dto.images !== undefined) changes.images = dto.images;
    if (dto.imageCover !== undefined) changes.imageCover = dto.imageCover;
    if (dto.category !== undefined)
      changes.category = new Types.ObjectId(dto.category);
    if (dto.ratingsAverage !== undefined)
      changes.ratingsAverage = dto.ratingsAverage;
    if (dto.ratingsQuantity !== undefined)
      changes.ratingsQuantity = dto.ratingsQuantity;

    await this.products.update(id, changes);
    return this.get(id);
  }

  async delete(id: string): Promise<{ msg: string }> {
    if (!(await this.products.delete(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { msg: 'document Deleted Successfully' };
  }

  private async assertCategory(categoryId: string): Promise<void> {
    if (!(await this.categories.exists(categoryId))) {
      throw RequestValidationException.field(
        'category',
        `No category found with this ID: ${categoryId}`,
        {
          value: categoryId,
          status: HttpStatus.NOT_FOUND,
        },
      );
    }
  }

  private assertDiscountBelow(
    requested: number | undefined,
    price: number,
    message: string,
  ): void {
    if (requested !== undefined && roundPrice(requested) >= price) {
      throw RequestValidationException.field('priceAfterDiscount', message, {
        value: requested,
      });
    }
  }
}
