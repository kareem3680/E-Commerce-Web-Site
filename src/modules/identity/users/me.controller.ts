import { Body, Controller, Delete, Get, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../auth/authentication.types.js';
import { ChangeMyPasswordDto, UpdateMyDataDto } from './dto/users.dto.js';
import { MeService } from './me.service.js';

@Can.Anyone()
@Controller('users')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get('getMyData')
  getMyData(@CurrentUser() user: AuthUser) {
    return this.me.getMyData(String(user._id));
  }

  @Put('updateMyData')
  updateMyData(@CurrentUser() user: AuthUser, @Body() dto: UpdateMyDataDto) {
    return this.me.updateMyData(String(user._id), dto);
  }

  @Put('updateMyPassword')
  updateMyPassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangeMyPasswordDto,
  ) {
    return this.me.updateMyPassword(String(user._id), dto);
  }

  @Delete('deactivateMyUser')
  deactivate(@CurrentUser() user: AuthUser) {
    return this.me.deactivate(String(user._id));
  }
}
