"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, RefreshCw, RotateCcw, Send, Tag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useRealtimeStream } from "@/hooks/use-realtime-stream";

interface ChannelOption {
  id: string;
  name: string;
}

interface TagOption {
  id: string;
  name: string;
  color: string;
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
  scheduledAt: string | null;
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
  const [audienceMode, setAudienceMode] = useState<"all_contacts" | "custom_phones" | "tag">(
    "all_contacts",
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [phonesText, setPhonesText] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [selectedBroadcastId, setSelectedBroadcastId] = useState<string | null>(null);

  const { data: tagsData } = useQuery<{ tags: TagOption[] }>({
    queryKey: ["tags"],
    queryFn: async () => {
      const res = await fetch("/api/internal/tags");
      if (!res.ok) throw new Error("Failed to load tags");
      return res.json();
    },
  });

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
          ...(audienceMode === "tag" ? { tagIds: selectedTagIds } : {}),
          ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to queue broadcast");
      return json;
    },
    onSuccess: (json) => {
      setName("");
      setTemplateName("");
      setPhonesText("");
      setSelectedTagIds([]);
      setScheduledAt("");
      void queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
      toast.success(
        json.broadcast?.status === "scheduled"
          ? "Broadcast scheduled in BullMQ"
          : "Broadcast queued in BullMQ",
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not queue broadcast");
    },
  });

  const retryFailedMutation = useMutation({
    mutationFn: async (broadcastId: string) => {
      const res = await fetch(`/api/internal/broadcasts/${broadcastId}/retry`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to retry broadcast");
      return json as { retriedCount: number };
    },
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ["broadcasts"] });
      void queryClient.invalidateQueries({ queryKey: ["broadcast-detail", selectedBroadcastId] });
      toast.success(`Re-queued ${data.retriedCount} failed recipient(s)`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not retry failed recipients");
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

          <div className="flex flex-wrap items-center gap-4 text-sm">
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
                checked={audienceMode === "tag"}
                onChange={() => setAudienceMode("tag")}
              />
              By tag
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

          {audienceMode === "tag" && (
            <div className="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500">
                <Tag className="h-3.5 w-3.5" />
                Select one or more CRM tags
              </p>
              {(tagsData?.tags ?? []).length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No tags created yet. Add tags in Contacts first.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {(tagsData?.tags ?? []).map((t) => {
                    const selected = selectedTagIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          setSelectedTagIds((prev) =>
                            selected ? prev.filter((id) => id !== t.id) : [...prev, t.id],
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          selected
                            ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                            : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-700"
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: t.color }}
                        />
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {audienceMode === "custom_phones" && (
            <textarea
              rows={3}
              value={phonesText}
              onChange={(e) => setPhonesText(e.target.value)}
              placeholder="Enter phone numbers separated by commas or newlines (+919876543210, ...)"
              className="w-full rounded-lg border border-zinc-300 bg-transparent p-2.5 text-sm dark:border-zinc-700"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              <CalendarClock className="h-4 w-4 text-emerald-600" />
              <span>Schedule (optional):</span>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 text-xs text-zinc-800 dark:border-zinc-700 dark:text-zinc-200"
              />
            </label>

            <button
              type="submit"
              disabled={
                launchMutation.isPending ||
                channels.length === 0 ||
                (audienceMode === "tag" && selectedTagIds.length === 0)
              }
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {launchMutation.isPending
                ? "Queueing..."
                : scheduledAt
                  ? "Schedule Broadcast"
                  : "Queue Broadcast"}
            </button>
          </div>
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
                    <div className="flex flex-col gap-0.5">
                      <span className="w-fit rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs capitalize dark:bg-zinc-900">
                        {b.status}
                      </span>
                      {b.status === "scheduled" && b.scheduledAt && (
                        <span className="text-[11px] text-zinc-400">
                          {new Date(b.scheduledAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span>
                        {b.sentCount}/{b.totalRecipients} sent
                        {b.failedCount > 0 ? ` · ${b.failedCount} failed` : ""}
                      </span>
                      {canSend && b.failedCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            retryFailedMutation.mutate(b.id);
                          }}
                          disabled={retryFailedMutation.isPending}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry failed
                        </button>
                      )}
                    </div>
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
