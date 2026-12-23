import { describe, expect, it } from "vitest";
import { evaluateAssertions, allPassed } from "../src/lib/assertions";
import { buildDemoRun } from "../src/lib/demo-engine";
import { SUITES } from "../src/lib/presets";

describe("demo engine", () => {
  it("makes default Variant B beat Variant A on every preset case", () => {
    for (const suite of SUITES) {
      for (const testCase of suite.cases) {
        const a = buildDemoRun(suite, testCase, suite.variantA, "a");
        const b = buildDemoRun(suite, testCase, suite.variantB, "b");
        const aResults = evaluateAssertions(a.text, testCase.assertions);
        const bResults = evaluateAssertions(b.text, testCase.assertions);
        expect(allPassed(bResults), `${suite.id}/${testCase.id} B should pass`).toBe(true);
        expect(allPassed(aResults), `${suite.id}/${testCase.id} A should fail`).toBe(false);
      }
    }
  });
});
