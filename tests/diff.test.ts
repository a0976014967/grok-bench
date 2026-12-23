import { describe, expect, it } from "vitest";
import { diffLines, diffStats, diffWords } from "../src/lib/diff";

describe("diff utility", () => {
  it("returns equal ops for identical text", () => {
    const ops = diffWords("same text", "same text");
    expect(ops).toEqual([{ type: "equal", value: "same text" }]);
  });

  it("detects word insertions and deletions", () => {
    const ops = diffWords("fix the bug", "fix the race bug");
    expect(ops.some((op) => op.type === "insert" && op.value.includes("race"))).toBe(true);
    const stats = diffStats(ops);
    expect(stats.inserted).toBeGreaterThan(0);
  });

  it("diffs complete lines", () => {
    const ops = diffLines("alpha\nbeta\ngamma", "alpha\ndelta\ngamma");
    expect(ops.some((op) => op.type === "delete" && op.value.includes("beta"))).toBe(true);
    expect(ops.some((op) => op.type === "insert" && op.value.includes("delta"))).toBe(true);
    expect(ops.some((op) => op.type === "equal" && op.value.includes("alpha"))).toBe(true);
  });

  it("handles empty inputs", () => {
    expect(diffLines("", "only")).toEqual([{ type: "insert", value: "only\n" }]);
    expect(diffWords("", "")).toEqual([]);
  });
});
