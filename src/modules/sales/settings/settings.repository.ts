import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { isObjectId } from '../../../common/utils/object-id.js';
import type { Lean } from '../../../shared/database/lean.js';
import { Setting } from './entities/setting.schema.js';

export type SettingRecord = Lean<Setting>;

@Injectable()
export class SettingsRepository {
  constructor(
    @InjectModel(Setting.name) private readonly settings: Model<Setting>,
  ) {}

  async list(): Promise<SettingRecord[]> {
    return this.settings.find().select('-__v').lean<SettingRecord[]>().exec();
  }

  async findByKey(key: string): Promise<SettingRecord | null> {
    return this.settings
      .findOne({ key })
      .select('-__v')
      .lean<SettingRecord>()
      .exec();
  }

  async create(data: Setting): Promise<SettingRecord> {
    const created = await this.settings.create(data);
    const { __v: _version, ...setting } = created.toObject<
      SettingRecord & { __v?: number }
    >();
    return setting;
  }

  async updateValue(id: string, value: unknown): Promise<SettingRecord | null> {
    if (!isObjectId(id)) return null;
    return this.settings
      .findByIdAndUpdate(
        id,
        { $set: { value } },
        { returnDocument: 'after', runValidators: true },
      )
      .select('-__v')
      .lean<SettingRecord>()
      .exec();
  }
}
