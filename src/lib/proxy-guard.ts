import { isAllowedModel } from "./models";

export const MAX_BODY_BYTES = 80_000;
export const MAX_PROMPT_CHARS = 20_000;
export const MAX_TOKENS_CAP = 2048;
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX = 30;

export type ChatProxyBody = {
  model?: unknown;
  temperature?: unknown;
  max_tokens?: unknown;
  stream?: unknown;
  messages?: unknown;
  response_format?: unknown;
};

export type ValidatedChatRequest = {
  model: string;
  temperature: number;
  max_tokens: number;
  stream: boolean;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  response_format?: unknown;
};

export function validateChatBody(body: ChatProxyBody): { ok: true; value: ValidatedChatRequest } | { ok: false; error: string } {
  if (typeof body.model !== "string" || !isAllowedModel(body.model)) {
    return { ok: false, error: "Unsupported model" };
  }
  const temperature = typeof body.temperature === "number" ? body.temperature : 0.2;
  if (temperature < 0 || temperature > 2) {
    return { ok: false, error: "temperature must be between 0 and 2" };
  }
  const maxTokens = typeof body.max_tokens === "number" ? Math.floor(body.max_tokens) : 700;
  if (maxTokens < 1 || maxTokens > MAX_TOKENS_CAP) {
    return { ok: false, error: `max_tokens must be between 1 and ${MAX_TOKENS_CAP}` };
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 8) {
    return { ok: false, error: "messages must be a non-empty array" };
  }
  const messages: ValidatedChatRequest["messages"] = [];
  for (const message of body.messages) {
    if (!message || typeof message !== "object") {
      return { ok: false, error: "Invalid message" };
    }
    const role = (message as { role?: unknown }).role;
    const content = (message as { content?: unknown }).content;
    if (role !== "system" && role !== "user" && role !== "assistant") {
      return { ok: false, error: "Invalid message role" };
    }
    if (typeof content !== "string" || content.length === 0 || content.length > MAX_PROMPT_CHARS) {
      return { ok: false, error: "Invalid message content" };
    }
    messages.push({ role, content });
  }
  return {
    ok: true,
    value: {
      model: body.model,
      temperature,
      max_tokens: maxTokens,
      stream: body.stream === true,
      messages,
      response_format: body.response_format,
    },
  };
}

const hits = new Map<string, number[]>();

export function rateLimit(ip: string, now = Date.now()): boolean {
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const recent = (hits.get(ip) ?? []).filter((stamp) => stamp > windowStart);
  if (recent.length >= RATE_LIMIT_MAX) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

export function readApiKey(headerValue: string | null, envKey: string | undefined): string | null {
  const visitor = headerValue?.trim();
  if (visitor) {
    if (visitor.length < 12 || visitor.length > 256) return null;
    return visitor;
  }
  const server = envKey?.trim();
  return server ? server : null;
}
