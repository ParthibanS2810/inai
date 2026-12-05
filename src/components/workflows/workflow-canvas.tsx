"use client";

import {
  Background,
  Controls,
  ReactFlow,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { WorkflowEdgeDef, WorkflowNodeDef } from "@/db/schema";

export default function WorkflowCanvas({
  nodes,
  edges,
}: {
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
}) {
  const rfNodes: Node[] = nodes.map((n) => ({
    id: n.id,
    position: n.position,
    data: { label: `${n.label} (${n.type})` },
  }));

  const rfEdges: Edge[] = edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    animated: true,
  }));

  return (
    <div className="h-80 w-full overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
      <ReactFlow nodes={rfNodes} edges={rfEdges} fitView>
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
