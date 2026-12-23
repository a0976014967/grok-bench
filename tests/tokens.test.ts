import { describe, expect, it } from "vitest";
import { estimateChatTokens, estimateCostUsd, estimateTokens, formatCost } from "../src/lib/tokens";

describe("token and cost estimator", () => {
  it("returns zero for empty text", () => {
    expect(estimateTokens("")).toBe(0);
  });

  it("grows with longer prompts and stays deterministic", () => {
    const short = estimateTokens("Fix this");
    const long = estimateTokens("Fix this function and explain the regression risk in one sentence.");
    expect(short).toBeGreaterThan(0);
    expect(long).toBeGreaterThan(short);
    expect(estimateTokens("Fix this")).toBe(short);
  });

  it("counts chat overhead on the input side", () => {
    const usage = estimateChatTokens("You are helpful.", "Hello", "Hi there");
    expect(usage.estimated).toBe(true);
    expect(usage.inputTokens).toBeGreaterThan(estimateTokens("Hello"));
    expect(usage.outputTokens).toBe(estimateTokens("Hi there"));
  });

  it("prices grok-3-mini below grok-4.7 for the same usage", () => {
    const usage = { inputTokens: 1000, outputTokens: 1000, estimated: true };
    const mini = estimateCostUsd("grok-3-mini", usage);
    const flagship = estimateCostUsd("grok-4.7", usage);
    expect(mini).toBeGreaterThan(0);
    expect(flagship).toBeGreaterThan(mini);
    expect(formatCost(flagship)).toMatch(/^\$/);
  });
});
