import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../../catalog/products/products.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { CartsController } from './carts.controller.js';
import { CartsRepository } from './carts.repository.js';
import { CartsService } from './carts.service.js';
import { Cart, CartSchema } from './entities/cart.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Cart.name, schema: CartSchema }]),
    ProductsModule,
    CouponsModule,
  ],
  controllers: [CartsController],
  providers: [CartsRepository, CartsService],
  exports: [CartsRepository],
})
export class CartsModule {}
