"use client";

import { buildJsonTree, type JsonTreeNode } from "@/lib/schema-inspect";

function Node({ node }: { node: JsonTreeNode }) {
  if (node.children.length === 0) {
    return (
      <div>
        <span className="muted">{node.key}: </span>
        {node.preview}
      </div>
    );
  }
  return (
    <details open>
      <summary>
        <span className="muted">{node.key}</span> {node.preview}
      </summary>
      {node.children.map((child) => (
        <Node key={child.path || child.key} node={child} />
      ))}
    </details>
  );
}

export function JsonTree({ value }: { value: unknown }) {
  return (
    <div className="tree output">
      <Node node={buildJsonTree(value)} />
    </div>
  );
}
