import { BadRequestException, type PipeTransform } from "@nestjs/common";
import { type ApiError, issuesByField } from "@trip/shared";
import type { z } from "zod";

// Runs a Zod schema on a request's body, query or params before the handler sees it.
// Usage: @Body(new ZodValidationPipe(createTripSchema)) body: CreateTrip
// The handler receives parsed data (trimmed, coerced, defaults applied), never the raw input.
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    const body: ApiError = { error: "validation", message: "Some fields are invalid", issues: issuesByField(result.error.issues) };
    throw new BadRequestException(body);
  }
}
