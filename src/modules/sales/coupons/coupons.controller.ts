import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { CouponsService } from './coupons.service.js';
import { CreateCouponDto, UpdateCouponDto } from './dto/coupon.dto.js';

const couponId = new ParseObjectIdPipe('Invalid Coupon Id Format');

/** Every route is admin-only: `GET /:id` was public in legacy and exposed coupon codes (D-12). */
@Can(RolesPolicy, 'admin')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.coupons.list(query);
  }

  @Post()
  create(@Body() dto: CreateCouponDto) {
    return this.coupons.create(dto);
  }

  @Get(':id')
  get(@Param('id', couponId) id: string) {
    return this.coupons.get(id);
  }

  @Put(':id')
  update(@Param('id', couponId) id: string, @Body() dto: UpdateCouponDto) {
    return this.coupons.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@Param('id', couponId) id: string) {
    return this.coupons.delete(id);
  }
}
