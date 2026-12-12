import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UnitOfWork } from '../../shared/database/unit-of-work.js';
import { UsersModule } from '../identity/users/users.module.js';
import { OrdersModule } from '../sales/orders/orders.module.js';
import { AccountantsController } from './accountants/accountants.controller.js';
import { AccountantsService } from './accountants/accountants.service.js';
import { AffiliatesController } from './affiliates/affiliates.controller.js';
import { AffiliatesService } from './affiliates/affiliates.service.js';
import { AffiliatesRepository } from './affiliates.repository.js';
import { Affiliate, AffiliateSchema } from './entities/affiliate.schema.js';
import {
  CommissionPayoutRequest,
  CommissionPayoutRequestSchema,
} from './entities/commission-payout-request.schema.js';
import { PayoutRequestsRepository } from './payout-requests.repository.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Affiliate.name, schema: AffiliateSchema },
      {
        name: CommissionPayoutRequest.name,
        schema: CommissionPayoutRequestSchema,
      },
    ]),
    UsersModule,
    OrdersModule,
  ],
  controllers: [AffiliatesController, AccountantsController],
  providers: [
    AffiliatesRepository,
    PayoutRequestsRepository,
    AffiliatesService,
    AccountantsService,
    UnitOfWork,
  ],
})
export class AffiliatesModule {}
