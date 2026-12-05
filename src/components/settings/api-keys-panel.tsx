"use client";

import { useState } from "react";
import { toast } from "sonner";

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string | Date;
}

export function ApiKeysPanel({
  initialKeys,
  canManage,
}: {
  initialKeys: ApiKeyItem[];
  canManage: boolean;
}) {
  const [keys, setKeys] = useState<ApiKeyItem[]>(initialKeys);
  const [name, setName] = useState("");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (!canManage) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/internal/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          scopes: [
            "contacts:read",
            "contacts:write",
            "conversations:read",
            "messages:read",
            "messages:send",
            "webhooks:manage",
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to create API key");
        return;
      }
      setKeys((prev) => [json.apiKey, ...prev]);
      setNewRawKey(json.rawKey);
      setName("");
      toast.success("API key created");
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    const res = await fetch(`/api/internal/api-keys/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to revoke key");
      return;
    }
    setKeys((prev) => prev.filter((k) => k.id !== id));
    toast.success("API key revoked");
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Public API Keys (/api/v1)</h2>

      {newRawKey && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-50 p-3 text-xs dark:bg-emerald-950/30">
          <p className="font-semibold text-emerald-800 dark:text-emerald-300">
            Copy your API key now — it will not be shown again:
          </p>
          <code className="mt-1 block break-all font-mono text-emerald-900 dark:text-emerald-200">
            {newRawKey}
          </code>
        </div>
      )}

      <form onSubmit={handleCreate} className="flex gap-2">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Key label (e.g. MCP Assistant)"
          className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {creating ? "Generating..." : "Create Key"}
        </button>
      </form>

      {keys.length > 0 && (
        <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {keys.map((k) => (
            <div key={k.id} className="flex items-center justify-between p-3 text-sm">
              <div>
                <p className="font-medium">{k.name}</p>
                <p className="font-mono text-xs text-zinc-500">{k.keyPrefix}...</p>
              </div>
              <button
                type="button"
                onClick={() => handleRevoke(k.id)}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
