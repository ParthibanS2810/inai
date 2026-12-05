import { describe, expect, it } from "vitest";
import { loadMcpConfig } from "./config.js";

describe("mcp config", () => {
  it("allows http:// for localhost and enforces https:// for remote hosts", () => {
    const local = loadMcpConfig({
      INAI_BASE_URL: "http://localhost:3000",
      INAI_API_KEY: "inai_live_test_123",
    });
    expect(local.enableWrites).toBe(false);
    expect(local.timeoutMs).toBe(15_000);

    expect(() =>
      loadMcpConfig({
        INAI_BASE_URL: "http://crm.example.com",
        INAI_API_KEY: "inai_live_test_123",
      }),
    ).toThrow(/https:\/\//);

    const remote = loadMcpConfig({
      INAI_BASE_URL: "https://crm.example.com/",
      INAI_API_KEY: "inai_live_test_123",
      INAI_ENABLE_WRITES: "true",
    });
    expect(remote.baseUrl).toBe("https://crm.example.com");
    expect(remote.enableWrites).toBe(true);
  });
});
