import type { TestCase, VariantConfig } from "./types";

export function renderUserPrompt(template: string, testCase: TestCase): string {
  return template.replaceAll("{{input}}", testCase.input).replaceAll("{{name}}", testCase.name);
}

export function promptFingerprint(config: VariantConfig): string {
  return [
    config.model,
    config.systemPrompt.trim(),
    config.userPrompt.trim(),
    String(config.temperature),
    String(config.maxTokens),
    config.structuredOutput ? "1" : "0",
    config.jsonSchema.trim(),
  ].join("\n---\n");
}

export function promptStrength(config: VariantConfig): number {
  const text = `${config.systemPrompt}\n${config.userPrompt}`.toLowerCase();
  let score = 0;
  score += Math.min(30, Math.floor(config.systemPrompt.trim().length / 18));
  if (/(json|schema|structured)/.test(text)) score += 16;
  if (/(must|only|do not|exactly|never|required)/.test(text)) score += 14;
  if (/(step|format|return|output)/.test(text)) score += 8;
  if (config.structuredOutput) score += 18;
  if (config.jsonSchema.trim()) score += 10;
  if (config.temperature <= 0.3) score += 8;
  if (config.temperature >= 1.1) score -= 10;
  return score;
}
