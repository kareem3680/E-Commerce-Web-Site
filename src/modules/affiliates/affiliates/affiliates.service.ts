import { HttpStatus, Injectable } from '@nestjs/common';
import { Types } from 'mongoose';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { UnitOfWork } from '../../../shared/database/unit-of-work.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { UsersRepository } from '../../identity/users/users.repository.js';
import {
  OrdersRepository,
  type OrderView,
} from '../../sales/orders/orders.repository.js';
import {
  AffiliatesRepository,
  ReferralCodeTakenError,
  type AffiliateWithOrders,
} from '../affiliates.repository.js';
import { generateReferralCode } from '../referral-code.js';

const NOT_FOUND = 'Affiliate not found';
const MINIMUM_PAYOUT = 50;
const CODE_ATTEMPTS = 5;

type Commissions = AffiliateWithOrders['commissions'];

@Injectable()
export class AffiliatesService {
  constructor(
    private readonly affiliates: AffiliatesRepository,
    private readonly users: UsersRepository,
    private readonly orderRecords: OrdersRepository,
    private readonly unitOfWork: UnitOfWork,
  ) {}

  /** The affiliate record and the role change commit together. */
  async register(
    user: AuthUser,
  ): Promise<{ message: string; referralCode: string }> {
    if (await this.affiliates.findByUser(user._id)) {
      throw new ApiError(
        'You are already an affiliate',
        HttpStatus.BAD_REQUEST,
      );
    }
    for (let attempt = 1; ; attempt++) {
      const referralCode = generateReferralCode();
      try {
        await this.unitOfWork.run(async (session) => {
          await this.affiliates.create(user._id, referralCode, session);
          await this.users.setRole(user._id, 'affiliate', session);
        });
        return { message: 'Affiliate account created', referralCode };
      } catch (error) {
        if (
          !(error instanceof ReferralCodeTakenError) ||
          attempt >= CODE_ATTEMPTS
        )
          throw error;
      }
    }
  }

  async dashboard(user: AuthUser): Promise<{
    referralCode: string;
    totalClicks: number;
    totalConversions: number;
    totalCommission: number;
    recentCommissions: Commissions;
  }> {
    const affiliate = await this.requireWithOrders(user._id);
    const recentCommissions = [...affiliate.commissions]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 5);
    return {
      referralCode: affiliate.referralCode,
      totalClicks: affiliate.totalClicks,
      totalConversions: affiliate.totalConversions,
      totalCommission: affiliate.totalCommission,
      recentCommissions,
    };
  }

  async commissions(user: AuthUser): Promise<{ commissions: Commissions }> {
    return {
      commissions: (await this.requireWithOrders(user._id)).commissions,
    };
  }

  /** The orders the affiliate earned commission on (legacy queried a field that never existed: D-14). */
  async orders(user: AuthUser): Promise<{ orders: OrderView[] }> {
    const affiliate = await this.affiliates.findByUser(user._id);
    if (!affiliate) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    const ids = affiliate.commissions.map(
      (commission) => new Types.ObjectId(String(commission.order)),
    );
    return { orders: ids.length ? await this.orderRecords.findViews(ids) : [] };
  }

  async trackClick(referralCode: string): Promise<{ message: string }> {
    if (!(await this.affiliates.recordClick(referralCode))) {
      throw new ApiError('Invalid referral code', HttpStatus.NOT_FOUND);
    }
    return { message: 'Click tracked' };
  }

  /** As legacy: checks the minimum and records nothing (D-15, open business question). */
  async requestPayout(user: AuthUser): Promise<{ message: string }> {
    const affiliate = await this.affiliates.findByUser(user._id);
    if (!affiliate) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    if (affiliate.totalCommission < MINIMUM_PAYOUT) {
      throw new ApiError(
        'affiliate amount must more 50',
        HttpStatus.BAD_REQUEST,
      );
    }
    return { message: 'Payout request submitted' };
  }

  private async requireWithOrders(
    user: Types.ObjectId,
  ): Promise<AffiliateWithOrders> {
    const affiliate = await this.affiliates.findByUserWithOrders(user);
    if (!affiliate) throw new ApiError(NOT_FOUND, HttpStatus.NOT_FOUND);
    return affiliate;
  }
}
