import { renderUserPrompt } from "./prompt";
import { estimateChatTokens, estimateCostUsd } from "./tokens";
import type { TestCase, VariantConfig, VariantRun } from "./types";

export type LiveRequest = {
  config: VariantConfig;
  testCase: TestCase;
  apiKey?: string;
  signal?: AbortSignal;
  onChunk?: (partial: string) => void;
};

type ChatResponse = {
  choices?: Array<{ message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string } | string;
};

function parseSchema(schemaText: string): unknown {
  return JSON.parse(schemaText);
}

export async function runLiveCompletion(request: LiveRequest): Promise<VariantRun> {
  const started = performance.now();
  const userPrompt = renderUserPrompt(request.config.userPrompt, request.testCase);
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (request.apiKey) headers["x-xai-key"] = request.apiKey;

  let schema: unknown;
  if (request.config.structuredOutput && request.config.jsonSchema.trim()) {
    try {
      schema = parseSchema(request.config.jsonSchema);
    } catch {
      return {
        text: "",
        error: "JSON Schema is not valid JSON",
        metrics: {
          latencyMs: 0,
          usage: { inputTokens: 0, outputTokens: 0, estimated: true },
          costUsd: 0,
          model: request.config.model,
        },
      };
    }
  }

  const response = await fetch("/api/chat", {
    method: "POST",
    headers,
    signal: request.signal,
    body: JSON.stringify({
      model: request.config.model,
      temperature: request.config.temperature,
      max_tokens: request.config.maxTokens,
      stream: Boolean(request.onChunk),
      messages: [
        { role: "system", content: request.config.systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format:
        request.config.structuredOutput && schema
          ? {
              type: "json_schema",
              json_schema: {
                name: "grokbench_output",
                strict: true,
                schema,
              },
            }
          : undefined,
    }),
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = (await response.json()) as { error?: string };
      if (payload.error) message = payload.error;
    } catch {
      // keep status message
    }
    return {
      text: "",
      error: message,
      metrics: {
        latencyMs: performance.now() - started,
        usage: { inputTokens: 0, outputTokens: 0, estimated: true },
        costUsd: 0,
        model: request.config.model,
      },
    };
  }

  let text = "";
  let usage = estimateChatTokens(request.config.systemPrompt, userPrompt, "");

  if (request.onChunk && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const line of parts) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "[DONE]") continue;
        try {
          const event = JSON.parse(data) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          const delta = event.choices?.[0]?.delta?.content;
          if (delta) {
            text += delta;
            request.onChunk(text);
          }
          if (event.usage?.prompt_tokens != null && event.usage.completion_tokens != null) {
            usage = {
              inputTokens: event.usage.prompt_tokens,
              outputTokens: event.usage.completion_tokens,
              estimated: false,
            };
          }
        } catch {
          // ignore malformed keep-alives
        }
      }
    }
  } else {
    const payload = (await response.json()) as ChatResponse;
    text = payload.choices?.[0]?.message?.content ?? "";
    if (payload.usage?.prompt_tokens != null && payload.usage.completion_tokens != null) {
      usage = {
        inputTokens: payload.usage.prompt_tokens,
        outputTokens: payload.usage.completion_tokens,
        estimated: false,
      };
    }
  }

  if (usage.estimated) {
    usage = estimateChatTokens(request.config.systemPrompt, userPrompt, text);
  }

  return {
    text,
    metrics: {
      latencyMs: performance.now() - started,
      usage,
      costUsd: estimateCostUsd(request.config.model, usage),
      model: request.config.model,
    },
  };
}

export async function fetchServerStatus(): Promise<{ serverKeyConfigured: boolean }> {
  try {
    const response = await fetch("/api/status");
    if (!response.ok) return { serverKeyConfigured: false };
    return (await response.json()) as { serverKeyConfigured: boolean };
  } catch {
    return { serverKeyConfigured: false };
  }
}
