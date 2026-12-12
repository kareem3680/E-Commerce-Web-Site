import { Injectable, type PipeTransform } from '@nestjs/common';
import { RequestValidationException } from '../exceptions/request-validation.exception.js';
import { isObjectId } from '../utils/object-id.js';

/** A route `:id` that must be a 24-hex ObjectId; answers the legacy validator error otherwise. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  constructor(
    private readonly message = 'Invalid ID format',
    private readonly path = 'id',
  ) {}

  transform(value: string): string {
    if (!isObjectId(value)) {
      throw RequestValidationException.field(this.path, this.message, {
        location: 'params',
        value,
      });
    }
    return value;
  }
}
