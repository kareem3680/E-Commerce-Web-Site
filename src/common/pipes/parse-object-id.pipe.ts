import { Injectable, type PipeTransform } from '@nestjs/common';
import { RequestValidationException } from '../exceptions/request-validation.exception.js';
import { isObjectId } from '../utils/object-id.js';

/** A route `:id` that must be a 24-hex ObjectId; answers the legacy validator error otherwise. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<
  string | undefined,
  string | undefined
> {
  constructor(
    private readonly message = 'Invalid ID format',
    private readonly path = 'id',
    /** For a param only some of the controller's paths declare (nested routes). */
    private readonly optional = false,
  ) {}

  transform(value: string | undefined): string | undefined {
    if (value === undefined && this.optional) return undefined;
    if (!isObjectId(value)) {
      throw RequestValidationException.field(this.path, this.message, {
        location: 'params',
        value,
      });
    }
    return value;
  }
}
