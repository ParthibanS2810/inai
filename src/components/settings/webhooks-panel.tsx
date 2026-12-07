"use client";

import { useState } from "react";
import { toast } from "sonner";

export interface WebhookEndpointItem {
  id: string;
  url: string;
  events: string[];
  isActive: boolean;
  failureCount: number;
}

export function WebhooksPanel({
  initialWebhooks,
  canManage,
}: {
  initialWebhooks: WebhookEndpointItem[];
  canManage: boolean;
}) {
  const [webhooks, setWebhooks] = useState<WebhookEndpointItem[]>(initialWebhooks);
  const [url, setUrl] = useState("");
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (!canManage) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/internal/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events: ["*"] }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to create webhook");
        return;
      }
      setWebhooks((prev) => [json.webhook, ...prev]);
      setNewSecret(json.signingSecret);
      setUrl("");
      toast.success("Outbound webhook registered");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(item: WebhookEndpointItem) {
    const res = await fetch("/api/internal/webhooks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, isActive: !item.isActive }),
    });
    if (!res.ok) {
      toast.error("Failed to update webhook");
      return;
    }
    setWebhooks((prev) =>
      prev.map((w) =>
        w.id === item.id ? { ...w, isActive: !w.isActive, failureCount: 0 } : w,
      ),
    );
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/internal/webhooks?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete webhook");
      return;
    }
    setWebhooks((prev) => prev.filter((w) => w.id !== id));
    toast.success("Webhook removed");
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Outbound Webhooks</h2>

      {newSecret && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 p-3 text-xs dark:bg-emerald-950/30">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">
            Copy your signing secret now (used in X-Inai-Signature):
          </p>
          <code className="mt-1 block break-all font-mono text-emerald-900 dark:text-emerald-200">
            {newSecret}
          </code>
        </div>
      )}

      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          required
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-service.com/webhooks/inai"
          className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {creating ? "Adding..." : "Add Webhook"}
        </button>
      </form>

      {webhooks.length > 0 && (
        <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {webhooks.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs">{w.url}</p>
                <p className="text-[11px] text-zinc-500">
                  {w.isActive ? "Active" : "Paused"} · {w.failureCount} failures
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleToggle(w)}
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium dark:border-zinc-700"
                >
                  {w.isActive ? "Pause" : "Enable"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(w.id)}
                  className="text-xs font-medium text-red-600 hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
