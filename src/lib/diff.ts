import type { DiffOp } from "./types";

function lcsTable(a: string[], b: string[]): number[][] {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table = Array.from({ length: rows }, () => Array<number>(cols).fill(0));
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      table[i][j] =
        a[i - 1] === b[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1]);
    }
  }
  return table;
}

function coalesce(ops: DiffOp[]): DiffOp[] {
  const merged: DiffOp[] = [];
  for (const op of ops) {
    const last = merged[merged.length - 1];
    if (last && last.type === op.type) {
      last.value += op.value;
    } else if (op.value.length > 0) {
      merged.push({ ...op });
    }
  }
  return merged;
}

export function diffTokens(a: string[], b: string[]): DiffOp[] {
  const table = lcsTable(a, b);
  const ops: DiffOp[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      ops.push({ type: "equal", value: a[i - 1] });
      i -= 1;
      j -= 1;
    } else if (table[i - 1][j] >= table[i][j - 1]) {
      ops.push({ type: "delete", value: a[i - 1] });
      i -= 1;
    } else {
      ops.push({ type: "insert", value: b[j - 1] });
      j -= 1;
    }
  }
  while (i > 0) {
    ops.push({ type: "delete", value: a[i - 1] });
    i -= 1;
  }
  while (j > 0) {
    ops.push({ type: "insert", value: b[j - 1] });
    j -= 1;
  }
  return coalesce(ops.reverse());
}

export function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return text.split("\n");
}

export function splitWords(text: string): string[] {
  if (text.length === 0) return [];
  return text.split(/(\s+)/).filter((token) => token.length > 0);
}

export function diffLines(a: string, b: string): DiffOp[] {
  const left = splitLines(a).map((line) => `${line}\n`);
  const right = splitLines(b).map((line) => `${line}\n`);
  return diffTokens(left, right);
}

export function diffWords(a: string, b: string): DiffOp[] {
  return diffTokens(splitWords(a), splitWords(b));
}

export function diffStats(ops: DiffOp[]): { equal: number; inserted: number; deleted: number } {
  return ops.reduce(
    (stats, op) => {
      if (op.type === "equal") stats.equal += op.value.length;
      if (op.type === "insert") stats.inserted += op.value.length;
      if (op.type === "delete") stats.deleted += op.value.length;
      return stats;
    },
    { equal: 0, inserted: 0, deleted: 0 },
  );
}
