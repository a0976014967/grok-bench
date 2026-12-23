export type AssertionType =
  | "valid_json"
  | "contains"
  | "not_contains"
  | "regex_match"
  | "max_length"
  | "json_keys_present";

export type Assertion =
  | { id: string; type: "valid_json" }
  | { id: string; type: "contains"; value: string; caseSensitive?: boolean }
  | { id: string; type: "not_contains"; value: string; caseSensitive?: boolean }
  | { id: string; type: "regex_match"; pattern: string; flags?: string }
  | { id: string; type: "max_length"; max: number }
  | { id: string; type: "json_keys_present"; keys: string[] };

export type AssertionResult = {
  assertionId: string;
  type: AssertionType;
  passed: boolean;
  message: string;
};

export type TestCase = {
  id: string;
  name: string;
  input: string;
  assertions: Assertion[];
};

export type VariantConfig = {
  label: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
  jsonSchema: string;
  structuredOutput: boolean;
};

export type TokenUsage = {
  inputTokens: number;
  outputTokens: number;
  estimated: boolean;
};

export type RunMetrics = {
  latencyMs: number;
  usage: TokenUsage;
  costUsd: number;
  model: string;
};

export type VariantRun = {
  text: string;
  metrics: RunMetrics;
  error?: string;
};

export type CaseEvalResult = {
  caseId: string;
  caseName: string;
  input: string;
  a: VariantRun;
  b: VariantRun;
  aAssertions: AssertionResult[];
  bAssertions: AssertionResult[];
};

export type EvalSummary = {
  suiteId: string;
  suiteName: string;
  mode: "demo" | "live";
  compareMode: "prompts" | "models";
  generatedAt: string;
  variantA: VariantConfig;
  variantB: VariantConfig;
  cases: CaseEvalResult[];
};

export type DiffOp = {
  type: "equal" | "insert" | "delete";
  value: string;
};

export type Suite = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  variantA: VariantConfig;
  variantB: VariantConfig;
  cases: TestCase[];
  schemaHint?: string;
};
