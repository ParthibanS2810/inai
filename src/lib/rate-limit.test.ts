import { describe, expect, it, vi } from "vitest";
import type Redis from "ioredis";
import { checkRateLimit } from "./rate-limit";

describe("rate-limit", () => {
  it("parses Redis sliding-window Lua response into structured result", async () => {
    const mockRedis = {
      eval: vi.fn().mockResolvedValue([1, 9, 1700000060]),
    } as unknown as Redis;

    const result = await checkRateLimit(
      "ip:127.0.0.1",
      { prefix: "api-v1", limit: 10, windowSeconds: 60 },
      mockRedis,
    );

    expect(result).toEqual({
      allowed: true,
      limit: 10,
      remaining: 9,
      resetAtSeconds: 1700000060,
    });
    expect(mockRedis.eval).toHaveBeenCalledOnce();
  });

  it("reports allowed=false when limit is exceeded", async () => {
    const mockRedis = {
      eval: vi.fn().mockResolvedValue([0, 0, 1700000060]),
    } as unknown as Redis;

    const result = await checkRateLimit(
      "ip:127.0.0.1",
      { prefix: "api-v1", limit: 10, windowSeconds: 60 },
      mockRedis,
    );

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });
});
