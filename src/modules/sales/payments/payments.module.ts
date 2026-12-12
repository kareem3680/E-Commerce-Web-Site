import { Module } from '@nestjs/common';
import { PaymobClient } from './paymob.client.js';

@Module({
  providers: [PaymobClient],
  exports: [PaymobClient],
})
export class PaymentsModule {}
