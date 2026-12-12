import { HttpStatus, Injectable } from '@nestjs/common';
import type { Types } from 'mongoose';
import { RequestValidationException } from '../../../common/exceptions/request-validation.exception.js';
import {
  UsersRepository,
  type UserRecord,
} from '../../identity/users/users.repository.js';
import type { AddAddressDto } from './dto/address.dto.js';

type Addresses = UserRecord['addresses'];

/** The caller's addresses, stored on their user document. */
@Injectable()
export class AddressesService {
  constructor(private readonly users: UsersRepository) {}

  async list(
    userId: Types.ObjectId,
  ): Promise<{ status: string; results: number; data: Addresses }> {
    const data = await this.users.addressesOf(userId);
    return { status: 'success', results: data.length, data };
  }

  async add(
    userId: Types.ObjectId,
    dto: AddAddressDto,
  ): Promise<{ status: string; message: string; data: Addresses }> {
    const data = await this.users.addAddress(userId, {
      alias: dto.alias,
      details: dto.details,
      phone: dto.phone,
      country: dto.country,
      city: dto.city,
      postalCode: dto.postalCode,
    });
    return { status: 'success', message: 'Address added successfully', data };
  }

  /** Only the caller's own addresses (D-11). */
  async remove(
    userId: Types.ObjectId,
    addressId: string,
  ): Promise<{ status: string; message: string; data: Addresses }> {
    const data = await this.users.removeAddress(userId, addressId);
    if (!data) {
      throw RequestValidationException.field('id', 'No Address found', {
        location: 'params',
        value: addressId,
        status: HttpStatus.NOT_FOUND,
      });
    }
    return { status: 'success', message: 'Address removed successfully', data };
  }
}
