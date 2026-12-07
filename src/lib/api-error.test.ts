import { describe, expect, it } from "vitest";
import { handleInternalApiError, isValidUuid } from "./api-error";
import { ForbiddenError, UnauthorizedError } from "./workspace";

describe("api-error", () => {
  it("validates UUID strings", () => {
    expect(isValidUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid(null)).toBe(false);
  });

  it("maps auth and Postgres errors to proper HTTP statuses", async () => {
    expect(handleInternalApiError(new UnauthorizedError()).status).toBe(401);
    expect(handleInternalApiError(new ForbiddenError()).status).toBe(403);
    expect(handleInternalApiError({ code: "22P02" }).status).toBe(400);
    expect(handleInternalApiError({ code: "23505" }).status).toBe(409);
  });
});
