import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { CreateSettingDto } from './dto/setting.dto.js';
import {
  SettingsRepository,
  type SettingRecord,
} from './settings.repository.js';

@Injectable()
export class SettingsService {
  constructor(private readonly settings: SettingsRepository) {}

  async list(): Promise<{ status: string; data: SettingRecord[] }> {
    return { status: 'success', data: await this.settings.list() };
  }

  async create(dto: CreateSettingDto): Promise<{ setting: SettingRecord }> {
    return {
      setting: await this.settings.create({ key: dto.key, value: dto.value }),
    };
  }

  async update(
    id: string,
    value: unknown,
  ): Promise<{ message: string; setting: SettingRecord }> {
    const setting = await this.settings.updateValue(id, value);
    if (!setting) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { message: 'Setting updated successfully!', setting };
  }

  /** A numeric setting that pricing depends on (`taxes`, `shipping`); a 500 when it is missing. */
  async numberOf(key: string): Promise<number> {
    const setting = await this.settings.findByKey(key);
    const value = Number(setting?.value);
    if (!setting || !Number.isFinite(value)) {
      throw new ApiError(
        `Setting not found for key: ${key}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return value;
  }
}
