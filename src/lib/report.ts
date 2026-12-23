import { allPassed, assertionLabel, passCount } from "./assertions";
import { formatCost, formatLatency } from "./tokens";
import type { CaseEvalResult, EvalSummary } from "./types";

function rate(passed: number, total: number): string {
  if (total === 0) return "n/a";
  return `${((passed / total) * 100).toFixed(1)}%`;
}

function variantPassStats(cases: CaseEvalResult[], side: "a" | "b") {
  let passedAssertions = 0;
  let totalAssertions = 0;
  let passedCases = 0;
  let latency = 0;
  let cost = 0;
  for (const item of cases) {
    const results = side === "a" ? item.aAssertions : item.bAssertions;
    const counts = passCount(results);
    passedAssertions += counts.passed;
    totalAssertions += counts.total;
    if (allPassed(results)) passedCases += 1;
    latency += side === "a" ? item.a.metrics.latencyMs : item.b.metrics.latencyMs;
    cost += side === "a" ? item.a.metrics.costUsd : item.b.metrics.costUsd;
  }
  return {
    passedAssertions,
    totalAssertions,
    passedCases,
    avgLatency: cases.length ? latency / cases.length : 0,
    totalCost: cost,
  };
}

export function exportJsonReport(summary: EvalSummary): string {
  return JSON.stringify(summary, null, 2);
}

export function exportMarkdownReport(summary: EvalSummary): string {
  const a = variantPassStats(summary.cases, "a");
  const b = variantPassStats(summary.cases, "b");
  const lines: string[] = [
    `# GrokBench evaluation report`,
    ``,
    `- Suite: **${summary.suiteName}**`,
    `- Mode: ${summary.mode === "demo" ? "Demo (simulated responses)" : "Live Grok API"}`,
    `- Compare: ${summary.compareMode === "prompts" ? "Prompt variants" : "Models"}`,
    `- Generated: ${summary.generatedAt}`,
    ``,
    `## Scorecard`,
    ``,
    `| Metric | ${summary.variantA.label} | ${summary.variantB.label} |`,
    `| --- | --- | --- |`,
    `| Model | \`${summary.variantA.model}\` | \`${summary.variantB.model}\` |`,
    `| Case pass rate | ${rate(a.passedCases, summary.cases.length)} (${a.passedCases}/${summary.cases.length}) | ${rate(b.passedCases, summary.cases.length)} (${b.passedCases}/${summary.cases.length}) |`,
    `| Assertion pass rate | ${rate(a.passedAssertions, a.totalAssertions)} (${a.passedAssertions}/${a.totalAssertions}) | ${rate(b.passedAssertions, b.totalAssertions)} (${b.passedAssertions}/${b.totalAssertions}) |`,
    `| Average latency | ${formatLatency(a.avgLatency)} | ${formatLatency(b.avgLatency)} |`,
    `| Estimated cost | ${formatCost(a.totalCost)} | ${formatCost(b.totalCost)} |`,
    ``,
    `## Cases`,
    ``,
  ];

  for (const item of summary.cases) {
    const aCounts = passCount(item.aAssertions);
    const bCounts = passCount(item.bAssertions);
    lines.push(`### ${item.caseName}`);
    lines.push(``);
    lines.push(`Input:`);
    lines.push(``);
    lines.push("```");
    lines.push(item.input);
    lines.push("```");
    lines.push(``);
    lines.push(
      `| Check | ${summary.variantA.label} | ${summary.variantB.label} |`,
    );
    lines.push(`| --- | --- | --- |`);
    const total = Math.max(item.aAssertions.length, item.bAssertions.length);
    for (let i = 0; i < total; i += 1) {
      const left = item.aAssertions[i];
      const right = item.bAssertions[i];
      const label = left ? assertionLabelFromResult(item, i) : right ? assertionLabelFromResult(item, i) : `check ${i + 1}`;
      lines.push(
        `| ${label} | ${left ? (left.passed ? "PASS" : "FAIL") : "—"} | ${right ? (right.passed ? "PASS" : "FAIL") : "—"} |`,
      );
    }
    lines.push(
      `| Assertions | ${aCounts.passed}/${aCounts.total} | ${bCounts.passed}/${bCounts.total} |`,
    );
    lines.push(
      `| Latency | ${formatLatency(item.a.metrics.latencyMs)} | ${formatLatency(item.b.metrics.latencyMs)} |`,
    );
    lines.push(``);
    lines.push(`**${summary.variantA.label} output**`);
    lines.push(``);
    lines.push("```");
    lines.push(item.a.error ? `ERROR: ${item.a.error}` : item.a.text);
    lines.push("```");
    lines.push(``);
    lines.push(`**${summary.variantB.label} output**`);
    lines.push(``);
    lines.push("```");
    lines.push(item.b.error ? `ERROR: ${item.b.error}` : item.b.text);
    lines.push("```");
    lines.push(``);
  }

  lines.push(`## Notes`);
  lines.push(``);
  lines.push(
    summary.mode === "demo"
      ? `Demo Mode uses simulated streaming responses. Assertion evaluation, diffs, token estimates, and this report are computed locally from those outputs.`
      : `Live Mode sends requests through the GrokBench proxy to the xAI Chat Completions API. Token counts use API usage when present and estimates otherwise.`,
  );
  lines.push(``);
  return lines.join("\n");
}

function assertionLabelFromResult(item: CaseEvalResult, index: number): string {
  const result = item.aAssertions[index] ?? item.bAssertions[index];
  if (!result) return `check ${index + 1}`;
  return result.type;
}

export function downloadText(filename: string, contents: string, mime: string): void {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export { assertionLabel };
