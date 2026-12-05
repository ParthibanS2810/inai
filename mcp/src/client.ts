import type { McpConfig } from "./config.js";

export class InaiClient {
  constructor(private readonly config: McpConfig) {}

  async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.config.baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(this.config.timeoutMs),
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error
          : `HTTP ${res.status}`;
      throw new Error(`Inai API error: ${message}`);
    }

    return data as T;
  }
}
