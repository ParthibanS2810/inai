"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

interface AiConfigSummary {
  provider: string;
  model: string;
  baseUrl: string | null;
  systemPrompt: string;
  autoReplyEnabled: boolean;
  autoReplyMaxPerConversation: number;
}

interface KnowledgeDoc {
  id: string;
  title: string;
  createdAt: string;
}

export function AiCopilotPanel({
  initialConfig,
  canManage,
}: {
  initialConfig: AiConfigSummary | null;
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const [provider, setProvider] = useState(initialConfig?.provider ?? "openai");
  const [model, setModel] = useState(initialConfig?.model ?? "gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [systemPrompt, setSystemPrompt] = useState(
    initialConfig?.systemPrompt ??
      "You are a helpful, concise customer support assistant for our WhatsApp desk.",
  );
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(
    initialConfig?.autoReplyEnabled ?? false,
  );

  const [docTitle, setDocTitle] = useState("");
  const [docContent, setDocContent] = useState("");

  const { data: kbData } = useQuery<{ documents: KnowledgeDoc[] }>({
    queryKey: ["ai-knowledge"],
    queryFn: async () => {
      const res = await fetch("/api/internal/ai/knowledge");
      if (!res.ok) throw new Error("Failed to load knowledge base");
      return res.json();
    },
  });

  const saveConfigMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/ai/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model,
          apiKey,
          systemPrompt,
          autoReplyEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save AI config");
      return json;
    },
    onSuccess: () => {
      setApiKey("");
      toast.success("AI Copilot settings saved (key encrypted)");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Save failed");
    },
  });

  const addDocMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/ai/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: docTitle, content: docContent }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to add document");
      return json;
    },
    onSuccess: (json) => {
      setDocTitle("");
      setDocContent("");
      void queryClient.invalidateQueries({ queryKey: ["ai-knowledge"] });
      toast.success(`Indexed document (${json.chunkCount} chunks)`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to index document");
    },
  });

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">AI Copilot & Knowledge Base</h1>
        <p className="text-sm text-zinc-500">
          Bring your own OpenAI or Anthropic key with hybrid PostgreSQL RAG.
        </p>
      </div>

      {canManage && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveConfigMutation.mutate();
          }}
          className="space-y-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
        >
          <h2 className="text-sm font-semibold">Provider Configuration</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="openai_compatible">OpenAI-Compatible</option>
            </select>
            <input
              required
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Model (e.g. gpt-4o-mini)"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
          </div>
          <input
            required
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Provider API key (AES-256-GCM encrypted at rest)"
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
          />
          <textarea
            rows={3}
            required
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-transparent p-2.5 text-sm dark:border-zinc-700"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoReplyEnabled}
              onChange={(e) => setAutoReplyEnabled(e.target.checked)}
            />
            Enable AI auto-reply on unassigned conversations
          </label>
          <button
            type="submit"
            disabled={saveConfigMutation.isPending}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saveConfigMutation.isPending ? "Saving..." : "Save Configuration"}
          </button>
        </form>
      )}

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">Knowledge Base Documents</h2>
        {canManage && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addDocMutation.mutate();
            }}
            className="space-y-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <input
              required
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Document title (e.g. Refund Policy)"
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <textarea
              required
              rows={4}
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              placeholder="Paste FAQs, product specs, or policies..."
              className="w-full rounded-lg border border-zinc-300 bg-transparent p-2.5 text-sm dark:border-zinc-700"
            />
            <button
              type="submit"
              disabled={addDocMutation.isPending}
              className="rounded-lg border border-zinc-300 px-4 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              {addDocMutation.isPending ? "Indexing..." : "Add & Chunk Document"}
            </button>
          </form>
        )}

        <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {(kbData?.documents ?? []).length === 0 ? (
            <p className="p-4 text-sm text-zinc-500">No knowledge base documents indexed yet.</p>
          ) : (
            (kbData?.documents ?? []).map((d) => (
              <div key={d.id} className="flex items-center justify-between p-3.5 text-sm">
                <span className="font-medium">{d.title}</span>
                <span className="text-xs text-zinc-500">
                  {new Date(d.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
