import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import {
  OrdersRepository,
  type OrderView,
} from '../../sales/orders/orders.repository.js';
import { AffiliatesRepository } from '../affiliates.repository.js';
import type { PayoutStatus } from '../entities/commission-payout-request.schema.js';
import { canMoveTo } from '../payout-transitions.js';
import {
  PayoutRequestsRepository,
  type PayoutRequestRecord,
} from '../payout-requests.repository.js';

const REVIEW_ACTIONS: readonly PayoutStatus[] = ['approved', 'rejected'];

export interface AffiliateReportLine {
  name: string | null;
  email: string | null;
  referralCode: string;
  totalConversions: number;
  totalCommission: number;
}

@Injectable()
export class AccountantsService {
  constructor(
    private readonly requests: PayoutRequestsRepository,
    private readonly affiliates: AffiliatesRepository,
    private readonly orders: OrdersRepository,
  ) {}

  async listRequests(): Promise<{ requests: PayoutRequestRecord[] }> {
    return { requests: await this.requests.listWithAffiliates() };
  }

  async review(
    accountant: AuthUser,
    id: string,
    action: string | undefined,
    notes: string | undefined,
  ): Promise<{ message: string; request: PayoutRequestRecord }> {
    const target = REVIEW_ACTIONS.find((status) => status === action);
    if (!target) throw new ApiError('Invalid action', HttpStatus.BAD_REQUEST);
    const request = await this.move(id, target, {
      reviewedBy: accountant._id,
      notes: notes ?? '',
    });
    return { message: `Request ${target}`, request };
  }

  async markAsPaid(
    id: string,
  ): Promise<{ message: string; request: PayoutRequestRecord }> {
    return {
      message: 'Marked as paid',
      request: await this.move(id, 'paid', {}),
    };
  }

  /** Paid orders (legacy filtered on a status and an amount field that never existed: D-17). */
  async paidOrders(): Promise<{
    totalRevenue: number;
    count: number;
    orders: OrderView[];
  }> {
    const { totalRevenue, orders } = await this.orders.paidOrdersReport();
    return { totalRevenue, count: orders.length, orders };
  }

  async commissionReport(): Promise<{ report: AffiliateReportLine[] }> {
    const affiliates = await this.affiliates.listWithUsers();
    return {
      report: affiliates.map((affiliate) => ({
        name: affiliate.user?.name ?? null,
        email: affiliate.user?.email ?? null,
        referralCode: affiliate.referralCode,
        totalConversions: affiliate.totalConversions,
        totalCommission: affiliate.totalCommission,
      })),
    };
  }

  private async move(
    id: string,
    to: PayoutStatus,
    changes: { reviewedBy?: AuthUser['_id']; notes?: string },
  ): Promise<PayoutRequestRecord> {
    const current = await this.requests.findById(id);
    if (!current) throw new ApiError('Request not found', HttpStatus.NOT_FOUND);
    if (!canMoveTo(current.status, to)) {
      throw new ApiError(
        `Request is ${current.status} and cannot be ${to}`,
        HttpStatus.CONFLICT,
      );
    }
    const moved = await this.requests.transition(id, current.status, {
      status: to,
      ...changes,
    });
    if (!moved)
      throw new ApiError(
        'Request was changed by another request, please retry',
        HttpStatus.CONFLICT,
      );
    return moved;
  }
}
