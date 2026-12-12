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
import { Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { CreateProductDto, UpdateProductDto } from './dto/product.dto.js';
import { ProductsService } from './products.service.js';

const productId = new ParseObjectIdPipe('Invalid ID format');

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Public()
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.products.list(query);
  }

  @Can(RolesPolicy, 'admin')
  @Post()
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Public()
  @Get(':id')
  get(@Param('id', productId) id: string) {
    return this.products.get(id);
  }

  @Can(RolesPolicy, 'admin')
  @Put(':id')
  update(@Param('id', productId) id: string, @Body() dto: UpdateProductDto) {
    return this.products.update(id, dto);
  }

  @Can(RolesPolicy, 'admin')
  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@Param('id', new ParseObjectIdPipe('Invalid ID formate')) id: string) {
    return this.products.delete(id);
  }
}
