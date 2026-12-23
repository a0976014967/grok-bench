# GrokBench

GrokBench is an open-source developer tool for people building with Grok. It combines a side-by-side prompt playground, an A/B assertion suite, and a structured-output inspector in one dark-mode workspace.

The public demo runs in **Demo Mode** with no API key. Live requests are optional.

## Features

- **A/B playground.** Compare two prompt variants or two Grok models on the same test input. Configure system prompt, user prompt, temperature, max tokens, and optional JSON Schema structured output.
- **Diff and metrics.** Inspect line or word diffs, latency, estimated input/output tokens, and estimated cost.
- **Eval suite.** Score `valid_json`, `contains`, `not_contains`, `regex_match`, `max_length`, and `json_keys_present` across every case. Export a Markdown or JSON report.
- **Structured output inspector.** Parse model JSON, walk the tree, and check required keys and types against a schema.
- **Demo Mode.** Four preset suites ship with simulated streaming responses: Code Refactoring & Bug Fix, Structured JSON Extraction, SQL Query Generation, and API Error Triage. You can edit assertions and add custom cases immediately.
- **Live BYOK Mode.** Paste an `xai-...` key for the current browser session, or set `XAI_API_KEY` on the server. Requests go through a backend proxy to `https://api.x.ai/v1/chat/completions`.

## Architecture

```
Browser UI (Next.js + React)
  ├─ Demo engine: canned streaming responses, real assertions/diffs
  └─ Live client: POST /api/chat
        └─ Server proxy → https://api.x.ai/v1/chat/completions
```

Shared TypeScript libraries live in `src/lib`:

| Module | Role |
| --- | --- |
| `assertions.ts` | Assertion engine |
| `diff.ts` | Line and word diffs |
| `tokens.ts` | Token and cost estimates |
| `report.ts` | Markdown and JSON exporters |
| `demo-engine.ts` | Demo response selection and streaming |
| `schema-inspect.ts` | JSON parse + schema walk |
| `proxy-guard.ts` | Live request validation and rate limits |

The proxy never logs API keys. Visitor keys are sent in the `x-xai-key` header and kept in `sessionStorage` only.

## Local setup

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Demo Mode is the default.

```bash
npm run build
npm start
```

## Grok API usage

1. Create a key at [console.x.ai](https://console.x.ai).
2. In GrokBench, switch to **Live**, open **API key**, and paste the key.
3. Or copy `.env.example` to `.env.local` and set `XAI_API_KEY` for local server-side use.

Live Mode supports current chat models including `grok-4.7`, `grok-4`, `grok-3`, and `grok-3-mini`. Structured output uses Chat Completions `response_format.json_schema`.

Cost figures are estimates from published per-million token prices and are labeled as estimates when the API does not return usage.

Do not commit API keys. The public demo does not require `XAI_API_KEY`.

## Tests

```bash
npm test
```

The suite covers the assertion engine, diff utility, token/cost estimator, Markdown/JSON report exporter, and default demo scorecards.

## License

MIT
