"use client";

import { useEffect, useMemo, useState } from "react";
import { DiffViewer } from "@/components/DiffViewer";
import { JsonTree } from "@/components/JsonTree";
import { allPassed, passCount } from "@/lib/assertions";
import { buildDemoRun, streamText } from "@/lib/demo-engine";
import { buildEvalSummary, scoreCase } from "@/lib/eval";
import { createId } from "@/lib/ids";
import { fetchServerStatus, runLiveCompletion } from "@/lib/live-client";
import { MODELS } from "@/lib/models";
import { SUITES, getSuite } from "@/lib/presets";
import { downloadText, exportJsonReport, exportMarkdownReport } from "@/lib/report";
import { inspectStructuredOutput } from "@/lib/schema-inspect";
import { formatCost, formatLatency } from "@/lib/tokens";
import type {
  Assertion,
  AssertionType,
  CaseEvalResult,
  EvalSummary,
  Suite,
  TestCase,
  VariantConfig,
  VariantRun,
} from "@/lib/types";

type View = "playground" | "eval" | "inspector";
type Mode = "demo" | "live";
type CompareMode = "prompts" | "models";

const KEY_STORAGE = "grokbench.xaiKey";

function cloneSuite(suite: Suite): Suite {
  return structuredClone(suite);
}

function emptyRun(): VariantRun {
  return {
    text: "",
    metrics: {
      latencyMs: 0,
      usage: { inputTokens: 0, outputTokens: 0, estimated: true },
      costUsd: 0,
      model: "",
    },
  };
}

