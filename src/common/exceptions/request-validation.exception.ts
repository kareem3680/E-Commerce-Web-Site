import { HttpException, HttpStatus } from '@nestjs/common';

export type ValidationLocation = 'body' | 'params' | 'query';

export interface ValidationErrorItem {
  type: 'field';
  value?: unknown;
  msg: string;
  path: string;
  location: ValidationLocation;
}

/** The legacy express-validator error body: `{ errors: [{ type, value, msg, path, location }] }`. */
export class RequestValidationException extends HttpException {
  constructor(
    readonly errors: ValidationErrorItem[],
    status: number = HttpStatus.BAD_REQUEST,
  ) {
    super({ errors }, status);
  }

  static field(
    path: string,
    msg: string,
    options: {
      location?: ValidationLocation;
      value?: unknown;
      status?: number;
    } = {},
  ): RequestValidationException {
    return new RequestValidationException(
      [
        {
          type: 'field',
          value: options.value,
          msg,
          path,
          location: options.location ?? 'body',
        },
      ],
      options.status,
    );
  }

  withLocation(location: ValidationLocation): RequestValidationException {
    return new RequestValidationException(
      this.errors.map((error) => ({ ...error, location })),
      this.getStatus(),
    );
  }
}
