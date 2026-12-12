import { Module } from '@nestjs/common';
import { ProductsModule } from '../catalog/products/products.module.js';
import { UsersModule } from '../identity/users/users.module.js';
import { AddressesController } from './addresses/addresses.controller.js';
import { AddressesService } from './addresses/addresses.service.js';
import { WishlistsController } from './wishlists/wishlists.controller.js';
import { WishlistsService } from './wishlists/wishlists.service.js';

@Module({
  imports: [UsersModule, ProductsModule],
  controllers: [WishlistsController, AddressesController],
  providers: [WishlistsService, AddressesService],
})
export class CustomersModule {}
