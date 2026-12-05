"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { WorkflowEdgeDef, WorkflowNodeDef } from "@/db/schema";

const WorkflowCanvas = dynamic(() => import("./workflow-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 items-center justify-center rounded-xl border border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Workflows</h1>
          <p className="text-sm text-zinc-500">
            Unified visual automation state machine backed by BullMQ delayed jobs.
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
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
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
          <div className="space-y-2">
            {workflows.map((wf) => (
              <div
                key={wf.id}
                onClick={() => setSelectedId(wf.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  activeWorkflow?.id === wf.id
                    ? "border-emerald-600 bg-emerald-600/5"
                    : "border-zinc-200 dark:border-zinc-800"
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
                <p className="mt-1 text-xs text-zinc-500">
                  Trigger: {wf.triggerType} · Runs: {wf.executionCount}
                </p>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2">
            {activeWorkflow && (
              <WorkflowCanvas nodes={activeWorkflow.nodes} edges={activeWorkflow.edges} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
