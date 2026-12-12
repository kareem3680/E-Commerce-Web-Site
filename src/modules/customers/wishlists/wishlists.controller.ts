import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { AddToWishlistDto } from './wishlist.dto.js';
import { WishlistsService } from './wishlists.service.js';

@Can(RolesPolicy, 'customer')
@Controller('wishlists')
export class WishlistsController {
  constructor(private readonly wishlists: WishlistsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.wishlists.list(user._id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  add(@CurrentUser() user: AuthUser, @Body() dto: AddToWishlistDto) {
    return this.wishlists.add(user._id, dto.productId);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('Invalid product Id Format')) id: string,
  ) {
    return this.wishlists.remove(user._id, id);
  }
}
