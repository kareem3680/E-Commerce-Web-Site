import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
  type ListResult,
} from '../../../common/query/list-query.js';
import type { Coupon } from './entities/coupon.schema.js';
import { CouponsRepository, type CouponRecord } from './coupons.repository.js';
import type { CreateCouponDto, UpdateCouponDto } from './dto/coupon.dto.js';
import { parseExpiry } from './expiry.js';

const COUPONS_QUERY: ListQueryConfig = {
  searchFields: ['code'],
  filterFields: { code: 'string', discount: 'number', expire: 'date' },
  selectableFields: ['code', 'discount', 'expire'],
};

@Injectable()
export class CouponsService {
  constructor(private readonly coupons: CouponsRepository) {}

  async list(
    query: Record<string, unknown>,
  ): Promise<ListResult<CouponRecord>> {
    const listQuery = parseListQuery(query, COUPONS_QUERY);
    const { total, items } = await this.coupons.list(listQuery);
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

  async get(id: string): Promise<{ data: CouponRecord }> {
    const coupon = await this.coupons.findById(id);
    if (!coupon) {
      throw new ApiError(
        `No document For This id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: coupon };
  }

  async create(dto: CreateCouponDto): Promise<{ data: CouponRecord }> {
    await this.assertCodeFree(dto.code);
    const data = await this.coupons.create({
      code: dto.code,
      discount: dto.discount,
      expire: this.futureExpiry(dto.expire),
    });
    return { data };
  }

  async update(
    id: string,
    dto: UpdateCouponDto,
  ): Promise<{ data: CouponRecord }> {
    if (!(await this.coupons.findById(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    const changes: Partial<Coupon> = {};
    if (dto.code !== undefined) {
      await this.assertCodeFree(dto.code, id);
      changes.code = dto.code;
    }
    if (dto.discount !== undefined) changes.discount = dto.discount;
    if (dto.expire !== undefined)
      changes.expire = this.futureExpiry(dto.expire);

    const coupon = await this.coupons.update(id, changes);
    if (!coupon) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: coupon };
  }

  async delete(id: string): Promise<{ msg: string }> {
    if (!(await this.coupons.delete(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { msg: 'document Deleted Successfully' };
  }

  private async assertCodeFree(code: string, exceptId?: string): Promise<void> {
    if (await this.coupons.codeExists(code, exceptId)) {
      throw RequestValidationException.field('code', 'code already exists', {
        value: code,
      });
    }
  }

  private futureExpiry(value: string): Date {
    const expire = parseExpiry(value);
    if (!expire) {
      throw RequestValidationException.field(
        'expire',
        'expire must be a valid date in the format MM/DD/YYYY',
        {
          value,
        },
      );
    }
    if (expire < new Date()) {
      throw RequestValidationException.field(
        'expire',
        'expire must be a future date',
        { value },
      );
    }
    return expire;
  }
}
