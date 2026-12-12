import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Types } from 'mongoose';
import type { Env } from '../../../config/env.schema.js';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  paginationResult,
  parseListQuery,
  type ListQueryConfig,
  type ListResult,
} from '../../../common/query/list-query.js';
import { UnitOfWork } from '../../../shared/database/unit-of-work.js';
import { ProductsRepository } from '../../catalog/products/products.repository.js';
import type { AuthUser } from '../../identity/auth/authentication.types.js';
import { CartsRepository, type CartRecord } from '../carts/carts.repository.js';
import { isValidTransactionHmac } from '../payments/paymob-hmac.js';
import {
  isPaidTransaction,
  paymobCallback,
  shippingAddressOf,
} from '../payments/paymob-webhook.js';
import { PaymobClient } from '../payments/paymob.client.js';
import { SettingsService } from '../settings/settings.service.js';
import type { UpdateOrderDto } from './dto/order.dto.js';
import { cartPriceOf, orderTotals } from './order-totals.js';
import {
  DuplicatePaymobOrderError,
  OrdersRepository,
  type NewOrder,
  type OrderView,
} from './orders.repository.js';

const NO_CART = 'No cart found for this user';

const ORDERS_QUERY: ListQueryConfig = {
  searchFields: [],
  filterFields: {
    customer: 'objectId',
    status: 'string',
    isPaid: 'boolean',
    paymentMethod: 'string',
    totalOrderPrice: 'number',
    paidAt: 'date',
    deliveredAt: 'date',
  },
  selectableFields: [
    'customer',
    'items',
    'shippingAddress',
    'cartPrice',
    'taxes',
    'shipping',
    'totalOrderPrice',
    'paymentMethod',
    'isPaid',
    'paidAt',
    'status',
    'deliveredAt',
    'createdAt',
    'updatedAt',
  ],
};

