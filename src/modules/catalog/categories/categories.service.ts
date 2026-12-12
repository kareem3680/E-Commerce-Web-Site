import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
  type ListResult,
} from '../../../common/query/list-query.js';
import { toSlug } from '../../../common/utils/slug.js';
import {
  CategoriesRepository,
  type CategoryData,
  type CategoryRecord,
} from './categories.repository.js';
import type {
  CreateCategoryDto,
  UpdateCategoryDto,
} from './dto/category.dto.js';

const CATEGORIES_QUERY: ListQueryConfig = {
  searchFields: ['name'],
  filterFields: { name: 'string', slug: 'string' },
  selectableFields: ['name', 'slug', 'image', 'createdAt', 'updatedAt'],
};

@Injectable()
export class CategoriesService {
  constructor(private readonly categories: CategoriesRepository) {}

  async list(
    query: Record<string, unknown>,
  ): Promise<ListResult<CategoryRecord>> {
    const listQuery = parseListQuery(query, CATEGORIES_QUERY);
    const { total, items } = await this.categories.list(listQuery);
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

  async get(id: string): Promise<{ data: CategoryRecord }> {
    const category = await this.categories.findById(id);
    if (!category) {
      throw new ApiError(
        `No document For This id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: category };
  }

  async create(dto: CreateCategoryDto): Promise<{ data: CategoryRecord }> {
    const data = await this.categories.create({
      name: dto.name,
      slug: toSlug(dto.name),
      image: dto.image,
    });
    return { data };
  }

  async update(
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<{ data: CategoryRecord }> {
    const changes: Partial<CategoryData> = {};
    if (dto.name !== undefined) {
      changes.name = dto.name;
      changes.slug = toSlug(dto.name);
    }
    if (dto.image !== undefined) changes.image = dto.image;
    const category = await this.categories.update(id, changes);
    if (!category) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { data: category };
  }

  async delete(id: string): Promise<{ msg: string }> {
    if (!(await this.categories.delete(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { msg: 'document Deleted Successfully' };
  }
}
