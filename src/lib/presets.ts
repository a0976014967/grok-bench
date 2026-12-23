import type { Suite, VariantConfig } from "./types";

const invoiceSchema = `{
  "type": "object",
  "required": ["invoice_id", "vendor", "currency", "total", "line_items"],
  "additionalProperties": false,
  "properties": {
    "invoice_id": { "type": "string" },
    "vendor": { "type": "string" },
    "currency": { "type": "string" },
    "total": { "type": "number" },
    "line_items": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["sku", "qty", "unit_price"],
        "properties": {
          "sku": { "type": "string" },
          "qty": { "type": "integer" },
          "unit_price": { "type": "number" }
        }
      }
    }
  }
}`;

const triageSchema = `{
  "type": "object",
  "required": ["severity", "status_code", "likely_cause", "next_action"],
  "properties": {
    "severity": { "type": "string" },
    "status_code": { "type": "integer" },
    "likely_cause": { "type": "string" },
    "next_action": { "type": "string" }
  }
}`;

function variant(partial: VariantConfig): VariantConfig {
  return partial;
}

export const SUITES: Suite[] = [
  {
    id: "code-refactor",
    name: "Code Refactoring & Bug Fix",
    tagline: "Patch correctness vs. vague rewrite requests",
    description:
      "Compare a terse “fix this” prompt with a constrained repair prompt that asks for the bug, the patch, and a regression check.",
    variantA: variant({
      label: "Variant A",
      model: "grok-4.7",
      systemPrompt: "You are a helpful coding assistant.",
      userPrompt: "Fix this code:\n\n{{input}}",
      temperature: 0.8,
      maxTokens: 700,
      jsonSchema: "",
      structuredOutput: false,
    }),
    variantB: variant({
      label: "Variant B",
      model: "grok-4.7",
      systemPrompt:
        "You are a senior TypeScript reviewer. Identify the bug, return a corrected function only, keep the original signature, and add a one-line regression note. Do not invent new APIs.",
      userPrompt:
        "Repair the snippet below. Output the fixed code first, then a single line starting with NOTE:.\n\n{{input}}",
      temperature: 0.2,
      maxTokens: 700,
      jsonSchema: "",
      structuredOutput: false,
    }),
    cases: [
      {
        id: "off-by-one",
        name: "Off-by-one window",
        input: `function lastN(items, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    out.push(items[items.length - n + i]);
  }
  return out;
}`,
        assertions: [
          { id: "c1", type: "contains", value: "i < n" },
          { id: "c2", type: "not_contains", value: "i <= n" },
          { id: "c3", type: "contains", value: "lastN" },
          { id: "c4", type: "max_length", max: 900 },
        ],
      },
      {
        id: "missing-await",
        name: "Missing await",
        input: `async function loadUser(id) {
  const res = fetch("/api/users/" + id);
  const body = res.json();
  return body.user;
}`,
        assertions: [
          { id: "c1", type: "contains", value: "await fetch" },
          { id: "c2", type: "contains", value: "await res.json" },
          { id: "c3", type: "regex_match", pattern: "if\\s*\\(!res\\.ok\\)" },
          { id: "c4", type: "max_length", max: 900 },
        ],
      },
      {
        id: "mutable-default",
        name: "Mutable default argument",
        input: `function addTag(tag, tags = []) {
  tags.push(tag);
  return tags;
}`,
        assertions: [
          { id: "c1", type: "contains", value: "tags = []" },
          { id: "c2", type: "not_contains", value: "tags.push(tag);\n  return tags;" },
          { id: "c3", type: "regex_match", pattern: "\\[\\.\\.\\.tags,\\s*tag\\]|tags\\.concat\\(tag\\)" },
          { id: "c4", type: "max_length", max: 700 },
        ],
      },
      {
        id: "sql-concat",
        name: "SQL string concat",
        input: `async function findUser(db, email) {
  return db.query("SELECT * FROM users WHERE email = '" + email + "'");
}`,
        assertions: [
          { id: "c1", type: "contains", value: "$1" },
          { id: "c2", type: "not_contains", value: '" + email + "' },
          { id: "c3", type: "contains", value: "findUser" },
          { id: "c4", type: "max_length", max: 800 },
        ],
      },
    ],
  },
  {
    id: "json-extract",
    name: "Structured JSON Extraction",
    tagline: "Free-form answers vs. schema-constrained extraction",
    description:
      "Extract invoice fields from messy vendor text. Variant B turns on JSON Schema structured output so the inspector can validate keys and types.",
    schemaHint: invoiceSchema,
    variantA: variant({
      label: "Variant A",
      model: "grok-4.7",
      systemPrompt: "Extract the important invoice details.",
      userPrompt: "Read this invoice and tell me the details:\n\n{{input}}",
      temperature: 0.7,
      maxTokens: 600,
      jsonSchema: "",
      structuredOutput: false,
    }),
    variantB: variant({
      label: "Variant B",
      model: "grok-4.7",
      systemPrompt:
        "Extract invoice data as JSON only. Use the provided schema. Do not wrap the object in markdown. Currency must be an ISO code.",
      userPrompt: "Invoice text:\n\n{{input}}",
      temperature: 0,
      maxTokens: 600,
      jsonSchema: invoiceSchema,
      structuredOutput: true,
    }),
    cases: [
      {
        id: "northwind",
        name: "Northwind paper invoice",
        input:
          "INVOICE #NW-20418 from Northwind Traders. Charge USD. 2 × CHAI @ 18.00, 1 × CHANG @ 19.00. Please remit 55.00. Thanks!",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["invoice_id", "vendor", "currency", "total", "line_items"] },
          { id: "c3", type: "contains", value: "NW-20418" },
          { id: "c4", type: "contains", value: "Northwind" },
        ],
      },
      {
        id: "acme-eu",
        name: "ACME EU receipt",
        input:
          "Acme GmbH — Beleg RG-8831. Betrag 129,50 EUR. Positionen: 5x BOLT-9 zu 12,50; 2x NUT-4 zu 33,50. Zahlbar sofort.",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["invoice_id", "vendor", "currency", "total", "line_items"] },
          { id: "c3", type: "contains", value: "RG-8831" },
          { id: "c4", type: "regex_match", pattern: "\"currency\"\\s*:\\s*\"EUR\"" },
        ],
      },
      {
        id: "partial-scan",
        name: "Partial OCR scan",
        input:
          "…oice 77-19A  vendor: Helio Labs  curr: usd  total: 42.10  items: HL-CELL x3 @ 9.00 ; HL-FUSE x1 @ 15.10  [scan cut off]",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["invoice_id", "vendor", "total", "line_items"] },
          { id: "c3", type: "contains", value: "77-19A" },
          { id: "c4", type: "contains", value: "Helio" },
        ],
      },
      {
        id: "credit-note",
        name: "Credit note with negatives",
        input:
          "CREDIT NOTE CN-552 for Pioneer Ltd. Currency GBP. Return 1x DESK-1 at 80.00 and 2x LAMP-2 at 15.00. Credit total 110.00.",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["invoice_id", "vendor", "currency", "total"] },
          { id: "c3", type: "contains", value: "CN-552" },
          { id: "c4", type: "contains", value: "GBP" },
        ],
      },
    ],
  },
  {
    id: "sql-gen",
    name: "SQL Query Generation",
    tagline: "Loose natural language vs. schema-aware SQL",
    description:
      "Generate Postgres queries against a fixed analytics schema. The stronger prompt forbids SELECT * and requires explicit joins and filters.",
    variantA: variant({
      label: "Variant A",
      model: "grok-3",
      systemPrompt: "Write SQL for the request.",
      userPrompt: "{{input}}",
      temperature: 0.9,
      maxTokens: 500,
      jsonSchema: "",
      structuredOutput: false,
    }),
    variantB: variant({
      label: "Variant B",
      model: "grok-4.7",
      systemPrompt:
        "You write Postgres SQL only. Schema: customers(id, name, country), orders(id, customer_id, status, total_cents, created_at), order_items(order_id, sku, qty). Never use SELECT *. Qualify columns, filter status explicitly, and end with a semicolon.",
      userPrompt: "Write one query for this request:\n{{input}}",
      temperature: 0.1,
      maxTokens: 500,
      jsonSchema: "",
      structuredOutput: false,
    }),
    cases: [
      {
        id: "paid-revenue",
        name: "Paid revenue by country",
        input: "Show paid order revenue by customer country for 2025.",
        assertions: [
          { id: "c1", type: "regex_match", pattern: "select", flags: "i" },
          { id: "c2", type: "not_contains", value: "SELECT *", caseSensitive: false },
          { id: "c3", type: "contains", value: "JOIN", caseSensitive: false },
          { id: "c4", type: "contains", value: "paid", caseSensitive: false },
          { id: "c5", type: "max_length", max: 700 },
        ],
      },
      {
        id: "top-skus",
        name: "Top SKUs by quantity",
        input: "List the 10 SKUs with the highest quantity sold on paid orders.",
        assertions: [
          { id: "c1", type: "contains", value: "sku", caseSensitive: false },
          { id: "c2", type: "regex_match", pattern: "limit\\s+10", flags: "i" },
          { id: "c3", type: "not_contains", value: "SELECT *", caseSensitive: false },
          { id: "c4", type: "contains", value: "order_items", caseSensitive: false },
        ],
      },
      {
        id: "inactive-customers",
        name: "Customers with no paid orders",
        input: "Find customers who have never placed a paid order.",
        assertions: [
          { id: "c1", type: "contains", value: "customers", caseSensitive: false },
          { id: "c2", type: "regex_match", pattern: "not exists|left join", flags: "i" },
          { id: "c3", type: "contains", value: "paid", caseSensitive: false },
          { id: "c4", type: "not_contains", value: "SELECT *", caseSensitive: false },
        ],
      },
      {
        id: "avg-basket",
        name: "Average basket for US",
        input: "What is the average paid order total in dollars for customers in the US?",
        assertions: [
          { id: "c1", type: "regex_match", pattern: "avg\\s*\\(", flags: "i" },
          { id: "c2", type: "contains", value: "US" },
          { id: "c3", type: "contains", value: "100", caseSensitive: false },
          { id: "c4", type: "not_contains", value: "SELECT *", caseSensitive: false },
        ],
      },
    ],
  },
  {
    id: "api-triage",
    name: "API Error Triage",
    tagline: "Generic advice vs. structured incident triage",
    description:
      "Turn raw API failures into severity, status, cause, and next action. Variant B asks for JSON so the inspector and assertions can score the triage.",
    schemaHint: triageSchema,
    variantA: variant({
      label: "Variant A",
      model: "grok-3-mini",
      systemPrompt: "Help debug API errors.",
      userPrompt: "What went wrong?\n\n{{input}}",
      temperature: 0.8,
      maxTokens: 500,
      jsonSchema: "",
      structuredOutput: false,
    }),
    variantB: variant({
      label: "Variant B",
      model: "grok-4.7",
      systemPrompt:
        "You triage production API failures. Return JSON only with severity, status_code, likely_cause, and next_action. severity must be one of low, medium, high, critical.",
      userPrompt: "Triage this failure:\n\n{{input}}",
      temperature: 0.1,
      maxTokens: 500,
      jsonSchema: triageSchema,
      structuredOutput: true,
    }),
    cases: [
      {
        id: "timeout-504",
        name: "Upstream 504",
        input:
          "POST /v1/checkout 504 after 30s. upstream=payments.internal trace=9f2a. retries=2. body={\"order_id\":\"ord_188\"}",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["severity", "status_code", "likely_cause", "next_action"] },
          { id: "c3", type: "contains", value: "504" },
          { id: "c4", type: "regex_match", pattern: "timeout|upstream", flags: "i" },
        ],
      },
      {
        id: "auth-401",
        name: "Expired API key",
        input:
          "GET /v1/models 401 {\"error\":\"invalid_api_key\"} www-authenticate=Bearer. key prefix xai-…9k2 last rotated 190 days ago.",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["severity", "status_code", "likely_cause", "next_action"] },
          { id: "c3", type: "contains", value: "401" },
          { id: "c4", type: "regex_match", pattern: "key|auth", flags: "i" },
        ],
      },
      {
        id: "rate-429",
        name: "Rate limit burst",
        input:
          "POST /v1/chat/completions 429 retry-after=12 x-ratelimit-remaining=0. client=batch-eval concurrency=40.",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["severity", "status_code", "next_action"] },
          { id: "c3", type: "contains", value: "429" },
          { id: "c4", type: "regex_match", pattern: "retry|backoff|concurren", flags: "i" },
        ],
      },
      {
        id: "schema-400",
        name: "Structured output 400",
        input:
          "POST /v1/chat/completions 400 {\"error\":\"invalid_schema\",\"detail\":\"additionalProperties must be false\"} model=grok-4.7 response_format=json_schema.",
        assertions: [
          { id: "c1", type: "valid_json" },
          { id: "c2", type: "json_keys_present", keys: ["severity", "status_code", "likely_cause", "next_action"] },
          { id: "c3", type: "contains", value: "400" },
          { id: "c4", type: "contains", value: "additionalProperties" },
        ],
      },
    ],
  },
];

