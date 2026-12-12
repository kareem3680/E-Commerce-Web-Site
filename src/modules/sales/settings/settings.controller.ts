import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { CreateSettingDto, UpdateSettingDto } from './dto/setting.dto.js';
import { SettingsService } from './settings.service.js';

@Can(RolesPolicy, 'admin')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  list() {
    return this.settings.list();
  }

  @Post()
  create(@Body() dto: CreateSettingDto) {
    return this.settings.create(dto);
  }

  @Put(':id')
  update(
    @Param('id', new ParseObjectIdPipe()) id: string,
    @Body() dto: UpdateSettingDto,
  ) {
    return this.settings.update(id, dto.value);
  }
}
