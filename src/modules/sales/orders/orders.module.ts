import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UnitOfWork } from '../../../shared/database/unit-of-work.js';
import { ProductsModule } from '../../catalog/products/products.module.js';
import { CartsModule } from '../carts/carts.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { Order, OrderSchema } from './entities/order.schema.js';
import { OrdersController } from './orders.controller.js';
import { OrdersRepository } from './orders.repository.js';
import { OrdersService } from './orders.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Order.name, schema: OrderSchema }]),
    ProductsModule,
    CartsModule,
    SettingsModule,
    PaymentsModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersRepository, OrdersService, UnitOfWork],
  exports: [OrdersRepository],
})
export class OrdersModule {}
