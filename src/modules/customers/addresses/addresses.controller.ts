import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { AddressesService } from './addresses.service.js';
import { AddAddressDto } from './dto/address.dto.js';

@Can(RolesPolicy, 'customer')
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addresses: AddressesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.addresses.list(user._id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  add(@CurrentUser() user: AuthUser, @Body() dto: AddAddressDto) {
    return this.addresses.add(user._id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseObjectIdPipe('Invalid ID formate')) id: string,
  ) {
    return this.addresses.remove(user._id, id);
  }
}