/** Who sees every order; everyone else sees only their own (D-05). */
const SEES_ALL_ORDERS = new Set(['admin', 'accountant']);

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly carts: CartsRepository,
    private readonly products: ProductsRepository,
    private readonly settings: SettingsService,
    private readonly paymob: PaymobClient,
    private readonly unitOfWork: UnitOfWork,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async list(
    user: AuthUser,
    query: Record<string, unknown>,
  ): Promise<ListResult<OrderView>> {
    const scope = SEES_ALL_ORDERS.has(user.role) ? {} : { customer: user._id };
    const listQuery = parseListQuery(query, ORDERS_QUERY, scope);
    const { total, items } = await this.orders.list(listQuery);
    return {
      results: items.length,
      paginationResult: paginationResult(
        total,
        listQuery.page,
        listQuery.limit,
      ),
      data: items,
    };
  }

  /** Cash on delivery: the order, the stock movement and the cart removal commit together. */
  async createCashOrder(
    user: AuthUser,
    cartId: string,
  ): Promise<{ message: string; data: OrderView }> {
    const cart = await this.ownedCart(user, cartId);
    const totals = orderTotals(
      cartPriceOf(cart),
      await this.settings.numberOf('taxes'),
      await this.settings.numberOf('shipping'),
    );
    const orderId = await this.placeOrder(cart, {
      customer: user._id,
      items: cart.cartItems,
      ...totals,
      paymentMethod: 'cash on delivery',
      status: 'pending',
    });
    return { message: 'Order complete', data: await this.requireView(orderId) };
  }

  async createCheckoutSession(
    user: AuthUser,
    cartId: string,
  ): Promise<{ message: string; data: { iframeURL: string } }> {
    const cart = await this.ownedCart(user, cartId);
    const { totalOrderPrice } = orderTotals(
      cartPriceOf(cart),
      await this.settings.numberOf('taxes'),
      await this.settings.numberOf('shipping'),
      { roundTaxes: true },
    );
    const address = user.addresses[0];
    const [firstName, ...lastNames] = user.name.split(' ');
    const session = await this.paymob.createCheckout(
      Math.round(totalOrderPrice * 100),
      {
        email: user.email,
        firstName: firstName || 'User',
        lastName: lastNames.join(' ') || 'Customer',
        phone: address?.phone ?? '+201000000000',
        street: address?.details ?? 'N/A',
        city: address?.city ?? 'Cairo',
        country: address?.country ?? 'EG',
        postalCode: address?.postalCode ?? '00000',
      },
    );
    await this.carts.setPaymobOrderId(cart._id, session.paymobOrderId);
    return { message: 'success', data: { iframeURL: session.iframeUrl } };
  }

  /**
   * Paymob's transaction callback. Fails closed without a configured HMAC secret, and
   * is idempotent: a repeated callback for the same Paymob order creates nothing.
   */
  async handlePaymobCallback(
    body: unknown,
    hmac: string | undefined,
  ): Promise<string> {
    const secret = this.config.get('PAYMOB_HMAC_SECRET', { infer: true });
    if (!secret) {
      throw new ApiError(
        'Payment webhook is not configured',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    const parsed = paymobCallback.safeParse(body);
    if (!parsed.success)
      throw new ApiError('Invalid webhook payload', HttpStatus.BAD_REQUEST);
    const event = parsed.data;
    if (!hmac || !isValidTransactionHmac(event.obj, hmac, secret)) {
      throw new ApiError('Invalid webhook signature', HttpStatus.UNAUTHORIZED);
    }
    if (!isPaidTransaction(event) || !event.obj.order) return 'Received';

    const paymobOrderId = String(event.obj.order.id);
    if (await this.orders.existsForPaymobOrder(paymobOrderId))
      return 'Received';

    const cart = await this.carts.findByPaymobOrderId(paymobOrderId);
    if (!cart) {
      this.logger.error('Paid Paymob order has no cart', { paymobOrderId });
      throw new ApiError(
        'Cart not found for this Paymob order',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    const cartPrice = cartPriceOf(cart);
    const { taxes, shipping } = orderTotals(
      cartPrice,
      await this.settings.numberOf('taxes'),
      await this.settings.numberOf('shipping'),
    );
    try {
      await this.placeOrder(cart, {
        customer: cart.user,
        shippingAddress: shippingAddressOf(event),
        items: cart.cartItems,
        cartPrice,
        taxes,
        shipping,
        totalOrderPrice: Number(event.obj.amount_cents ?? 0) / 100,
        status: 'Approved',
        paymentMethod: 'Paymob',
        isPaid: true,
        paidAt: new Date(),
        paymobOrderId,
      });
    } catch (error) {
      if (!(error instanceof DuplicatePaymobOrderError)) throw error;
    }
    this.logger.log('Paymob payment recorded', { paymobOrderId });
    return 'Received';
  }

  async update(
    id: string,
    dto: UpdateOrderDto,
  ): Promise<{ message: string; data: OrderView }> {
    const now = new Date();
    const changes = {
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.isPaid ? { isPaid: true, paidAt: now } : {}),
      ...(dto.status === 'delivered' ? { deliveredAt: now } : {}),
    };
    if (!(await this.orders.update(id, changes))) {
      throw new ApiError('No order found with this ID', HttpStatus.NOT_FOUND);
    }
    return {
      message: 'Order updated successfully',
      data: await this.requireView(id),
    };
  }

  async delete(id: string): Promise<{ msg: string }> {
    if (!(await this.orders.delete(id))) {
      throw new ApiError(
        `No document For This Id : ${id}`,
        HttpStatus.NOT_FOUND,
      );
    }
    return { msg: 'document Deleted Successfully' };
  }

  /** The caller's own cart (legacy accepted any cart id: D-04), with something in it. */
  private async ownedCart(user: AuthUser, cartId: string): Promise<CartRecord> {
    const cart = await this.carts.findOwned(cartId, user._id);
    if (!cart) throw new ApiError(NO_CART, HttpStatus.NOT_FOUND);
    if (cart.cartItems.length === 0)
      throw new ApiError('Cart is empty', HttpStatus.BAD_REQUEST);
    return cart;
  }

  private placeOrder(
    cart: CartRecord,
    order: NewOrder,
  ): Promise<Types.ObjectId> {
    return this.unitOfWork.run(async (session) => {
      if (!(await this.carts.deleteInSession(cart._id, session))) {
        throw new ApiError(
          'This cart has already been ordered',
          HttpStatus.CONFLICT,
        );
      }
      const id = await this.orders.create(order, session);
      await this.products.recordSale(cart.cartItems, session);
      return id;
    });
  }

  private async requireView(id: string | Types.ObjectId): Promise<OrderView> {
    const order = await this.orders.findView(id);
    if (!order)
      throw new ApiError('No order found with this ID', HttpStatus.NOT_FOUND);
    return order;
  }
}
