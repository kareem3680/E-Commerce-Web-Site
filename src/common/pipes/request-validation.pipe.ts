import {
  Injectable,
  ValidationPipe,
  type ArgumentMetadata,
  type ValidationError,
} from '@nestjs/common';
import {
  RequestValidationException,
  type ValidationErrorItem,
  type ValidationLocation,
} from '../exceptions/request-validation.exception.js';

function flatten(
  errors: ValidationError[],
  prefix = '',
): ValidationErrorItem[] {
  return errors.flatMap((error) => {
    const path = prefix ? `${prefix}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {}).map(
      (msg): ValidationErrorItem => ({
        type: 'field',
        value: error.value,
        msg,
        path,
        location: 'body',
      }),
    );
    return [...own, ...flatten(error.children ?? [], path)];
  });
}

/**
 * class-validator with the legacy error body. Unknown properties are stripped
 * (mass assignment), and the error's `location` follows the decorated parameter.
 */
@Injectable()
export class RequestValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) =>
        new RequestValidationException(flatten(errors)),
    });
  }

  override async transform(
    value: unknown,
    metadata: ArgumentMetadata,
  ): Promise<unknown> {
    try {
      return await super.transform(value, metadata);
    } catch (error) {
      if (
        error instanceof RequestValidationException &&
        (metadata.type === 'query' || metadata.type === 'param')
      ) {
        const location: ValidationLocation =
          metadata.type === 'param' ? 'params' : 'query';
        throw error.withLocation(location);
      }
      throw error;
    }
  }
}
