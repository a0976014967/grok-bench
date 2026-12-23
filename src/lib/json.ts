const FENCE = /^```(?:json)?\s*([\s\S]*?)\s*```$/i;

export function stripJsonFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(FENCE);
  return match ? match[1].trim() : trimmed;
}

export function extractJsonValue(text: string): unknown {
  const candidate = stripJsonFence(text);
  try {
    return JSON.parse(candidate);
  } catch {
    const startObj = candidate.indexOf("{");
    const startArr = candidate.indexOf("[");
    const start =
      startObj === -1
        ? startArr
        : startArr === -1
          ? startObj
          : Math.min(startObj, startArr);
    if (start === -1) {
      throw new Error("No JSON value found");
    }
    const slice = candidate.slice(start);
    const endObj = slice.lastIndexOf("}");
    const endArr = slice.lastIndexOf("]");
    const end = Math.max(endObj, endArr);
    if (end === -1) {
      throw new Error("No JSON value found");
    }
    return JSON.parse(slice.slice(0, end + 1));
  }
}

export function tryParseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: extractJsonValue(text) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON" };
  }
}

export function readPath(value: unknown, path: string): { found: boolean; value: unknown } {
  if (!path) return { found: true, value };
  const parts = path.split(".").filter(Boolean);
  let current: unknown = value;
  for (const part of parts) {
    if (current === null || typeof current !== "object") {
      return { found: false, value: undefined };
    }
    if (Array.isArray(current)) {
      const index = Number(part);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return { found: false, value: undefined };
      }
      current = current[index];
      continue;
    }
    if (!(part in (current as Record<string, unknown>))) {
      return { found: false, value: undefined };
    }
    current = (current as Record<string, unknown>)[part];
  }
  return { found: true, value: current };
}

export function formatJson(value: unknown): string {
  return JSON.stringify(value, null, 2);
}
