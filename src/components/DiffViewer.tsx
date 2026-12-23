"use client";

import { diffLines, diffStats, diffWords } from "@/lib/diff";

type Props = {
  left: string;
  right: string;
  mode: "line" | "word";
};

export function DiffViewer({ left, right, mode }: Props) {
  const ops = mode === "line" ? diffLines(left, right) : diffWords(left, right);
  const stats = diffStats(ops);
  return (
    <div className="card panel">
      <div className="diff-head">
        <h2>Output diff</h2>
        <span className="muted">
          +{stats.inserted} / −{stats.deleted} chars · {mode} diff
        </span>
      </div>
      <div className="diff output">
        {ops.map((op, index) => (
          <span key={`${op.type}-${index}`} className={op.type === "insert" ? "ins" : op.type === "delete" ? "del" : undefined}>
            {op.value}
          </span>
        ))}
      </div>
    </div>
  );
}
