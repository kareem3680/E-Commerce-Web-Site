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
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { CartsService } from './carts.service.js';
import {
  AddToCartDto,
  ApplyCouponDto,
  UpdateCartItemDto,
} from './dto/cart.dto.js';

const itemId = new ParseObjectIdPipe('Invalid cart Id Format');

@Can(RolesPolicy, 'customer')
@Controller('carts')
export class CartsController {
  constructor(private readonly carts: CartsService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.carts.get(user._id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  add(@CurrentUser() user: AuthUser, @Body() dto: AddToCartDto) {
    return this.carts.add(user._id, dto.productId, dto.color);
  }

  @Delete()
  @HttpCode(HttpStatus.ACCEPTED)
  clear(@CurrentUser() user: AuthUser) {
    return this.carts.clear(user._id);
  }

  // Declared before `:id`.
  @Put('applyCoupon')
  applyCoupon(@CurrentUser() user: AuthUser, @Body() dto: ApplyCouponDto) {
    return this.carts.applyCoupon(user._id, dto.code);
  }

  @Put(':id')
  updateQuantity(
    @CurrentUser() user: AuthUser,
    @Param('id', itemId) id: string,
    @Body() dto: UpdateCartItemDto,
  ) {
    return this.carts.updateQuantity(user._id, id, dto.quantity);
  }

  @Delete(':id')
  removeItem(@CurrentUser() user: AuthUser, @Param('id', itemId) id: string) {
    return this.carts.removeItem(user._id, id);
  }
}
