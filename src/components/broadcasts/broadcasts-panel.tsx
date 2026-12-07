"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useRealtimeStream } from "@/hooks/use-realtime-stream";

interface ChannelOption {
  id: string;
  name: string;
}

interface BroadcastItem {
  id: string;
  name: string;
  templateName: string;
  templateLanguage: string;
  status: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
}

export function BroadcastsPanel({
  channels,
  canSend,
}: {
  channels: ChannelOption[];
  canSend: boolean;
}) {
  const queryClient = useQueryClient();
  useRealtimeStream();

  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [name, setName] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [templateLanguage, setTemplateLanguage] = useState("en_US");
  const [audienceMode, setAudienceMode] = useState<"all_contacts" | "custom_phones">(
    "all_contacts",
  );
  const [phonesText, setPhonesText] = useState("");
  const [selectedBroadcastId, setSelectedBroadcastId] = useState<string | null>(null);

  const { data: templatesData } = useQuery<{
    templates: Array<{ id: string; name: string; language: string }>;
  }>({
    queryKey: ["templates"],
    queryFn: async () => {
      const res = await fetch("/api/internal/templates");
      if (!res.ok) throw new Error("Failed to load templates");
      return res.json();
    },
  });

  const { data: detailData } = useQuery<{
    broadcast: BroadcastItem;
    recipients: Array<{
      id: string;
      phone: string;
      status: string;
      errorMessage: string | null;
    }>;
  }>({
    queryKey: ["broadcast-detail", selectedBroadcastId],
    enabled: Boolean(selectedBroadcastId),
    queryFn: async () => {
      const res = await fetch(`/api/internal/broadcasts/${selectedBroadcastId}`);
      if (!res.ok) throw new Error("Failed to load campaign details");
      return res.json();
    },
  });

  const { data, isLoading } = useQuery<{ broadcasts: BroadcastItem[] }>({
    queryKey: ["broadcasts"],
    queryFn: async () => {
      const res = await fetch("/api/internal/broadcasts");
      if (!res.ok) throw new Error("Failed to load broadcasts");
      return res.json();
    },
  });

  const launchMutation = useMutation({
    mutationFn: async () => {
      const phones = phonesText
        .split(/[\n,]+/)
        .map((p) => p.trim())
        .filter(Boolean);

      const res = await fetch("/api/internal/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId,
          name,
          templateName,
          templateLanguage,
          audienceMode,
          ...(audienceMode === "custom_phones" ? { phones } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to queue broadcast");
      return json;
    },
    onSuccess: () => {
      setName("");
      setTemplateName("");
      setPhonesText("");
      void queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
      toast.success("Broadcast queued in BullMQ");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not queue broadcast");
    },
  });

  const syncTemplatesMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/templates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Sync failed");
      return json as { syncedCount: number };
    },
    onSuccess: (res) => {
      toast.success(`Synced ${res.syncedCount} Meta template(s)`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Template sync failed");
    },
  });

  const broadcasts = data?.broadcasts ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Broadcasts</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Queue Meta template campaigns via BullMQ with live delivery progress
          </p>
        </div>
        {canSend && channels.length > 0 && (
          <button
            type="button"
            disabled={syncTemplatesMutation.isPending}
            onClick={() => syncTemplatesMutation.mutate()}
            className="glass-panel inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-emerald-500/40 disabled:opacity-50 dark:text-zinc-200"
          >
            <RefreshCw className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
            {syncTemplatesMutation.isPending ? "Syncing..." : "Sync Meta Templates"}
          </button>
        )}
      </div>

      {canSend && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!channelId) {
              toast.error("Connect a WhatsApp channel first");
              return;
            }
            launchMutation.mutate();
          }}
          className="space-y-4 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
        >
          <h2 className="text-sm font-semibold">Launch New Campaign</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            >
              {channels.length === 0 ? (
                <option value="">No channels connected</option>
              ) : (
                channels.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))
              )}
            </select>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Campaign name"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <input
              required
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Meta template name"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
            <input
              required
              value={templateLanguage}
              onChange={(e) => setTemplateLanguage(e.target.value)}
              placeholder="Language (en_US)"
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
            />
          </div>

          {(templatesData?.templates ?? []).length > 0 && (
            <select
              value=""
              onChange={(e) => {
                const tpl = templatesData?.templates.find((t) => t.id === e.target.value);
                if (tpl) {
                  setTemplateName(tpl.name);
                  setTemplateLanguage(tpl.language);
                }
              }}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-xs dark:border-zinc-700"
            >
              <option value="">Quick-fill from synced templates...</option>
              {(templatesData?.templates ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.language})
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={audienceMode === "all_contacts"}
                onChange={() => setAudienceMode("all_contacts")}
              />
              All workspace contacts
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={audienceMode === "custom_phones"}
                onChange={() => setAudienceMode("custom_phones")}
              />
              Custom phone list
            </label>
          </div>

          {audienceMode === "custom_phones" && (
            <textarea
              rows={3}
              value={phonesText}
              onChange={(e) => setPhonesText(e.target.value)}
              placeholder="Enter phone numbers separated by commas or newlines (+919876543210, ...)"
              className="w-full rounded-lg border border-zinc-300 bg-transparent p-2.5 text-sm dark:border-zinc-700"
            />
          )}

          <button
            type="submit"
            disabled={launchMutation.isPending || channels.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {launchMutation.isPending ? "Queueing..." : "Queue Broadcast"}
          </button>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/50">
            <tr>
              <th className="px-4 py-3">Campaign</th>
              <th className="px-4 py-3">Template</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                  Loading campaigns...
                </td>
              </tr>
            ) : broadcasts.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-zinc-500">
                  No broadcast campaigns yet.
                </td>
              </tr>
            ) : (
              broadcasts.map((b) => (
                <tr
                  key={b.id}
                  onClick={() => setSelectedBroadcastId(b.id)}
                  className="cursor-pointer transition hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                >
                  <td className="px-4 py-3 font-medium">{b.name}</td>
                  <td className="px-4 py-3 text-xs text-zinc-500">
                    {b.templateName} ({b.templateLanguage})
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs capitalize dark:bg-zinc-900">
                      {b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {b.sentCount}/{b.totalRecipients} sent
                    {b.failedCount > 0 ? ` · ${b.failedCount} failed` : ""}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {detailData && (
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              Delivery Report: {detailData.broadcast.name}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedBroadcastId(null)}
              className="text-xs text-zinc-500 hover:underline"
            >
              Close
            </button>
          </div>
          <div className="max-h-56 divide-y divide-zinc-200/70 overflow-y-auto text-xs dark:divide-zinc-800">
            {detailData.recipients.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2">
                <span className="font-mono">{r.phone}</span>
                <span className="text-zinc-500">
                  {r.status}
                  {r.errorMessage ? ` — ${r.errorMessage}` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
