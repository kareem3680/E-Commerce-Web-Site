import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { ListQuery } from '../../../common/query/list-query.js';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Category } from './entities/category.schema.js';

export type CategoryRecord = Lean<Category>;
export type CategoryData = Pick<Category, 'name' | 'slug' | 'image'>;

@Injectable()
export class CategoriesRepository {
  constructor(
    @InjectModel(Category.name) private readonly categories: Model<Category>,
  ) {}

  async list(
    query: ListQuery,
  ): Promise<{ total: number; items: CategoryRecord[] }> {
    const [total, items] = await Promise.all([
      this.categories.countDocuments(query.filter).exec(),
      this.categories
        .find(query.filter, query.projection)
        .select('-__v')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean<CategoryRecord[]>()
        .exec(),
    ]);
    return { total, items };
  }

  async findById(id: string): Promise<CategoryRecord | null> {
    if (!isObjectId(id)) return null;
    return this.categories
      .findById(id)
      .select('-__v')
      .lean<CategoryRecord>()
      .exec();
  }

  async exists(id: string): Promise<boolean> {
    return (
      isObjectId(id) &&
      (await this.categories.exists({ _id: id }).exec()) !== null
    );
  }

  async create(data: CategoryData): Promise<CategoryRecord> {
    const created = await this.categories.create(data);
    const { __v: _version, ...category } = created.toObject<
      CategoryRecord & { __v?: number }
    >();
    return category;
  }

  async update(
    id: string,
    changes: Partial<CategoryData>,
  ): Promise<CategoryRecord | null> {
    if (!isObjectId(id)) return null;
    return this.categories
      .findByIdAndUpdate(
        id,
        { $set: changes },
        { returnDocument: 'after', runValidators: true },
      )
      .select('-__v')
      .lean<CategoryRecord>()
      .exec();
  }

  async delete(id: string): Promise<boolean> {
    if (!isObjectId(id)) return false;
    return (await this.categories.findByIdAndDelete(id).exec()) !== null;
  }
}
