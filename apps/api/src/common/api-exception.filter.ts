import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { ApiError } from "@trip/shared";
import type { Response } from "express";

// Turns every thrown error into the ApiError shape.
// Unknown errors (bugs, database failures) are logged in full but reach the client only as
// "internal": stack traces and SQL errors can leak table names, queries or data.
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      // Already our shape (e.g. from ZodValidationPipe): pass it through.
      const body: ApiError = isApiError(response)
        ? response
        : { error: String(HttpStatus[status] ?? "error").toLowerCase(), message: exception.message };
      res.status(status).json(body);
      return;
    }

    this.logger.error(exception);
    const body: ApiError = { error: "internal", message: "Something went wrong" };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === "object" && value !== null && "error" in value && !("statusCode" in value);
}
