"use client";

import { useState } from "react";
import { toast } from "sonner";

export interface ChannelItem {
  id: string;
  name: string;
  provider: string;
  externalChannelId: string;
  wabaId: string | null;
  displayPhone: string | null;
  status: string;
  mirrorInboundMedia: boolean;
}

export function ChannelsPanel({
  initialChannels,
  canManage,
}: {
  initialChannels: ChannelItem[];
  canManage: boolean;
}) {
  const [channels, setChannels] = useState<ChannelItem[]>(initialChannels);
  const [name, setName] = useState("");
  const [externalChannelId, setExternalChannelId] = useState("");
  const [displayPhone, setDisplayPhone] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/internal/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          provider: "meta_cloud",
          externalChannelId,
          displayPhone: displayPhone || null,
          accessToken,
          verifyToken: verifyToken || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to connect channel");
        return;
      }
      setChannels((prev) => [data.channel, ...prev]);
      setName("");
      setExternalChannelId("");
      setDisplayPhone("");
      setAccessToken("");
      setVerifyToken("");
      toast.success("WhatsApp channel connected");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/internal/channels/${id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error("Failed to disconnect channel");
      return;
    }
    setChannels((prev) => prev.filter((c) => c.id !== id));
    toast.success("Channel removed");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Connected WhatsApp Channels</h2>
        {channels.length === 0 ? (
          <p className="text-sm text-zinc-500">No WhatsApp numbers connected yet.</p>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {channels.map((ch) => (
              <div key={ch.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="text-sm font-medium">{ch.name}</p>
                  <p className="text-xs text-zinc-500">
                    {ch.provider} · ID: {ch.externalChannelId}
                    {ch.displayPhone ? ` · ${ch.displayPhone}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-emerald-600/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {ch.status}
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleDelete(ch.id)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {canManage && (
        <form
          onSubmit={handleAdd}
          className="space-y-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
        >
          <h3 className="text-sm font-semibold">Add Meta Cloud API Channel</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Channel label (e.g. Support Line)"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <input
              required
              value={externalChannelId}
              onChange={(e) => setExternalChannelId(e.target.value)}
              placeholder="Phone Number ID"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <input
              value={displayPhone}
              onChange={(e) => setDisplayPhone(e.target.value)}
              placeholder="Display phone (+91...)"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <input
              value={verifyToken}
              onChange={(e) => setVerifyToken(e.target.value)}
              placeholder="Webhook verify token (optional)"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
          </div>
          <input
            required
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder="Meta Permanent Access Token (encrypted at rest)"
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? "Connecting..." : "Connect Channel"}
          </button>
        </form>
      )}
    </div>
  );
}
