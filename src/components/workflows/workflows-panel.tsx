"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { WorkflowEdgeDef, WorkflowNodeDef } from "@/db/schema";

const WorkflowCanvas = dynamic(() => import("./workflow-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-96 items-center justify-center rounded-2xl border border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
      Loading visual workflow canvas...
    </div>
  ),
});

interface WorkflowItem {
  id: string;
  name: string;
  triggerType: string;
  isActive: boolean;
  executionCount: number;
  nodes: WorkflowNodeDef[];
  edges: WorkflowEdgeDef[];
}

export function WorkflowsPanel({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [draftGraphs, setDraftGraphs] = useState<
    Record<string, { nodes: WorkflowNodeDef[]; edges: WorkflowEdgeDef[] }>
  >({});

  const { data, isLoading } = useQuery<{ workflows: WorkflowItem[] }>({
    queryKey: ["workflows"],
    queryFn: async () => {
      const res = await fetch("/api/internal/workflows");
      if (!res.ok) throw new Error("Failed to load workflows");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, triggerType: "inbound_message" }),
      });
      if (!res.ok) throw new Error("Failed to create workflow");
      return res.json();
    },
    onSuccess: (json) => {
      setName("");
      setSelectedId(json.workflow.id);
      void queryClient.invalidateQueries({ queryKey: ["workflows"] });
      toast.success("Workflow created");
    },
  });

  const saveGraphMutation = useMutation({
    mutationFn: async ({
      id,
      nodes,
      edges,
    }: {
      id: string;
      nodes: WorkflowNodeDef[];
      edges: WorkflowEdgeDef[];
    }) => {
      const res = await fetch(`/api/internal/workflows/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodes, edges }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save workflow");
      return json;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workflows"] });
      toast.success("Workflow graph saved");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not save workflow");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const res = await fetch(`/api/internal/workflows/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      });
      if (!res.ok) throw new Error("Failed to update workflow");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workflows"] });
    },
  });

  const workflows = data?.workflows ?? [];
  const activeWorkflow = workflows.find((w) => w.id === selectedId) ?? workflows[0] ?? null;

  const currentGraph = activeWorkflow
    ? (draftGraphs[activeWorkflow.id] ?? {
        nodes: activeWorkflow.nodes,
        edges: activeWorkflow.edges,
      })
    : null;

  const selectedNode =
    currentGraph?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  function updateActiveGraph(nodes: WorkflowNodeDef[], edges: WorkflowEdgeDef[]) {
    if (!activeWorkflow) return;
    setDraftGraphs((prev) => ({ ...prev, [activeWorkflow.id]: { nodes, edges } }));
  }

  function addNode(type: WorkflowNodeDef["type"]) {
    if (!currentGraph) return;
    const id = `${type}-${crypto.randomUUID().slice(0, 8)}`;
    const defaultConfig: Record<string, unknown> =
      type === "send_text"
        ? { text: "Thanks for reaching out!" }
        : type === "condition"
          ? { keyword: "pricing" }
          : type === "wait"
            ? { delaySeconds: 60 }
            : {};

    const newNode: WorkflowNodeDef = {
      id,
      type,
      label: type.replace("_", " "),
      config: defaultConfig,
      position: { x: 220 + currentGraph.nodes.length * 40, y: 140 },
    };
    updateActiveGraph([...currentGraph.nodes, newNode], currentGraph.edges);
    setSelectedNodeId(id);
  }

  function updateSelectedNode(patch: Partial<WorkflowNodeDef>) {
    if (!currentGraph || !selectedNode) return;
    updateActiveGraph(
      currentGraph.nodes.map((n) => (n.id === selectedNode.id ? { ...n, ...patch } : n)),
      currentGraph.edges,
    );
  }

  function removeSelectedNode() {
    if (!currentGraph || !selectedNode || selectedNode.type === "trigger") return;
    updateActiveGraph(
      currentGraph.nodes.filter((n) => n.id !== selectedNode.id),
      currentGraph.edges.filter(
        (e) => e.source !== selectedNode.id && e.target !== selectedNode.id,
      ),
    );
    setSelectedNodeId(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workflows</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Visual automation state machine backed by BullMQ delayed jobs
          </p>
        </div>

        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              createMutation.mutate();
            }}
            className="flex items-center gap-2"
          >
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New workflow name..."
              className="rounded-xl border border-zinc-200 bg-white/80 px-3 py-1.5 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900/60"
            />
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="clay-pill inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Create
            </button>
          </form>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-zinc-500">Loading workflows...</p>
      ) : workflows.length === 0 ? (
        <p className="text-sm text-zinc-500">No workflows created yet.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-2.5">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                onClick={() => {
                  setSelectedId(wf.id);
                  setSelectedNodeId(null);
                }}
                className={`clay-card cursor-pointer p-4 transition ${
                  activeWorkflow?.id === wf.id ? "ring-2 ring-emerald-600/60" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{wf.name}</p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMutation.mutate({ id: wf.id, isActive: !wf.isActive });
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        wf.isActive
                          ? "bg-emerald-600 text-white"
                          : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {wf.isActive ? "Active" : "Paused"}
                    </button>
                  )}
                </div>
                <p className="tabular-nums mt-1 text-xs text-zinc-500">
                  Trigger: {wf.triggerType} · Runs: {wf.executionCount}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-4 lg:col-span-2">
            {activeWorkflow && currentGraph && (
              <>
                {canEdit && (
                  <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(["send_text", "condition", "wait", "handoff"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => addNode(t)}
                          className="rounded-lg border border-zinc-200/80 bg-white/80 px-2.5 py-1 text-xs font-medium capitalize transition hover:border-emerald-500/40 dark:border-zinc-700 dark:bg-zinc-900"
                        >
                          + {t.replace("_", " ")}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={saveGraphMutation.isPending}
                      onClick={() =>
                        saveGraphMutation.mutate({
                          id: activeWorkflow.id,
                          nodes: currentGraph.nodes,
                          edges: currentGraph.edges,
                        })
                      }
                      className="clay-pill inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {saveGraphMutation.isPending ? "Saving..." : "Save Graph"}
                    </button>
                  </div>
                )}

                <WorkflowCanvas
                  nodes={currentGraph.nodes}
                  edges={currentGraph.edges}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  onChange={updateActiveGraph}
                />

                {selectedNode && canEdit && (
                  <div className="glass-panel space-y-3 rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold capitalize">
                        Edit {selectedNode.type.replace("_", " ")} node
                      </p>
                      {selectedNode.type !== "trigger" && (
                        <button
                          type="button"
                          onClick={removeSelectedNode}
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          Remove
                        </button>
                      )}
                    </div>

                    <input
                      value={selectedNode.label}
                      onChange={(e) => updateSelectedNode({ label: e.target.value })}
                      placeholder="Node label"
                      className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
                    />

                    {selectedNode.type === "send_text" && (
                      <textarea
                        rows={2}
                        value={String(selectedNode.config.text ?? "")}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, text: e.target.value },
                          })
                        }
                        placeholder="Reply text..."
                        className="w-full rounded-lg border border-zinc-200 bg-transparent p-2 text-sm dark:border-zinc-700"
                      />
                    )}

                    {selectedNode.type === "condition" && (
                      <input
                        value={String(selectedNode.config.keyword ?? "")}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: { ...selectedNode.config, keyword: e.target.value },
                          })
                        }
                        placeholder="Match keyword..."
                        className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
                      />
                    )}

                    {selectedNode.type === "wait" && (
                      <input
                        type="number"
                        min={1}
                        value={Number(selectedNode.config.delaySeconds ?? 60)}
                        onChange={(e) =>
                          updateSelectedNode({
                            config: {
                              ...selectedNode.config,
                              delaySeconds: Number(e.target.value) || 60,
                            },
                          })
                        }
                        placeholder="Delay in seconds"
                        className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
                      />
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
