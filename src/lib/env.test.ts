import { afterEach, describe, expect, it } from "vitest";
import { getEnv, resetEnvCache } from "./env";

describe("env", () => {
  const originalKey = process.env.ENCRYPTION_KEY;

  afterEach(() => {
    process.env.ENCRYPTION_KEY = originalKey;
    resetEnvCache();
  });

  it("validates valid environment configuration", () => {
    resetEnvCache();
    const env = getEnv();
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.ENCRYPTION_KEY).toHaveLength(64);
  });

  it("throws when ENCRYPTION_KEY is malformed", () => {
    resetEnvCache();
    process.env.ENCRYPTION_KEY = "not-a-valid-hex-key";
    expect(() => getEnv()).toThrow(/ENCRYPTION_KEY/);
  });
});
