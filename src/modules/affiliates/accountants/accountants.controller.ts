import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { AccountantsService } from './accountants.service.js';
import { ReviewPayoutRequestDto } from './dto/review.dto.js';

const requestId = new ParseObjectIdPipe(
  'Invalid request Id Format',
  'requestId',
);

@Can(RolesPolicy, 'accountant')
@Controller('accountants')
export class AccountantsController {
  constructor(private readonly accountants: AccountantsService) {}

  @Get('commission-requests')
  listRequests() {
    return this.accountants.listRequests();
  }

  @Put('commission-requests/:requestId/review')
  review(
    @CurrentUser() user: AuthUser,
    @Param('requestId', requestId) id: string,
    @Body() dto: ReviewPayoutRequestDto,
  ) {
    return this.accountants.review(user, id, dto.action, dto.notes);
  }

  @Put('commission-requests/:requestId/pay')
  markAsPaid(@Param('requestId', requestId) id: string) {
    return this.accountants.markAsPaid(id);
  }

  @Get('paid-orders')
  paidOrders() {
    return this.accountants.paidOrders();
  }

  @Get('affiliate-commissions')
  commissionReport() {
    return this.accountants.commissionReport();
  }
}
