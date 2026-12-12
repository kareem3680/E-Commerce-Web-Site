import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { SkipThrottle } from '@nestjs/throttler';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { UpdateOrderDto } from './dto/order.dto.js';
import { OrdersService } from './orders.service.js';

const id = new ParseObjectIdPipe('Invalid ID format');

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  // Declared before `POST :id`. Paymob signs the callback; it is not a signed-in user.
  @Public()
  @SkipThrottle()
  @Post('webhook-paymob')
  @HttpCode(HttpStatus.OK)
  webhook(
    @Body() body: unknown,
    @Query('hmac') hmac?: string,
    @Headers('hmac') hmacHeader?: string,
  ) {
    return this.orders.handlePaymobCallback(body, hmac ?? hmacHeader);
  }

  @Can.Anyone()
  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: Record<string, unknown>) {
    return this.orders.list(user, query);
  }

  @Can(RolesPolicy, 'customer')
  @Get('checkout-session/:id')
  checkout(@CurrentUser() user: AuthUser, @Param('id', id) cartId: string) {
    return this.orders.createCheckoutSession(user, cartId);
  }

  @Can(RolesPolicy, 'customer')
  @Post(':id')
  createCashOrder(
    @CurrentUser() user: AuthUser,
    @Param('id', id) cartId: string,
  ) {
    return this.orders.createCashOrder(user, cartId);
  }

  @Can(RolesPolicy, 'admin')
  @Put(':id')
  update(@Param('id', id) orderId: string, @Body() dto: UpdateOrderDto) {
    return this.orders.update(orderId, dto);
  }

  @Can(RolesPolicy, 'admin')
  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@Param('id', id) orderId: string) {
    return this.orders.delete(orderId);
  }
}
