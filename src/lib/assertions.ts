import { readPath, tryParseJson } from "./json";
import type { Assertion, AssertionResult } from "./types";

function includes(haystack: string, needle: string, caseSensitive: boolean): boolean {
  if (caseSensitive) return haystack.includes(needle);
  return haystack.toLowerCase().includes(needle.toLowerCase());
}

export function evaluateAssertion(output: string, assertion: Assertion): AssertionResult {
  switch (assertion.type) {
    case "valid_json": {
      const parsed = tryParseJson(output);
      return {
        assertionId: assertion.id,
        type: assertion.type,
        passed: parsed.ok,
        message: parsed.ok ? "Output is valid JSON" : `Invalid JSON: ${parsed.error}`,
      };
    }
    case "contains": {
      const caseSensitive = assertion.caseSensitive ?? true;
      const passed = includes(output, assertion.value, caseSensitive);
      return {
        assertionId: assertion.id,
        type: assertion.type,
        passed,
        message: passed
          ? `Contains ${JSON.stringify(assertion.value)}`
          : `Missing ${JSON.stringify(assertion.value)}`,
      };
    }
    case "not_contains": {
      const caseSensitive = assertion.caseSensitive ?? true;
      const found = includes(output, assertion.value, caseSensitive);
      return {
        assertionId: assertion.id,
        type: assertion.type,
        passed: !found,
        message: found
          ? `Unexpected ${JSON.stringify(assertion.value)}`
          : `Does not contain ${JSON.stringify(assertion.value)}`,
      };
    }
    case "regex_match": {
      try {
        const regex = new RegExp(assertion.pattern, assertion.flags ?? "");
        const passed = regex.test(output);
        return {
          assertionId: assertion.id,
          type: assertion.type,
          passed,
          message: passed
            ? `Matched /${assertion.pattern}/${assertion.flags ?? ""}`
            : `Did not match /${assertion.pattern}/${assertion.flags ?? ""}`,
        };
      } catch (error) {
        return {
          assertionId: assertion.id,
          type: assertion.type,
          passed: false,
          message: `Invalid regex: ${error instanceof Error ? error.message : "unknown error"}`,
        };
      }
    }
    case "max_length": {
      const length = output.length;
      const passed = length <= assertion.max;
      return {
        assertionId: assertion.id,
        type: assertion.type,
        passed,
        message: passed
          ? `Length ${length} ≤ ${assertion.max}`
          : `Length ${length} exceeds ${assertion.max}`,
      };
    }
    case "json_keys_present": {
      const parsed = tryParseJson(output);
      if (!parsed.ok) {
        return {
          assertionId: assertion.id,
          type: assertion.type,
          passed: false,
          message: `Cannot read keys: ${parsed.error}`,
        };
      }
      const missing = assertion.keys.filter((key) => !readPath(parsed.value, key).found);
      return {
        assertionId: assertion.id,
        type: assertion.type,
        passed: missing.length === 0,
        message:
          missing.length === 0
            ? `Keys present: ${assertion.keys.join(", ")}`
            : `Missing keys: ${missing.join(", ")}`,
      };
    }
  }
}

export function evaluateAssertions(output: string, assertions: Assertion[]): AssertionResult[] {
  return assertions.map((assertion) => evaluateAssertion(output, assertion));
}

export function passCount(results: AssertionResult[]): { passed: number; total: number } {
  return {
    passed: results.filter((result) => result.passed).length,
    total: results.length,
  };
}

export function allPassed(results: AssertionResult[]): boolean {
  return results.length > 0 && results.every((result) => result.passed);
}

export function assertionLabel(assertion: Assertion): string {
  switch (assertion.type) {
    case "valid_json":
      return "valid_json";
    case "contains":
      return `contains ${JSON.stringify(assertion.value)}`;
    case "not_contains":
      return `not_contains ${JSON.stringify(assertion.value)}`;
    case "regex_match":
      return `regex_match /${assertion.pattern}/${assertion.flags ?? ""}`;
    case "max_length":
      return `max_length ${assertion.max}`;
    case "json_keys_present":
      return `json_keys_present ${assertion.keys.join(", ")}`;
  }
}
