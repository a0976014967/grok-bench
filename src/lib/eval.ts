import { evaluateAssertions } from "./assertions";
import type { CaseEvalResult, EvalSummary, Suite, TestCase, VariantConfig, VariantRun } from "./types";

export function scoreCase(
  testCase: TestCase,
  a: VariantRun,
  b: VariantRun,
): CaseEvalResult {
  return {
    caseId: testCase.id,
    caseName: testCase.name,
    input: testCase.input,
    a,
    b,
    aAssertions: evaluateAssertions(a.error ? "" : a.text, testCase.assertions),
    bAssertions: evaluateAssertions(b.error ? "" : b.text, testCase.assertions),
  };
}

export function buildEvalSummary(args: {
  suite: Suite;
  mode: "demo" | "live";
  compareMode: "prompts" | "models";
  variantA: VariantConfig;
  variantB: VariantConfig;
  cases: CaseEvalResult[];
  generatedAt?: string;
}): EvalSummary {
  return {
    suiteId: args.suite.id,
    suiteName: args.suite.name,
    mode: args.mode,
    compareMode: args.compareMode,
    generatedAt: args.generatedAt ?? new Date().toISOString(),
    variantA: args.variantA,
    variantB: args.variantB,
    cases: args.cases,
  };
}
