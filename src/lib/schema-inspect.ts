import { readPath, tryParseJson } from "./json";

export type SchemaIssue = {
  path: string;
  message: string;
};

export type SchemaInspection = {
  parseOk: boolean;
  parseError?: string;
  value?: unknown;
  schemaOk: boolean;
  schemaError?: string;
  issues: SchemaIssue[];
};

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  enum?: unknown[];
  additionalProperties?: boolean | JsonSchema;
};

function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function matchesType(value: unknown, expected: string): boolean {
  if (expected === "integer") return typeof value === "number" && Number.isInteger(value);
  if (expected === "number") return typeof value === "number";
  return typeOf(value) === expected;
}

function walk(value: unknown, schema: JsonSchema, path: string, issues: SchemaIssue[]): void {
  if (schema.enum && !schema.enum.some((entry) => Object.is(entry, value))) {
    issues.push({ path, message: `Expected one of ${schema.enum.map((entry) => JSON.stringify(entry)).join(", ")}` });
  }

  if (schema.type) {
    const expected = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!expected.some((entry) => matchesType(value, entry))) {
      issues.push({
        path,
        message: `Expected ${expected.join(" | ")}, got ${typeOf(value)}`,
      });
      return;
    }
  }

  if (schema.required && value && typeof value === "object" && !Array.isArray(value)) {
    for (const key of schema.required) {
      if (!readPath(value, key).found) {
        issues.push({ path: path ? `${path}.${key}` : key, message: "Required key is missing" });
      }
    }
  }

  if (schema.properties && value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const [key, child] of Object.entries(schema.properties)) {
      if (key in record) {
        walk(record[key], child, path ? `${path}.${key}` : key, issues);
      }
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(record)) {
        if (!(key in schema.properties)) {
          issues.push({ path: path ? `${path}.${key}` : key, message: "Additional property is not allowed" });
        }
      }
    }
  }

  if (schema.items && Array.isArray(value)) {
    value.forEach((entry, index) => {
      walk(entry, schema.items as JsonSchema, `${path}[${index}]`, issues);
    });
  }
}

export function inspectStructuredOutput(output: string, schemaText: string): SchemaInspection {
  const parsed = tryParseJson(output);
  if (!parsed.ok) {
    return {
      parseOk: false,
      parseError: parsed.error,
      schemaOk: false,
      issues: [],
    };
  }

  if (!schemaText.trim()) {
    return {
      parseOk: true,
      value: parsed.value,
      schemaOk: true,
      issues: [],
    };
  }

  let schema: JsonSchema;
  try {
    schema = JSON.parse(schemaText) as JsonSchema;
  } catch (error) {
    return {
      parseOk: true,
      value: parsed.value,
      schemaOk: false,
      schemaError: error instanceof Error ? error.message : "Invalid schema JSON",
      issues: [],
    };
  }

  const issues: SchemaIssue[] = [];
  walk(parsed.value, schema, "", issues);
  return {
    parseOk: true,
    value: parsed.value,
    schemaOk: issues.length === 0,
    issues,
  };
}

export type JsonTreeNode = {
  key: string;
  path: string;
  type: string;
  preview: string;
  children: JsonTreeNode[];
};

export function buildJsonTree(value: unknown, key = "root", path = ""): JsonTreeNode {
  const type = typeOf(value);
  if (value === null || typeof value !== "object") {
    return {
      key,
      path,
      type,
      preview: JSON.stringify(value),
      children: [],
    };
  }
  if (Array.isArray(value)) {
    return {
      key,
      path,
      type,
      preview: `Array(${value.length})`,
      children: value.map((entry, index) => buildJsonTree(entry, String(index), `${path}[${index}]`)),
    };
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  return {
    key,
    path,
    type,
    preview: `Object(${keys.length})`,
    children: keys.map((childKey) =>
      buildJsonTree(record[childKey], childKey, path ? `${path}.${childKey}` : childKey),
    ),
  };
}
