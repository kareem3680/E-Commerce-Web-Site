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
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { CreateReviewDto, UpdateReviewDto } from './dto/review.dto.js';
import { ReviewsService } from './reviews.service.js';

const reviewId = new ParseObjectIdPipe('Invalid review Id Format');
const productId = new ParseObjectIdPipe(
  'Invalid Product Id Format',
  'productId',
  true,
);

/** Mounted both at `/reviews` and, nested, at `/products/:productId/reviews` (legacy mergeParams). */
@Controller(['reviews', 'products/:productId/reviews'])
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Public()
  @Get()
  list(
    @Query() query: Record<string, unknown>,
    @Param('productId', productId) product?: string,
  ) {
    return this.reviews.list(query, product);
  }

  @Can(RolesPolicy, 'customer')
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReviewDto,
    @Param('productId', productId) product?: string,
  ) {
    return this.reviews.create(user, dto, product);
  }

  @Public()
  @Get(':id')
  get(@Param('id', reviewId) id: string) {
    return this.reviews.get(id);
  }

  @Can(RolesPolicy, 'customer')
  @Put(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', reviewId) id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviews.update(user, id, dto);
  }

  @Can.Anyone()
  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@CurrentUser() user: AuthUser, @Param('id', reviewId) id: string) {
    return this.reviews.delete(user, id);
  }
}
