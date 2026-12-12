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
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto.js';

const categoryId = new ParseObjectIdPipe('Invalid Category Id Format');

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Public()
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.categories.list(query);
  }

  @Can(RolesPolicy, 'admin')
  @Post()
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Public()
  @Get(':id')
  get(@Param('id', categoryId) id: string) {
    return this.categories.get(id);
  }

  @Can(RolesPolicy, 'admin')
  @Put(':id')
  update(@Param('id', categoryId) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Can(RolesPolicy, 'admin')
  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@Param('id', categoryId) id: string) {
    return this.categories.delete(id);
  }
}
