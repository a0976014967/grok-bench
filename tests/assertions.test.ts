import { describe, expect, it } from "vitest";
import { allPassed, evaluateAssertion, evaluateAssertions } from "../src/lib/assertions";

describe("assertion engine", () => {
  it("accepts raw and fenced JSON", () => {
    expect(evaluateAssertion('{"ok":true}', { id: "1", type: "valid_json" }).passed).toBe(true);
    expect(evaluateAssertion("```json\n{\"ok\":true}\n```", { id: "1", type: "valid_json" }).passed).toBe(true);
    expect(evaluateAssertion("not json", { id: "1", type: "valid_json" }).passed).toBe(false);
  });

  it("supports contains and not_contains with case folding", () => {
    const output = "Status: Paid";
    expect(
      evaluateAssertion(output, { id: "1", type: "contains", value: "paid", caseSensitive: false }).passed,
    ).toBe(true);
    expect(evaluateAssertion(output, { id: "2", type: "contains", value: "paid" }).passed).toBe(false);
    expect(
      evaluateAssertion(output, { id: "3", type: "not_contains", value: "refund", caseSensitive: false }).passed,
    ).toBe(true);
  });

  it("evaluates regex_match and reports invalid patterns", () => {
    expect(
      evaluateAssertion("LIMIT 10;", { id: "1", type: "regex_match", pattern: "limit\\s+10", flags: "i" }).passed,
    ).toBe(true);
    const invalid = evaluateAssertion("abc", { id: "2", type: "regex_match", pattern: "(" });
    expect(invalid.passed).toBe(false);
    expect(invalid.message).toMatch(/Invalid regex/);
  });

  it("enforces max_length", () => {
    expect(evaluateAssertion("abcd", { id: "1", type: "max_length", max: 4 }).passed).toBe(true);
    expect(evaluateAssertion("abcde", { id: "1", type: "max_length", max: 4 }).passed).toBe(false);
  });

  it("checks top-level and nested JSON keys", () => {
    const output = '{"invoice_id":"NW-1","meta":{"currency":"USD"}}';
    expect(
      evaluateAssertion(output, {
        id: "1",
        type: "json_keys_present",
        keys: ["invoice_id", "meta.currency"],
      }).passed,
    ).toBe(true);
    const missing = evaluateAssertion(output, {
      id: "2",
      type: "json_keys_present",
      keys: ["invoice_id", "total"],
    });
    expect(missing.passed).toBe(false);
    expect(missing.message).toMatch(/total/);
  });

  it("aggregates a mixed assertion list", () => {
    const results = evaluateAssertions('{"id":"1"}', [
      { id: "a", type: "valid_json" },
      { id: "b", type: "json_keys_present", keys: ["id"] },
      { id: "c", type: "contains", value: "missing" },
    ]);
    expect(results.map((result) => result.passed)).toEqual([true, true, false]);
    expect(allPassed(results)).toBe(false);
  });
});
