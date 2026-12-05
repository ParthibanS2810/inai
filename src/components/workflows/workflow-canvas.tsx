"use client";

import {
  Background,
  Controls,
  ReactFlow,
  addEdge,
  type Connection,
  type Edge,
  type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { WorkflowEdgeDef, WorkflowNodeDef } from "@/db/schema";

interface WorkflowCanvasProps {
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  onChange: (nodes: WorkflowNodeDef[], edges: WorkflowEdgeDef[]) => void;
}

export default function WorkflowCanvas({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  onChange,
}: WorkflowCanvasProps) {
  const rfNodes: Node[] = nodes.map((n) => ({
    id: n.id,
    position: n.position,
    selected: n.id === selectedNodeId,
    data: { label: `${n.label} (${n.type})` },
  }));

  const rfEdges: Edge[] = edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    animated: true,
  }));

  function handleNodeDragStop(_event: unknown, dragged: Node) {
    const updated = nodes.map((n) =>
      n.id === dragged.id ? { ...n, position: dragged.position } : n,
    );
    onChange(updated, edges);
  }

  function handleConnect(connection: Connection) {
    if (!connection.source || !connection.target) return;
    const nextRf = addEdge({ ...connection, animated: true }, rfEdges);
    const updated: WorkflowEdgeDef[] = nextRf.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
    }));
    onChange(nodes, updated);
  }

  return (
    <div className="h-96 w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onNodeClick={(_e, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
        fitView
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
