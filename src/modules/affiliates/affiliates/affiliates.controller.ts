import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { RolesPolicy } from '../../identity/auth/roles.policy.js';
import { AffiliatesService } from './affiliates.service.js';

@Controller('affiliates')
export class AffiliatesController {
  constructor(private readonly affiliates: AffiliatesService) {}

  @Can(RolesPolicy, 'customerOrAffiliate')
  @Post('register')
  register(@CurrentUser() user: AuthUser) {
    return this.affiliates.register(user);
  }

  @Can(RolesPolicy, 'affiliate')
  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.affiliates.dashboard(user);
  }

  @Can(RolesPolicy, 'affiliate')
  @Get('commissions')
  commissions(@CurrentUser() user: AuthUser) {
    return this.affiliates.commissions(user);
  }

  @Can(RolesPolicy, 'affiliate')
  @Get('orders')
  orders(@CurrentUser() user: AuthUser) {
    return this.affiliates.orders(user);
  }

  @Public()
  @Post('track-click/:referralCode')
  @HttpCode(HttpStatus.OK)
  trackClick(@Param('referralCode') referralCode: string) {
    return this.affiliates.trackClick(referralCode);
  }

  @Can(RolesPolicy, 'affiliate')
  @Post('request-payout')
  @HttpCode(HttpStatus.OK)
  requestPayout(@CurrentUser() user: AuthUser) {
    return this.affiliates.requestPayout(user);
  }
}
