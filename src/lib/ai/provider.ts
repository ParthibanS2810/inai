export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmGenerateParams {
  provider: string;
  model: string;
  apiKey: string;
  baseUrl?: string | null;
  messages: LlmMessage[];
}

export interface LlmGenerateResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
}

const AI_TIMEOUT_MS = 30_000;

export async function generateLlmReply(params: LlmGenerateParams): Promise<LlmGenerateResult> {
  if (params.provider === "anthropic") {
    const systemMsg = params.messages.find((m) => m.role === "system")?.content ?? "";
    const chatMsgs = params.messages
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: m.role, content: m.content }));

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      headers: {
        "x-api-key": params.apiKey,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: 600,
        system: systemMsg,
        messages: chatMsgs,
      }),
    });

    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
      error?: { message?: string };
    };

    if (!res.ok) {
      throw new Error(data.error?.message ?? `Anthropic error (${res.status})`);
    }

    return {
      text: data.content?.[0]?.text?.trim() ?? "",
      promptTokens: data.usage?.input_tokens ?? 0,
      completionTokens: data.usage?.output_tokens ?? 0,
    };
  }

  const base = (params.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: params.model,
      messages: params.messages,
      max_tokens: 600,
    }),
  });

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(data.error?.message ?? `LLM error (${res.status})`);
  }

  return {
    text: data.choices?.[0]?.message?.content?.trim() ?? "",
    promptTokens: data.usage?.prompt_tokens ?? 0,
    completionTokens: data.usage?.completion_tokens ?? 0,
  };
}

/**
 * Generates a 1536-dim embedding vector using an OpenAI-compatible `/embeddings` endpoint.
 */
export async function generateEmbedding(params: {
  apiKey: string;
  input: string;
  baseUrl?: string | null;
  model?: string;
}): Promise<number[] | null> {
  try {
    const base = (params.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
    const res = await fetch(`${base}/embeddings`, {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: params.model ?? "text-embedding-3-small",
        input: params.input.slice(0, 8000),
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
    return data.data?.[0]?.embedding ?? null;
  } catch {
    return null;
  }
}
