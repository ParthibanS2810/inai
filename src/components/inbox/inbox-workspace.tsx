"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, Clock, Search, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useRealtimeStream } from "@/hooks/use-realtime-stream";
import { cn } from "@/lib/utils";

interface ConversationItem {
  id: string;
  status: string;
  unreadCount: number;
  lastMessageText: string | null;
  lastMessageAt: string | null;
  channelName: string;
  contactId: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
}

interface MessageItem {
  id: string;
  direction: "inbound" | "outbound";
  contentType: string;
  contentText: string | null;
  status: string;
  createdAt: string;
}

interface NoteItem {
  id: string;
  body: string;
  createdAt: string;
}

export function InboxWorkspace({ canSend }: { canSend: boolean }) {
  const queryClient = useQueryClient();
  const { connected } = useRealtimeStream();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [noteBody, setNoteBody] = useState("");

  const { data: convData, isLoading: convLoading } = useQuery<{
    conversations: ConversationItem[];
  }>({
    queryKey: ["conversations", statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/internal/conversations?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load conversations");
      return res.json();
    },
  });

  const conversations = convData?.conversations ?? [];
  const activeConv = conversations.find((c) => c.id === selectedId) ?? conversations[0] ?? null;

  const { data: msgData } = useQuery<{ messages: MessageItem[] }>({
    queryKey: ["messages", activeConv?.id],
    enabled: Boolean(activeConv?.id),
    queryFn: async () => {
      const res = await fetch(`/api/internal/conversations/${activeConv!.id}/messages`);
      if (!res.ok) throw new Error("Failed to load messages");
      return res.json();
    },
  });

  const { data: notesData } = useQuery<{ notes: NoteItem[] }>({
    queryKey: ["contact-notes", activeConv?.contactId],
    enabled: Boolean(activeConv?.contactId),
    queryFn: async () => {
      const res = await fetch(`/api/internal/contacts/${activeConv!.contactId}/notes`);
      if (!res.ok) throw new Error("Failed to load notes");
      return res.json();
    },
  });

  const sendMutation = useMutation({
    mutationFn: async ({ conversationId, text }: { conversationId: string; text: string }) => {
      const res = await fetch("/api/internal/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, type: "text", text }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to send message");
      }
      return res.json();
    },
    onMutate: async ({ conversationId, text }) => {
      await queryClient.cancelQueries({ queryKey: ["messages", conversationId] });
      const prev = queryClient.getQueryData<{ messages: MessageItem[] }>([
        "messages",
        conversationId,
      ]);
      const optimistic: MessageItem = {
        id: `temp-${Date.now()}`,
        direction: "outbound",
        contentType: "text",
        contentText: text,
        status: "queued",
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData<{ messages: MessageItem[] }>(["messages", conversationId], {
        messages: [...(prev?.messages ?? []), optimistic],
      });
      return { prev, conversationId };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["messages", ctx.conversationId], ctx.prev);
      }
      toast.error(err instanceof Error ? err.message : "Send failed");
    },
    onSettled: (_data, _err, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["messages", vars.conversationId] });
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  const draftAiMutation = useMutation({
    mutationFn: async (conversationId: string) => {
      const res = await fetch("/api/internal/ai/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Could not generate AI draft");
      return json as { draft: string };
    },
    onSuccess: (data) => {
      setDraft(data.draft);
      toast.success("AI draft ready");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "AI draft failed");
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({
      conversationId,
      status,
      markRead,
    }: {
      conversationId: string;
      status?: string;
      markRead?: boolean;
    }) => {
      const res = await fetch(`/api/internal/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, markRead }),
      });
      if (!res.ok) throw new Error("Failed to update conversation");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["conversations"] });
    },
  });

  const noteMutation = useMutation({
    mutationFn: async ({ contactId, body }: { contactId: string; body: string }) => {
      const res = await fetch(`/api/internal/contacts/${contactId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!res.ok) throw new Error("Failed to add note");
      return res.json();
    },
    onSuccess: (_data, vars) => {
      setNoteBody("");
      void queryClient.invalidateQueries({ queryKey: ["contact-notes", vars.contactId] });
      toast.success("Note saved");
    },
  });

  function handleSelectConversation(conv: ConversationItem) {
    setSelectedId(conv.id);
    if (conv.unreadCount > 0) {
      statusMutation.mutate({ conversationId: conv.id, markRead: true });
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !draft.trim() || !canSend) return;
    const text = draft.trim();
    setDraft("");
    sendMutation.mutate({ conversationId: activeConv.id, text });
  }

  return (
    <div className="flex h-[calc(100vh-4.5rem)] overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-900/40">
      {/* Pane 1: Conversation List */}
      <div className="flex w-80 shrink-0 flex-col border-r border-zinc-200/80 dark:border-zinc-800/80">
        <div className="space-y-2.5 border-b border-zinc-200/80 p-3.5 dark:border-zinc-800/80">
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-semibold">Inbox</h1>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500">
              <span className="relative flex h-2 w-2">
                {connected && (
                  <span className="animate-inai-pulse absolute inline-flex h-full w-full rounded-full bg-emerald-500" />
                )}
                <span
                  className={cn(
                    "relative inline-flex h-2 w-2 rounded-full",
                    connected ? "bg-emerald-500" : "bg-zinc-400",
                  )}
                />
              </span>
              {connected ? "Live" : "Connecting"}
            </span>
          </div>

          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-zinc-400"
              strokeWidth={1.5}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              className="w-full rounded-lg border border-zinc-200 bg-transparent py-1.5 pr-2.5 pl-8 text-xs outline-none transition focus:border-emerald-600 dark:border-zinc-700"
            />
          </div>

          <div className="flex gap-1">
            {["all", "open", "pending", "closed"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition",
                  statusFilter === st
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800",
                )}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800/60">
          {convLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800/60" />
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <p className="p-6 text-center text-xs text-zinc-500">No conversations match.</p>
          ) : (
            conversations.map((conv) => {
              const isActive = activeConv?.id === conv.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => handleSelectConversation(conv)}
                  className={cn(
                    "flex w-full items-start gap-2.5 p-3 text-left transition-colors duration-150",
                    isActive
                      ? "bg-zinc-900/[0.04] dark:bg-white/[0.06]"
                      : "hover:bg-zinc-50 dark:hover:bg-zinc-800/30",
                  )}
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    {(conv.contactName || conv.contactPhone || "?").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium">
                        {conv.contactName || conv.contactPhone}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="tabular-nums rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-zinc-500">
                      {conv.lastMessageText ?? "No messages yet"}
                    </p>
                    <p className="mt-1 text-[10px] text-zinc-400">
                      {conv.channelName} · {conv.status}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Pane 2: Active Message Thread */}
      <div className="flex flex-1 flex-col bg-zinc-50/40 dark:bg-zinc-950/30">
        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
            <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              No conversation selected
            </p>
            <p className="text-xs text-zinc-500">Pick a thread on the left to view messages.</p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-zinc-900/50">
              <div>
                <p className="text-sm font-semibold">
                  {activeConv.contactName || activeConv.contactPhone}
                </p>
                <p className="tabular-nums text-xs text-zinc-500">
                  {activeConv.contactPhone} · {activeConv.channelName}
                </p>
              </div>
              <select
                value={activeConv.status}
                disabled={!canSend}
                onChange={(e) =>
                  statusMutation.mutate({
                    conversationId: activeConv.id,
                    status: e.target.value,
                  })
                }
                className="rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs capitalize outline-none focus:border-emerald-600 dark:border-zinc-700"
              >
                <option value="open">Open</option>
                <option value="pending">Pending</option>
                <option value="closed">Closed</option>
              </select>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {(msgData?.messages ?? []).map((msg) => {
                const outbound = msg.direction === "outbound";
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      "animate-inai-enter flex",
                      outbound ? "justify-end" : "justify-start",
                    )}
                  >
                    <div
                      className={cn(
                        "max-w-[70%] rounded-xl px-3.5 py-2 text-[13.5px] leading-relaxed",
                        outbound
                          ? "bg-emerald-600 text-white"
                          : "border border-zinc-200/80 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100",
                      )}
                    >
                      <p className="whitespace-pre-wrap">
                        {msg.contentText ?? `[${msg.contentType}]`}
                      </p>
                      <div className="tabular-nums mt-1 flex items-center justify-end gap-1 text-[10px] opacity-75">
                        <span>
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        {outbound &&
                          (msg.status === "read" ? (
                            <CheckCheck className="h-3 w-3" strokeWidth={1.5} />
                          ) : msg.status === "queued" ? (
                            <Clock className="h-3 w-3" strokeWidth={1.5} />
                          ) : (
                            <Check className="h-3 w-3" strokeWidth={1.5} />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-zinc-200/80 bg-white p-3 dark:border-zinc-800/80 dark:bg-zinc-900/50"
            >
              {canSend && (
                <button
                  type="button"
                  onClick={() => draftAiMutation.mutate(activeConv.id)}
                  disabled={draftAiMutation.isPending}
                  title="Generate AI draft"
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                  {draftAiMutation.isPending ? "Drafting..." : "Draft"}
                </button>
              )}
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={!canSend}
                placeholder={canSend ? "Reply on WhatsApp..." : "Read-only viewer role"}
                className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none transition focus:border-emerald-600 dark:border-zinc-700"
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim() || sendMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                Send
              </button>
            </form>
          </>
        )}
      </div>

      {/* Pane 3: Contact & Notes Sidebar */}
      {activeConv && (
        <aside className="hidden w-72 shrink-0 flex-col border-l border-zinc-200/80 bg-white p-4 lg:flex dark:border-zinc-800/80 dark:bg-zinc-900/40">
          <h2 className="text-xs font-semibold text-zinc-500">Contact details</h2>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div>
              <dt className="text-zinc-400">Name</dt>
              <dd className="font-medium">{activeConv.contactName || "—"}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Phone</dt>
              <dd className="tabular-nums font-mono">{activeConv.contactPhone || "—"}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Email</dt>
              <dd>{activeConv.contactEmail || "—"}</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-1 flex-col border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
            <h3 className="text-xs font-semibold text-zinc-500">Internal notes</h3>
            <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto">
              {(notesData?.notes ?? []).map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5 text-xs text-amber-950 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200"
                >
                  <p>{n.body}</p>
                </div>
              ))}
            </div>
            {canSend && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!noteBody.trim()) return;
                  noteMutation.mutate({ contactId: activeConv.contactId, body: noteBody.trim() });
                }}
                className="mt-3 space-y-2"
              >
                <textarea
                  rows={2}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Add an internal note..."
                  className="w-full rounded-lg border border-zinc-200 bg-transparent p-2 text-xs outline-none transition focus:border-emerald-600 dark:border-zinc-700"
                />
                <button
                  type="submit"
                  disabled={!noteBody.trim() || noteMutation.isPending}
                  className="w-full rounded-lg border border-zinc-200 py-1.5 text-xs font-medium transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Save note
                </button>
              </form>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}
