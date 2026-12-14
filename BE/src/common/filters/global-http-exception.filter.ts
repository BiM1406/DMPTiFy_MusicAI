import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '@prisma/client';

const STATUS_CODE_MAP: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'UNPROCESSABLE_ENTITY',
  429: 'TOO_MANY_REQUESTS',
  500: 'INTERNAL_SERVER_ERROR',
};

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let code = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      code = STATUS_CODE_MAP[statusCode] ?? `HTTP_${statusCode}`;
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const body = exceptionResponse as Record<string, unknown>;
        if (Array.isArray(body.message)) {
          message = body.message.map(String).join('; ');
        } else if (typeof body.message === 'string' && body.message.length > 0) {
          message = body.message;
        } else {
          message = exception.message;
        }
        if (typeof body.code === 'string' && body.code.length > 0) {
          code = body.code;
        }
      } else {
        message = exception.message;
      }
    } else if (exception instanceof Prisma.PrismaClientInitializationError ||
        (exception instanceof Prisma.PrismaClientKnownRequestError &&
         ['P1001', 'P1002', 'P1008', 'P1017', 'P2021', 'P2022', 'P2024'].includes(exception.code))) {
      statusCode = HttpStatus.SERVICE_UNAVAILABLE;
      code = 'DATABASE_UNAVAILABLE';
      message = 'Database is not available';
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2003', 'P2034'].includes(exception.code)) {
      statusCode = HttpStatus.CONFLICT;
      code = 'DATA_CONFLICT';
      message = 'The data changed or conflicts with an existing record';
    } else if (exception instanceof Error) {
      this.logger.error(exception.name);
    } else {
      this.logger.error('Unexpected non-Error exception');
    }

    response.status(statusCode).json({
      success: false,
      error: {
        statusCode,
        message,
        code,
      },
    });
  }
}
