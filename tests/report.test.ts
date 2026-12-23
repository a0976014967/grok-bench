import { describe, expect, it } from "vitest";
import { evaluateAssertions } from "../src/lib/assertions";
import { exportJsonReport, exportMarkdownReport } from "../src/lib/report";
import type { EvalSummary } from "../src/lib/types";

const summary: EvalSummary = {
  suiteId: "json-extract",
  suiteName: "Structured JSON Extraction",
  mode: "demo",
  compareMode: "prompts",
  generatedAt: "2026-12-23T00:00:00.000Z",
  variantA: {
    label: "Variant A",
    model: "grok-4.7",
    systemPrompt: "Extract details.",
    userPrompt: "{{input}}",
    temperature: 0.7,
    maxTokens: 400,
    jsonSchema: "",
    structuredOutput: false,
  },
  variantB: {
    label: "Variant B",
    model: "grok-4.7",
    systemPrompt: "Return JSON only.",
    userPrompt: "{{input}}",
    temperature: 0,
    maxTokens: 400,
    jsonSchema: "{}",
    structuredOutput: true,
  },
  cases: [
    {
      caseId: "northwind",
      caseName: "Northwind paper invoice",
      input: "INVOICE #NW-20418",
      a: {
        text: "Invoice NW-20418",
        metrics: {
          latencyMs: 420,
          usage: { inputTokens: 20, outputTokens: 8, estimated: true },
          costUsd: 0.0001,
          model: "grok-4.7",
        },
      },
      b: {
        text: '{"invoice_id":"NW-20418"}',
        metrics: {
          latencyMs: 510,
          usage: { inputTokens: 24, outputTokens: 12, estimated: true },
          costUsd: 0.0002,
          model: "grok-4.7",
        },
      },
      aAssertions: evaluateAssertions("Invoice NW-20418", [
        { id: "1", type: "valid_json" },
        { id: "2", type: "contains", value: "NW-20418" },
      ]),
      bAssertions: evaluateAssertions('{"invoice_id":"NW-20418"}', [
        { id: "1", type: "valid_json" },
        { id: "2", type: "contains", value: "NW-20418" },
      ]),
    },
  ],
};

describe("report exporter", () => {
  it("writes a markdown scorecard with pass rates and outputs", () => {
    const markdown = exportMarkdownReport(summary);
    expect(markdown).toContain("# GrokBench evaluation report");
    expect(markdown).toContain("Structured JSON Extraction");
    expect(markdown).toContain("Demo (simulated responses)");
    expect(markdown).toContain("| Case pass rate |");
    expect(markdown).toContain("Northwind paper invoice");
    expect(markdown).toContain("FAIL");
    expect(markdown).toContain("PASS");
    expect(markdown).toContain('{"invoice_id":"NW-20418"}');
  });

  it("exports pretty JSON that round-trips", () => {
    const json = exportJsonReport(summary);
    const parsed = JSON.parse(json) as EvalSummary;
    expect(parsed.suiteId).toBe("json-extract");
    expect(parsed.cases).toHaveLength(1);
    expect(json.startsWith("{\n")).toBe(true);
  });
});
