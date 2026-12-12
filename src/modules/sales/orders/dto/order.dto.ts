import { IsBoolean, IsIn, ValidateIf } from 'class-validator';
import { ORDER_STATUSES, type OrderStatus } from '../entities/order.schema.js';

export class UpdateOrderDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(ORDER_STATUSES, {
    message: `status must be one of: ${ORDER_STATUSES.join(', ')}`,
  })
  status?: OrderStatus;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean({ message: 'isPaid must be a boolean' })
  isPaid?: boolean;
}
