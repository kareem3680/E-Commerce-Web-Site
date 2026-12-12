import { IsString, ValidateIf } from 'class-validator';

/** `action` is checked by the service, which answers the legacy "Invalid action" body. */
export class ReviewPayoutRequestDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'Invalid action' })
  action?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString({ message: 'notes must be a string' })
  notes?: string;
}
