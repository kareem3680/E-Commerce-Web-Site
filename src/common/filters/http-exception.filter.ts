import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Error as MongooseError, mongo } from 'mongoose';
import {
  RequestValidationException,
  type ValidationErrorItem,
} from '../exceptions/request-validation.exception.js';

export const NOT_LOGGED_IN_MESSAGE =
  'You are not login , please login and try again.';
export const NOT_ALLOWED_MESSAGE = 'You are not allowed to use this route';
export const TOO_MANY_REQUESTS_MESSAGE =
  'Too many requests from this IP, please try again later.';

interface ErrorBody {
  status: 'fail' | 'error';
  message: string;
}

function statusLabel(status: number): ErrorBody['status'] {
  return status < 500 ? 'fail' : 'error';
}

function messageOf(exception: HttpException): string {
  const body = exception.getResponse();
  if (typeof body === 'string') {
    return body;
  }
  const message = (body as { message?: unknown }).message;
  if (Array.isArray(message)) {
    return message.join('; ');
  }
  return typeof message === 'string' ? message : exception.message;
}

/**
 * The single place that shapes error responses (legacy `errorMiddleware`), without the
 * stack traces and raw error objects the legacy handler leaked.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const { httpAdapter } = this.adapterHost;
    const http = host.switchToHttp();
    const response: unknown = http.getResponse();
    const reply = (status: number, body: unknown): void => {
      httpAdapter.reply(response, body, status);
    };

    if (exception instanceof RequestValidationException) {
      reply(exception.getStatus(), { errors: exception.errors });
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const url = httpAdapter.getRequestUrl(http.getRequest());
      reply(status, this.httpBody(exception, status, url));
      return;
    }
    if (exception instanceof MongooseError.ValidationError) {
      const errors = Object.values(exception.errors).map(
        (error): ValidationErrorItem => ({
          type: 'field',
          value: error.value as unknown,
          msg: error.message,
          path: error.path,
          location: 'body',
        }),
      );
      reply(HttpStatus.BAD_REQUEST, { errors });
      return;
    }
    if (exception instanceof MongooseError.CastError) {
      reply(HttpStatus.BAD_REQUEST, {
        status: 'fail',
        message: `Invalid ${exception.path}`,
      } satisfies ErrorBody);
      return;
    }
    if (
      exception instanceof mongo.MongoServerError &&
      exception.code === 11000
    ) {
      const field = Object.keys(
        (exception.keyValue as Record<string, unknown> | undefined) ?? {},
      )[0];
      reply(HttpStatus.CONFLICT, {
        status: 'fail',
        message: field
          ? `Duplicate value for field: ${field}`
          : 'Duplicate value',
      } satisfies ErrorBody);
      return;
    }

    this.logger.error(
      'Unhandled exception',
      exception instanceof Error ? exception.stack : String(exception),
    );
    reply(HttpStatus.INTERNAL_SERVER_ERROR, {
      status: 'error',
      message: 'Something went wrong, please try again later.',
    } satisfies ErrorBody);
  }

  private httpBody(
    exception: HttpException,
    status: number,
    url: string,
  ): ErrorBody | object {
    const raw = exception.getResponse();
    if (typeof raw === 'object' && 'errors' in raw) {
      return raw;
    }
    let message = messageOf(exception);
    const errorCode =
      typeof raw === 'object'
        ? (raw as { errorCode?: unknown }).errorCode
        : undefined;

    if (
      status === Number(HttpStatus.UNAUTHORIZED) &&
      errorCode === 'missing_credentials'
    ) {
      message = NOT_LOGGED_IN_MESSAGE;
    } else if (
      status === Number(HttpStatus.FORBIDDEN) &&
      message === 'Forbidden'
    ) {
      message = NOT_ALLOWED_MESSAGE;
    } else if (status === Number(HttpStatus.TOO_MANY_REQUESTS)) {
      message = TOO_MANY_REQUESTS_MESSAGE;
    } else if (
      status === Number(HttpStatus.NOT_FOUND) &&
      message.startsWith('Cannot ')
    ) {
      message = `Can not find this route: ${url}`;
    }
    return { status: statusLabel(status), message } satisfies ErrorBody;
  }
}
