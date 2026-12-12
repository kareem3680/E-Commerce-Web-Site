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
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../auth/authentication.types.js';
import { RolesPolicy } from '../auth/roles.policy.js';
import { AdminUsersService } from './admin-users.service.js';
import {
  AdminChangePasswordDto,
  CreateUserDto,
  UpdateUserDto,
} from './dto/users.dto.js';

const userId = new ParseObjectIdPipe('Invalid User Id Format');

@Can(RolesPolicy, 'admin')
@Controller('admin')
export class AdminUsersController {
  constructor(private readonly admin: AdminUsersService) {}

  // Declared before `:id`: the Express adapter matches routes in declaration order.
  @Put('changePassword')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: AdminChangePasswordDto,
  ) {
    return this.admin.changePassword(String(user._id), dto);
  }

  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.admin.list(query);
  }

  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.admin.create(dto);
  }

  @Get(':id')
  get(@Param('id', userId) id: string) {
    return this.admin.get(id);
  }

  @Put(':id')
  update(@Param('id', userId) id: string, @Body() dto: UpdateUserDto) {
    return this.admin.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.ACCEPTED)
  delete(@Param('id', userId) id: string) {
    return this.admin.delete(id);
  }
}
