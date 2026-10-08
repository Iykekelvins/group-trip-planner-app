import { BadRequestException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ZodValidationPipe } from "./zod-validation.pipe.js";

const schema = z.object({
  title: z.string().trim().min(1),
  people: z.coerce.number().int().positive(),
  items: z.array(z.object({ amount: z.number().int() })).default([]),
});
const pipe = new ZodValidationPipe(schema);

function issuesOf(input: unknown) {
  try {
    pipe.transform(input);
  } catch (error) {
    expect(error).toBeInstanceOf(BadRequestException);
    return (error as BadRequestException).getResponse();
  }
  throw new Error("expected validation to fail");
}

describe("ZodValidationPipe", () => {
  it("returns parsed data, not the raw input", () => {
    expect(pipe.transform({ title: "  Zanzibar  ", people: "4" })).toEqual({
      title: "Zanzibar",
      people: 4,
      items: [],
    });
  });

  it("reports every invalid field in the ApiError shape", () => {
    expect(issuesOf({ title: "", people: -1 })).toEqual({
      error: "validation",
      message: "Some fields are invalid",
      issues: {
        title: [expect.any(String)],
        people: [expect.any(String)],
      },
    });
  });

  it("keys nested fields by their path", () => {
    const body = issuesOf({ title: "Trip", people: 2, items: [{ amount: 1.5 }] }) as { issues: object };
    expect(Object.keys(body.issues)).toEqual(["items.0.amount"]);
  });

  it("reports a non-object body under _root", () => {
    const body = issuesOf("not an object") as { issues: object };
    expect(Object.keys(body.issues)).toEqual(["_root"]);
  });
});
