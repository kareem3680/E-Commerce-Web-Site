import { HttpException } from '@nestjs/common';

/** The legacy `ApiError(message, statusCode)`: answered as `{ status, message }`. */
export class ApiError extends HttpException {
  constructor(message: string, status: number) {
    super(message, status);
  }
}