export function getSuite(id: string): Suite {
  return SUITES.find((suite) => suite.id === id) ?? SUITES[0];
}

type Quality = "weak" | "strong";

const RESPONSES: Record<string, Record<string, Record<Quality, string>>> = {
  "code-refactor": {
    "off-by-one": {
      weak: `The loop looks a bit off. You probably want to iterate over the last n items. Try changing the bounds and make sure you don't read past the array.

function lastN(items, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    out.push(items[items.length - n + i]);
  }
  return out.filter(Boolean);
}`,
      strong: `function lastN(items, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(items[items.length - n + i]);
  }
  return out;
}
NOTE: The original loop ran one extra time and could read past the window.`,
    },
    "missing-await": {
      weak: `fetch is async so you should wait for it. Also parse the JSON. Something like:

async function loadUser(id) {
  const res = fetch("/api/users/" + id);
  const body = res.json();
  return body.user;
}`,
      strong: `async function loadUser(id) {
  const res = await fetch("/api/users/" + id);
  if (!res.ok) {
    throw new Error("Failed to load user " + id);
  }
  const body = await res.json();
  return body.user;
}
NOTE: The original code treated Promises as values and never checked res.ok.`,
    },
    "mutable-default": {
      weak: `Default arrays can be shared across calls. You could clone the array before pushing.

function addTag(tag, tags = []) {
  tags.push(tag);
  return tags;
}`,
      strong: `function addTag(tag, tags = []) {
  return [...tags, tag];
}
NOTE: Returning a new array avoids mutating a caller-supplied list or a reused default.`,
    },
    "sql-concat": {
      weak: `Concatenating email into SQL is unsafe. You should sanitize the input before running the query.

async function findUser(db, email) {
  return db.query("SELECT * FROM users WHERE email = '" + email + "'");
}`,
      strong: `async function findUser(db, email) {
  return db.query("SELECT id, email FROM users WHERE email = $1", [email]);
}
NOTE: Bound parameters keep the email out of the SQL string and close the injection path.`,
    },
  },
  "json-extract": {
    northwind: {
      weak: `Here are the invoice details I found:

Invoice number: NW-20418
Vendor: Northwind Traders
Total: 55.00 USD

Items include chai and chang. Let me know if you want this as JSON.`,
      strong: `{
  "invoice_id": "NW-20418",
  "vendor": "Northwind Traders",
  "currency": "USD",
  "total": 55,
  "line_items": [
    { "sku": "CHAI", "qty": 2, "unit_price": 18 },
    { "sku": "CHANG", "qty": 1, "unit_price": 19 }
  ]
}`,
    },
    "acme-eu": {
      weak: `This looks like a German receipt from Acme GmbH, document RG-8831, total 129,50 EUR. There are bolts and nuts on the receipt.`,
      strong: `{
  "invoice_id": "RG-8831",
  "vendor": "Acme GmbH",
  "currency": "EUR",
  "total": 129.5,
  "line_items": [
    { "sku": "BOLT-9", "qty": 5, "unit_price": 12.5 },
    { "sku": "NUT-4", "qty": 2, "unit_price": 33.5 }
  ]
}`,
    },
    "partial-scan": {
      weak: `The scan is incomplete, but it seems to be invoice 77-19A from Helio Labs for about 42.10. I can see HL-CELL and HL-FUSE.`,
      strong: `{
  "invoice_id": "77-19A",
  "vendor": "Helio Labs",
  "currency": "USD",
  "total": 42.1,
  "line_items": [
    { "sku": "HL-CELL", "qty": 3, "unit_price": 9 },
    { "sku": "HL-FUSE", "qty": 1, "unit_price": 15.1 }
  ]
}`,
    },
    "credit-note": {
      weak: `Credit note CN-552 from Pioneer Ltd for 110 GBP covering a desk and two lamps.`,
      strong: `{
  "invoice_id": "CN-552",
  "vendor": "Pioneer Ltd",
  "currency": "GBP",
  "total": 110,
  "line_items": [
    { "sku": "DESK-1", "qty": 1, "unit_price": 80 },
    { "sku": "LAMP-2", "qty": 2, "unit_price": 15 }
  ]
}`,
    },
  },
  "sql-gen": {
    "paid-revenue": {
      weak: `SELECT * FROM orders WHERE created_at >= '2025-01-01';`,
      strong: `SELECT c.country, SUM(o.total_cents) AS revenue_cents
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid'
  AND o.created_at >= DATE '2025-01-01'
  AND o.created_at < DATE '2026-01-01'
GROUP BY c.country
ORDER BY revenue_cents DESC;`,
    },
    "top-skus": {
      weak: `SELECT * FROM order_items ORDER BY qty DESC;`,
      strong: `SELECT oi.sku, SUM(oi.qty) AS qty_sold
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status = 'paid'
GROUP BY oi.sku
ORDER BY qty_sold DESC
LIMIT 10;`,
    },
    "inactive-customers": {
      weak: `SELECT * FROM customers;`,
      strong: `SELECT c.id, c.name, c.country
FROM customers c
WHERE NOT EXISTS (
  SELECT 1
  FROM orders o
  WHERE o.customer_id = c.id
    AND o.status = 'paid'
);`,
    },
    "avg-basket": {
      weak: `SELECT AVG(total) FROM orders;`,
      strong: `SELECT AVG(o.total_cents) / 100.0 AS avg_order_usd
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'paid'
  AND c.country = 'US';`,
    },
  },
  "api-triage": {
    "timeout-504": {
      weak: `A 504 usually means something timed out. Check the payments service logs and try the checkout request again.`,
      strong: `{
  "severity": "high",
  "status_code": 504,
  "likely_cause": "payments.internal exceeded the 30s checkout timeout after 2 retries",
  "next_action": "Inspect payments latency for trace 9f2a and retry ord_188 with a bounded backoff"
}`,
    },
    "auth-401": {
      weak: `The request was unauthorized. Make sure the API key is correct and try again.`,
      strong: `{
  "severity": "medium",
  "status_code": 401,
  "likely_cause": "The xAI API key is invalid or expired; it was last rotated 190 days ago",
  "next_action": "Rotate the key, update the secret store, and confirm Authorization: Bearer is sent"
}`,
    },
    "rate-429": {
      weak: `You hit a rate limit. Slow down the batch job and retry later.`,
      strong: `{
  "severity": "medium",
  "status_code": 429,
  "likely_cause": "batch-eval ran at concurrency 40 and exhausted the chat completions quota",
  "next_action": "Honor retry-after 12s, cut concurrency, and add jittered backoff"
}`,
    },
    "schema-400": {
      weak: `The schema was rejected. Double-check the JSON schema and send the request again.`,
      strong: `{
  "severity": "low",
  "status_code": 400,
  "likely_cause": "The json_schema response_format omitted additionalProperties: false",
  "next_action": "Set additionalProperties to false on object schemas and resubmit the grok-4.7 request"
}`,
    },
  },
};

export function lookupDemoResponse(suiteId: string, caseId: string, quality: Quality): string | undefined {
  return RESPONSES[suiteId]?.[caseId]?.[quality];
}

export { invoiceSchema, triageSchema };
