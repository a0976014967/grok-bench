import { lookupDemoResponse } from "./presets";
import { modelQuality } from "./models";
import { promptFingerprint, promptStrength, renderUserPrompt } from "./prompt";
import { estimateChatTokens, estimateCostUsd } from "./tokens";
import type { Suite, TestCase, VariantConfig, VariantRun } from "./types";

export type DemoQuality = "weak" | "strong";

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function resolveDemoQuality(
  suite: Suite,
  config: VariantConfig,
  side: "a" | "b",
): DemoQuality {
  const baseline = side === "a" ? suite.variantA : suite.variantB;
  const unchanged = promptFingerprint(config) === promptFingerprint(baseline);
  if (unchanged) {
    return side === "a" ? "weak" : "strong";
  }

  const strength = promptStrength(config);
  const quality = modelQuality(config.model);
  let score = strength;
  if (quality === "flagship") score += 12;
  if (quality === "mini") score -= 16;
  if (quality === "standard") score -= 4;
  return score >= 52 ? "strong" : "weak";
}

function synthesizeCustom(suite: Suite, testCase: TestCase, quality: DemoQuality, config: VariantConfig): string {
  const snippet = testCase.input.trim().slice(0, 180);
  if (suite.id === "json-extract" || config.structuredOutput) {
    if (quality === "weak") {
      return `I reviewed the input and the main details appear to be:\n${snippet}\nI can convert this to JSON if needed.`;
    }
    return JSON.stringify(
      {
        summary: testCase.name,
        source_excerpt: snippet,
        structured: true,
      },
      null,
      2,
    );
  }
  if (suite.id === "sql-gen") {
    if (quality === "weak") {
      return `SELECT * FROM orders;\n-- request: ${testCase.name}`;
    }
    return `SELECT o.id, o.status, o.total_cents\nFROM orders o\nWHERE o.status = 'paid'\nORDER BY o.created_at DESC\nLIMIT 50;\n-- ${testCase.name}`;
  }
  if (suite.id === "api-triage") {
    if (quality === "weak") {
      return `This looks like an API failure. Check the service logs for: ${snippet}`;
    }
    return JSON.stringify(
      {
        severity: "medium",
        status_code: 500,
        likely_cause: `Custom case ${testCase.name} needs log correlation`,
        next_action: "Capture the trace id, inspect the failing dependency, and retry with backoff",
      },
      null,
      2,
    );
  }
  if (quality === "weak") {
    return `The snippet may have a bug. Review the control flow and try a small rewrite.\n\n${snippet}`;
  }
  return `${snippet}\nNOTE: Custom case reviewed with the constrained repair prompt.`;
}

export function buildDemoText(
  suite: Suite,
  testCase: TestCase,
  config: VariantConfig,
  side: "a" | "b",
): { text: string; quality: DemoQuality } {
  const quality = resolveDemoQuality(suite, config, side);
  const canned = lookupDemoResponse(suite.id, testCase.id, quality);
  let text = canned ?? synthesizeCustom(suite, testCase, quality, config);

  if (config.temperature >= 1.1 && quality === "weak") {
    text += "\n\nI can also suggest a few alternative approaches if you want to explore them.";
  }
  if (config.maxTokens < 80) {
    text = text.slice(0, Math.max(40, config.maxTokens * 4));
  }
  return { text, quality };
}

export function simulateLatencyMs(config: VariantConfig, text: string, side: "a" | "b"): number {
  const seed = hashString(`${config.model}:${text}:${side}`);
  const base = modelQuality(config.model) === "mini" ? 280 : modelQuality(config.model) === "flagship" ? 640 : 520;
  const stream = Math.min(900, Math.round(text.length * 1.6));
  return base + stream + (seed % 90);
}

export function buildDemoRun(
  suite: Suite,
  testCase: TestCase,
  config: VariantConfig,
  side: "a" | "b",
): VariantRun {
  const { text } = buildDemoText(suite, testCase, config, side);
  const userPrompt = renderUserPrompt(config.userPrompt, testCase);
  const usage = estimateChatTokens(config.systemPrompt, userPrompt, text);
  const latencyMs = simulateLatencyMs(config, text, side);
  return {
    text,
    metrics: {
      latencyMs,
      usage,
      costUsd: estimateCostUsd(config.model, usage),
      model: config.model,
    },
  };
}

export async function streamText(
  text: string,
  onChunk: (partial: string) => void,
  options?: { signal?: AbortSignal; chunkSize?: number; delayMs?: number },
): Promise<void> {
  const chunkSize = options?.chunkSize ?? 18;
  const delayMs = options?.delayMs ?? 12;
  let cursor = 0;
  while (cursor < text.length) {
    if (options?.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    cursor = Math.min(text.length, cursor + chunkSize);
    onChunk(text.slice(0, cursor));
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}