export function GrokBenchApp() {
  const [view, setView] = useState<View>("playground");
  const [mode, setMode] = useState<Mode>("demo");
  const [compareMode, setCompareMode] = useState<CompareMode>("prompts");
  const [suiteId, setSuiteId] = useState(SUITES[0].id);
  const [suite, setSuite] = useState<Suite>(() => cloneSuite(SUITES[0]));
  const [caseId, setCaseId] = useState(SUITES[0].cases[0].id);
  const [variantA, setVariantA] = useState<VariantConfig>(SUITES[0].variantA);
  const [variantB, setVariantB] = useState<VariantConfig>(SUITES[0].variantB);
  const [runA, setRunA] = useState<VariantRun>(emptyRun());
  const [runB, setRunB] = useState<VariantRun>(emptyRun());
  const [streamA, setStreamA] = useState("");
  const [streamB, setStreamB] = useState("");
  const [busy, setBusy] = useState(false);
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalSummary, setEvalSummary] = useState<EvalSummary | null>(null);
  const [diffMode, setDiffMode] = useState<"line" | "word">("line");
  const [apiKey, setApiKey] = useState("");
  const [serverKey, setServerKey] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState("");

  const selectedCase = suite.cases.find((item) => item.id === caseId) ?? suite.cases[0];

  useEffect(() => {
    const stored = sessionStorage.getItem(KEY_STORAGE);
    if (stored) setApiKey(stored);
    fetchServerStatus().then((status) => setServerKey(status.serverKeyConfigured));
  }, []);

  useEffect(() => {
    if (compareMode !== "models") return;
    setVariantB((current) => ({
      ...current,
      systemPrompt: variantA.systemPrompt,
      userPrompt: variantA.userPrompt,
      temperature: variantA.temperature,
      maxTokens: variantA.maxTokens,
      jsonSchema: variantA.jsonSchema,
      structuredOutput: variantA.structuredOutput,
    }));
  }, [
    compareMode,
    variantA.systemPrompt,
    variantA.userPrompt,
    variantA.temperature,
    variantA.maxTokens,
    variantA.jsonSchema,
    variantA.structuredOutput,
  ]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
        event.preventDefault();
        if (view === "eval") void runEval();
        else void runPlayground();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const liveReady = mode === "demo" || Boolean(apiKey) || serverKey;

  function loadSuite(id: string) {
    const next = cloneSuite(getSuite(id));
    setSuiteId(id);
    setSuite(next);
    setCaseId(next.cases[0].id);
    setVariantA(next.variantA);
    setVariantB(next.variantB);
    setRunA(emptyRun());
    setRunB(emptyRun());
    setStreamA("");
    setStreamB("");
    setEvalSummary(null);
  }

  function applyCompareMode(next: CompareMode) {
    setCompareMode(next);
    if (next === "models") {
      setVariantB((current) => ({
        ...current,
        systemPrompt: variantA.systemPrompt,
        userPrompt: variantA.userPrompt,
        temperature: variantA.temperature,
        maxTokens: variantA.maxTokens,
        jsonSchema: variantA.jsonSchema,
        structuredOutput: variantA.structuredOutput,
        model: current.model === variantA.model ? "grok-3-mini" : current.model,
      }));
    }
  }

  async function executeVariant(
    config: VariantConfig,
    testCase: TestCase,
    side: "a" | "b",
    onChunk?: (text: string) => void,
  ): Promise<VariantRun> {
    if (mode === "demo") {
      const result = buildDemoRun(suite, testCase, config, side);
      if (onChunk) await streamText(result.text, onChunk);
      return result;
    }
    return runLiveCompletion({
      config,
      testCase,
      apiKey: apiKey || undefined,
      onChunk,
    });
  }

  async function runPlayground() {
    if (!selectedCase || busy) return;
    if (!liveReady) {
      setSettingsOpen(true);
      setNotice("Live Mode needs an xAI API key, or a server-side XAI_API_KEY.");
      return;
    }
    setBusy(true);
    setNotice("");
    setStreamA("");
    setStreamB("");
    try {
      const [a, b] = await Promise.all([
        executeVariant(variantA, selectedCase, "a", setStreamA),
        executeVariant(variantB, selectedCase, "b", setStreamB),
      ]);
      setRunA(a);
      setRunB(b);
      setStreamA(a.error ? a.error : a.text);
      setStreamB(b.error ? b.error : b.text);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Run failed");
    } finally {
      setBusy(false);
    }
  }

  async function runEval() {
    if (evalBusy) return;
    if (!liveReady) {
      setSettingsOpen(true);
      setNotice("Live Mode needs an xAI API key, or a server-side XAI_API_KEY.");
      return;
    }
    setEvalBusy(true);
    setNotice("");
    const results: CaseEvalResult[] = [];
    try {
      for (const testCase of suite.cases) {
        const [a, b] = await Promise.all([
          executeVariant(variantA, testCase, "a"),
          executeVariant(variantB, testCase, "b"),
        ]);
        results.push(scoreCase(testCase, a, b));
        setEvalSummary(
          buildEvalSummary({
            suite,
            mode,
            compareMode,
            variantA,
            variantB,
            cases: [...results],
          }),
        );
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Evaluation failed");
    } finally {
      setEvalBusy(false);
    }
  }

  function updateCase(next: TestCase) {
    setSuite((current) => ({
      ...current,
      cases: current.cases.map((item) => (item.id === next.id ? next : item)),
    }));
  }

  function addCase() {
    const next: TestCase = {
      id: createId("case"),
      name: "Custom case",
      input: "Describe the input for this case.",
      assertions: [{ id: createId("as"), type: "max_length", max: 1200 }],
    };
    setSuite((current) => ({ ...current, cases: [...current.cases, next] }));
    setCaseId(next.id);
  }

  function addAssertion() {
    if (!selectedCase) return;
    updateCase({
      ...selectedCase,
      assertions: [...selectedCase.assertions, { id: createId("as"), type: "valid_json" }],
    });
  }

  async function copyReport(kind: "markdown" | "json") {
    if (!evalSummary) return;
    const text = kind === "markdown" ? exportMarkdownReport(evalSummary) : exportJsonReport(evalSummary);
    await navigator.clipboard.writeText(text);
    setCopied(kind);
    setTimeout(() => setCopied(""), 1500);
  }

  function saveKey(value: string) {
    setApiKey(value);
    if (value) sessionStorage.setItem(KEY_STORAGE, value);
    else sessionStorage.removeItem(KEY_STORAGE);
  }

  const playgroundAssertions = useMemo(() => {
    if (!selectedCase || (!runA.text && !runB.text && !runA.error && !runB.error)) return null;
    return scoreCase(selectedCase, runA, runB);
  }, [selectedCase, runA, runB]);

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="mark">GB</div>
          <div>
            <h1>GrokBench</h1>
            <span>Prompt playground · A/B eval · JSON inspector</span>
          </div>
        </div>
        <nav className="nav">
          {(["playground", "eval", "inspector"] as View[]).map((item) => (
            <button key={item} className={view === item ? "active" : ""} onClick={() => setView(item)}>
              {item === "playground" ? "Playground" : item === "eval" ? "Eval suite" : "Inspector"}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="mode">
          <button className={mode === "demo" ? "active" : ""} onClick={() => setMode("demo")}>
            Demo
          </button>
          <button className={mode === "live" ? "active" : ""} onClick={() => setMode("live")}>
            Live
          </button>
        </div>
        <button className="ghost" onClick={() => setSettingsOpen(true)}>
          {apiKey ? "API key set" : serverKey ? "Server key" : "API key"}
        </button>
      </header>

      <div className="banner">
        {mode === "demo" ? (
          <>
            <strong>Demo Mode</strong> is on. Responses are simulated and stream locally so you can try every
            suite with no API key. Assertions, diffs, token estimates, and reports run for real.
          </>
        ) : (
          <>
            <strong>Live Mode</strong> sends requests through the GrokBench proxy to{" "}
            <code>https://api.x.ai/v1/chat/completions</code>. Your key stays in this browser session and is
            never logged.
          </>
        )}
      </div>

      <div className="shell">
        <aside className="rail">
          <h2>Suites</h2>
          {SUITES.map((item) => (
            <button
              key={item.id}
              className={`suite ${suiteId === item.id ? "active" : ""}`}
              onClick={() => loadSuite(item.id)}
            >
              {item.name}
              <small>{item.tagline}</small>
            </button>
          ))}
          <h2 style={{ marginTop: 16 }}>Test cases</h2>
          {suite.cases.map((item) => (
            <button
              key={item.id}
              className={`case ${selectedCase?.id === item.id ? "active" : ""}`}
              onClick={() => setCaseId(item.id)}
            >
              {item.name}
              <small>{item.assertions.length} assertions</small>
            </button>
          ))}
          <button className="ghost" style={{ width: "100%" }} onClick={addCase}>
            Add custom case
          </button>
        </aside>

        <section className="main">
          {notice ? <div className="error">{notice}</div> : null}

          {view === "playground" ? (
            <>
              <div className="toolbar">
                <button className={compareMode === "prompts" ? "primary" : "ghost"} onClick={() => applyCompareMode("prompts")}>
                  Compare prompts
                </button>
                <button className={compareMode === "models" ? "primary" : "ghost"} onClick={() => applyCompareMode("models")}>
                  Compare models
                </button>
                <button className="primary" onClick={() => void runPlayground()} disabled={busy}>
                  {busy ? "Running…" : "Run A/B"}
                </button>
                <span className="muted">⌘/Ctrl + Enter</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                {suite.description} Use <code>{"{{input}}"}</code> in the user prompt to inject the selected case.
              </p>
              <div className="grid-2">
                <VariantEditor title="Variant A" tone="a" value={variantA} onChange={setVariantA} lockPrompts={false} />
                <VariantEditor
                  title="Variant B"
                  tone="b"
                  value={variantB}
                  onChange={setVariantB}
                  lockPrompts={compareMode === "models"}
                />
              </div>
              {selectedCase ? (
                <CaseEditor testCase={selectedCase} onChange={updateCase} onAddAssertion={addAssertion} />
              ) : null}
              <div className="grid-2">
                <OutputCard title="Output A" tone="a" run={runA} stream={streamA} busy={busy} />
                <OutputCard title="Output B" tone="b" run={runB} stream={streamB} busy={busy} />
              </div>
              {streamA || streamB ? (
                <>
                  <div className="toolbar">
                    <button className={diffMode === "line" ? "primary" : "ghost"} onClick={() => setDiffMode("line")}>
                      Line diff
                    </button>
                    <button className={diffMode === "word" ? "primary" : "ghost"} onClick={() => setDiffMode("word")}>
                      Word diff
                    </button>
                  </div>
                  <DiffViewer left={streamA} right={streamB} mode={diffMode} />
                </>
              ) : (
                <div className="card panel empty">Run A/B to stream both variants and inspect the diff.</div>
              )}
              {playgroundAssertions ? <AssertionTable result={playgroundAssertions} /> : null}
            </>
          ) : null}

          {view === "eval" ? (
            <>
              <div className="toolbar">
                <button className="primary" onClick={() => void runEval()} disabled={evalBusy}>
                  {evalBusy ? "Evaluating…" : "Run suite"}
                </button>
                <button className="ghost" disabled={!evalSummary} onClick={() => void copyReport("markdown")}>
                  {copied === "markdown" ? "Copied markdown" : "Copy markdown"}
                </button>
                <button className="ghost" disabled={!evalSummary} onClick={() => void copyReport("json")}>
                  {copied === "json" ? "Copied JSON" : "Copy JSON"}
                </button>
                <button
                  className="ghost"
                  disabled={!evalSummary}
                  onClick={() => evalSummary && downloadText("grokbench-report.md", exportMarkdownReport(evalSummary), "text/markdown")}
                >
                  Download markdown
                </button>
                <button
                  className="ghost"
                  disabled={!evalSummary}
                  onClick={() => evalSummary && downloadText("grokbench-report.json", exportJsonReport(evalSummary), "application/json")}
                >
                  Download JSON
                </button>
              </div>
              {evalSummary ? <Scorecard summary={evalSummary} /> : <div className="card panel empty">Run the suite to score Variant A against Variant B.</div>}
            </>
          ) : null}

          {view === "inspector" ? (
            <Inspector
              runA={runA}
              runB={runB}
              schemaA={variantA.jsonSchema}
              schemaB={variantB.jsonSchema}
              streamA={streamA}
              streamB={streamB}
            />
          ) : null}
        </section>
      </div>

      {settingsOpen ? (
        <div className="drawer" onClick={() => setSettingsOpen(false)}>
          <div className="card" onClick={(event) => event.stopPropagation()}>
            <h3>Live Grok API key</h3>
            <p className="muted">
              Paste a key that starts with <code>xai-</code>. It is kept in session memory only. Leave it blank
              to use a server-side <code>XAI_API_KEY</code> when one is configured.
            </p>
            <label>
              xAI API key
              <input
                type="password"
                value={apiKey}
                onChange={(event) => saveKey(event.target.value)}
                placeholder="xai-..."
                autoComplete="off"
              />
            </label>
            <p className="muted">Server key configured: {serverKey ? "yes" : "no"}</p>
            <div className="toolbar">
              <button className="ghost" onClick={() => saveKey("")}>
                Clear key
              </button>
              <button className="primary" onClick={() => setSettingsOpen(false)}>
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function VariantEditor({
  title,
  tone,
  value,
  onChange,
  lockPrompts,
}: {
  title: string;
  tone: "a" | "b";
  value: VariantConfig;
  onChange: (value: VariantConfig) => void;
  lockPrompts: boolean;
}) {
  return (
    <div className={`panel ${tone}`}>
      <h2>{title}</h2>
      <div className="row">
        <label>
          Model
          <select value={value.model} onChange={(event) => onChange({ ...value, model: event.target.value })}>
            {MODELS.map((model) => (
              <option key={model.id} value={model.id}>
                {model.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Temperature
          <input
            type="number"
            min={0}
            max={2}
            step={0.1}
            value={value.temperature}
            onChange={(event) => onChange({ ...value, temperature: Number(event.target.value) })}
          />
        </label>
        <label>
          Max tokens
          <input
            type="number"
            min={16}
            max={2048}
            value={value.maxTokens}
            onChange={(event) => onChange({ ...value, maxTokens: Number(event.target.value) })}
          />
        </label>
      </div>
      <label>
        System prompt
        <textarea
          value={value.systemPrompt}
          disabled={lockPrompts}
          onChange={(event) => onChange({ ...value, systemPrompt: event.target.value })}
        />
      </label>
      <label>
        User prompt
        <textarea
          value={value.userPrompt}
          disabled={lockPrompts}
          onChange={(event) => onChange({ ...value, userPrompt: event.target.value })}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={value.structuredOutput}
          onChange={(event) => onChange({ ...value, structuredOutput: event.target.checked })}
        />
        Structured JSON Schema output
      </label>
      {value.structuredOutput ? (
        <label>
          JSON Schema
          <textarea
            value={value.jsonSchema}
            onChange={(event) => onChange({ ...value, jsonSchema: event.target.value })}
          />
        </label>
      ) : null}
    </div>
  );
}

function CaseEditor({
  testCase,
  onChange,
  onAddAssertion,
}: {
  testCase: TestCase;
  onChange: (testCase: TestCase) => void;
  onAddAssertion: () => void;
}) {
  return (
    <div className="card panel">
      <h2>Selected case</h2>
      <div className="row">
        <label>
          Name
          <input value={testCase.name} onChange={(event) => onChange({ ...testCase, name: event.target.value })} />
        </label>
      </div>
      <label>
        Input
        <textarea value={testCase.input} onChange={(event) => onChange({ ...testCase, input: event.target.value })} />
      </label>
      <div className="assertions">
        {testCase.assertions.map((assertion) => (
          <AssertionEditor
            key={assertion.id}
            assertion={assertion}
            onChange={(next) =>
              onChange({
                ...testCase,
                assertions: testCase.assertions.map((item) => (item.id === next.id ? next : item)),
              })
            }
            onRemove={() =>
              onChange({
                ...testCase,
                assertions: testCase.assertions.filter((item) => item.id !== assertion.id),
              })
            }
          />
        ))}
      </div>
      <button className="tiny" onClick={onAddAssertion} style={{ marginTop: 8 }}>
        Add assertion
      </button>
    </div>
  );
}

function AssertionEditor({
  assertion,
  onChange,
  onRemove,
}: {
  assertion: Assertion;
  onChange: (assertion: Assertion) => void;
  onRemove: () => void;
}) {
  function changeType(type: AssertionType) {
    if (type === "valid_json") onChange({ id: assertion.id, type });
    if (type === "contains" || type === "not_contains") onChange({ id: assertion.id, type, value: "" });
    if (type === "regex_match") onChange({ id: assertion.id, type, pattern: "", flags: "i" });
    if (type === "max_length") onChange({ id: assertion.id, type, max: 800 });
    if (type === "json_keys_present") onChange({ id: assertion.id, type, keys: [] });
  }

  return (
    <div className="assertion">
      <select value={assertion.type} onChange={(event) => changeType(event.target.value as AssertionType)}>
        <option value="valid_json">valid_json</option>
        <option value="contains">contains</option>
        <option value="not_contains">not_contains</option>
        <option value="regex_match">regex_match</option>
        <option value="max_length">max_length</option>
        <option value="json_keys_present">json_keys_present</option>
      </select>
      {assertion.type === "contains" || assertion.type === "not_contains" ? (
        <input
          value={assertion.value}
          placeholder="text"
          onChange={(event) => onChange({ ...assertion, value: event.target.value })}
        />
      ) : null}
      {assertion.type === "regex_match" ? (
        <input
          value={assertion.pattern}
          placeholder="pattern"
          onChange={(event) => onChange({ ...assertion, pattern: event.target.value })}
        />
      ) : null}
      {assertion.type === "max_length" ? (
        <input
          type="number"
          value={assertion.max}
          onChange={(event) => onChange({ ...assertion, max: Number(event.target.value) })}
        />
      ) : null}
      {assertion.type === "json_keys_present" ? (
        <input
          value={assertion.keys.join(", ")}
          placeholder="key, nested.key"
          onChange={(event) =>
            onChange({
              ...assertion,
              keys: event.target.value.split(",").map((item) => item.trim()).filter(Boolean),
            })
          }
        />
      ) : null}
      <button className="tiny" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

function OutputCard({
  title,
  tone,
  run,
  stream,
  busy,
}: {
  title: string;
  tone: "a" | "b";
  run: VariantRun;
  stream: string;
  busy: boolean;
}) {
  return (
    <div className={`panel ${tone}`}>
      <h2>{title}</h2>
      <div className="output">{stream || (busy ? "Streaming…" : "No output yet.")}</div>
      {run.error ? <div className="error">{run.error}</div> : null}
      <div className="metrics">
        <span>
          Latency <b>{run.metrics.latencyMs ? formatLatency(run.metrics.latencyMs) : "—"}</b>
        </span>
        <span>
          Tokens <b>{run.metrics.usage.inputTokens || "—"} in / {run.metrics.usage.outputTokens || "—"} out</b>
        </span>
        <span>
          Cost <b>{run.metrics.costUsd ? formatCost(run.metrics.costUsd) : "—"}</b>
        </span>
        <span>
          Model <b>{run.metrics.model || "—"}</b>
        </span>
      </div>
    </div>
  );
}

function AssertionTable({ result }: { result: CaseEvalResult }) {
  return (
    <div className="card panel">
      <h2>Assertions for this case</h2>
      <table>
        <thead>
          <tr>
            <th>Check</th>
            <th>A</th>
            <th>B</th>
          </tr>
        </thead>
        <tbody>
          {result.aAssertions.map((item, index) => (
            <tr key={item.assertionId}>
              <td>{item.type}</td>
              <td className={item.passed ? "pass" : "fail"}>{item.passed ? "PASS" : "FAIL"} · {item.message}</td>
              <td className={result.bAssertions[index]?.passed ? "pass" : "fail"}>
                {result.bAssertions[index]?.passed ? "PASS" : "FAIL"} · {result.bAssertions[index]?.message}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Scorecard({ summary }: { summary: EvalSummary }) {
  const stats = (side: "a" | "b") => {
    let passedCases = 0;
    let passed = 0;
    let total = 0;
    let latency = 0;
    for (const item of summary.cases) {
      const results = side === "a" ? item.aAssertions : item.bAssertions;
      if (allPassed(results)) passedCases += 1;
      const counts = passCount(results);
      passed += counts.passed;
      total += counts.total;
      latency += side === "a" ? item.a.metrics.latencyMs : item.b.metrics.latencyMs;
    }
    return {
      passedCases,
      rate: total ? Math.round((passed / total) * 100) : 0,
      avgLatency: summary.cases.length ? latency / summary.cases.length : 0,
    };
  };
  const a = stats("a");
  const b = stats("b");
  return (
    <>
      <div className="score">
        <div className="stat"><span>A case pass</span><strong>{a.passedCases}/{summary.cases.length}</strong></div>
        <div className="stat"><span>B case pass</span><strong>{b.passedCases}/{summary.cases.length}</strong></div>
        <div className="stat"><span>A assertion rate</span><strong>{a.rate}%</strong></div>
        <div className="stat"><span>B assertion rate</span><strong>{b.rate}%</strong></div>
      </div>
      <div className="card panel">
        <h2>
          Latency · A {formatLatency(a.avgLatency)} · B {formatLatency(b.avgLatency)}
        </h2>
        <table>
          <thead>
            <tr>
              <th>Case</th>
              <th>A</th>
              <th>B</th>
              <th>A latency</th>
              <th>B latency</th>
            </tr>
          </thead>
          <tbody>
            {summary.cases.map((item) => (
              <tr key={item.caseId}>
                <td>{item.caseName}</td>
                <td className={allPassed(item.aAssertions) ? "pass" : "fail"}>
                  {passCount(item.aAssertions).passed}/{item.aAssertions.length}
                </td>
                <td className={allPassed(item.bAssertions) ? "pass" : "fail"}>
                  {passCount(item.bAssertions).passed}/{item.bAssertions.length}
                </td>
                <td>{formatLatency(item.a.metrics.latencyMs)}</td>
                <td>{formatLatency(item.b.metrics.latencyMs)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Inspector({
  runA,
  runB,
  schemaA,
  schemaB,
  streamA,
  streamB,
}: {
  runA: VariantRun;
  runB: VariantRun;
  schemaA: string;
  schemaB: string;
  streamA: string;
  streamB: string;
}) {
  const left = inspectStructuredOutput(streamA || runA.text, schemaA);
  const right = inspectStructuredOutput(streamB || runB.text, schemaB);
  return (
    <div className="grid-2">
      <InspectCard title="Variant A" inspection={left} />
      <InspectCard title="Variant B" inspection={right} />
    </div>
  );
}

function InspectCard({
  title,
  inspection,
}: {
  title: string;
  inspection: ReturnType<typeof inspectStructuredOutput>;
}) {
  return (
    <div className="card panel">
      <h2>{title}</h2>
      {!inspection.parseOk ? (
        <div className="error">This output is not valid JSON: {inspection.parseError}</div>
      ) : (
        <>
          <p className={inspection.schemaOk ? "pass" : "fail"}>
            {inspection.schemaError
              ? `Schema error: ${inspection.schemaError}`
              : inspection.schemaOk
                ? "JSON parsed. Schema checks passed or no schema was set."
                : "JSON parsed with schema issues."}
          </p>
          {inspection.issues.map((issue) => (
            <div key={`${issue.path}-${issue.message}`} className="issue">
              {issue.path || "root"}: {issue.message}
            </div>
          ))}
          <JsonTree value={inspection.value} />
        </>
      )}
    </div>
  );
}

