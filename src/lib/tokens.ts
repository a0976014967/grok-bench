import { getModel } from "./models";
import type { TokenUsage } from "./types";

const TOKEN_PATTERN = /[A-Za-z0-9_]+|[^\sA-Za-z0-9_]/g;

export function estimateTokens(text: string): number {
  if (!text) return 0;
  const pieces = text.match(TOKEN_PATTERN) ?? [];
  let tokens = 0;
  for (const piece of pieces) {
    if (/^[A-Za-z0-9_]+$/.test(piece)) {
      tokens += Math.max(1, Math.ceil(piece.length / 4));
    } else {
      tokens += 1;
    }
  }
  return tokens;
}

export function estimateChatTokens(systemPrompt: string, userPrompt: string, output: string): TokenUsage {
  const inputTokens = estimateTokens(systemPrompt) + estimateTokens(userPrompt) + 8;
  const outputTokens = estimateTokens(output);
  return { inputTokens, outputTokens, estimated: true };
}

export function estimateCostUsd(model: string, usage: TokenUsage): number {
  const info = getModel(model);
  const input = (usage.inputTokens / 1_000_000) * info.inputPerMillion;
  const output = (usage.outputTokens / 1_000_000) * info.outputPerMillion;
  return input + output;
}

export function formatCost(usd: number): string {
  if (usd === 0) return "$0.00";
  if (usd < 0.0001) return `$${usd.toFixed(6)}`;
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(4)}`;
}

export function formatLatency(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}
