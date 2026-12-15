"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  FileText,
  Search,
  Send,
  Sparkles,
  Tag,
  X,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { QuickReplyManagerModal, QuickReplyPopover } from "@/components/inbox/quick-reply-picker";
import { useRealtimeStream } from "@/hooks/use-realtime-stream";
import {
  extractSlashQuery,
  filterQuickReplies,
  renderQuickReply,
  type QuickReplyItem,
} from "@/lib/quick-replies";
import { cn } from "@/lib/utils";

interface ConversationItem {
  id: string;
  status: string;
  unreadCount: number;
  assignedToUserId: string | null;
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
  mediaUrl: string | null;
  templateName: string | null;
  status: string;
  errorTitle: string | null;
  createdAt: string;
}

interface NoteItem {
  id: string;
  body: string;
  createdAt: string;
}

interface MemberOption {
  userId: string;
  name: string;
  email: string;
}

interface TagItem {
  id: string;
  name: string;
  color: string;
}

interface TemplateItem {
  id: string;
  name: string;
  language: string;
  bodyText: string;
}

export function InboxWorkspace({
  canSend,
  initialConversationId,
}: {
  canSend: boolean;
  initialConversationId?: string | null;
}) {
  const queryClient = useQueryClient();
  const { connected } = useRealtimeStream();
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId ?? null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [showQuickReplyManager, setShowQuickReplyManager] = useState(false);
  const [quickReplyIndex, setQuickReplyIndex] = useState(0);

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

  const { data: msgData } = useQuery<{ messages: MessageItem[]; nextCursor: string | null }>({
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

  const { data: membersData } = useQuery<{ members: MemberOption[] }>({
    queryKey: ["workspace-members"],
    queryFn: async () => {
      const res = await fetch("/api/internal/members");
      if (!res.ok) throw new Error("Failed to load members");
      return res.json();
    },
  });

  const { data: allTagsData } = useQuery<{ tags: TagItem[] }>({
    queryKey: ["tags"],
    queryFn: async () => {
      const res = await fetch("/api/internal/tags");
      if (!res.ok) throw new Error("Failed to load tags");
      return res.json();
    },
  });

  const { data: contactTagsData } = useQuery<{ tags: TagItem[] }>({
    queryKey: ["contact-tags", activeConv?.contactId],
    enabled: Boolean(activeConv?.contactId),
    queryFn: async () => {
      const res = await fetch(`/api/internal/contacts/${activeConv!.contactId}/tags`);
      if (!res.ok) throw new Error("Failed to load contact tags");
      return res.json();
    },
  });

  const { data: templatesData } = useQuery<{ templates: TemplateItem[] }>({
    queryKey: ["templates"],
    enabled: showTemplates,
    queryFn: async () => {
      const res = await fetch("/api/internal/templates");
      if (!res.ok) throw new Error("Failed to load templates");
      return res.json();
    },
  });

  const slashQuery = extractSlashQuery(draft);
  const quickRepliesOpen = canSend && (showQuickReplies || slashQuery !== null);

  const { data: quickRepliesData } = useQuery<{ quickReplies: QuickReplyItem[] }>({
    queryKey: ["quick-replies"],
    enabled: quickRepliesOpen || showQuickReplyManager,
    queryFn: async () => {
      const res = await fetch("/api/internal/quick-replies");
      if (!res.ok) throw new Error("Failed to load quick replies");
      return res.json();
    },
  });

  const filteredQuickReplies = filterQuickReplies(
    quickRepliesData?.quickReplies ?? [],
    slashQuery ?? "",
  );

  function handleInsertQuickReply(item: QuickReplyItem) {
    if (!item.contentText) return;
    const interpolated = renderQuickReply(item.contentText, {
      contactName: activeConv?.contactName,
      contactPhone: activeConv?.contactPhone,
      contactEmail: activeConv?.contactEmail,
    });
    setDraft(interpolated);
    setShowQuickReplies(false);
    setQuickReplyIndex(0);
  }

  const sendMutation = useMutation({
    mutationFn: async (payload: {
      conversationId: string;
      type: "text" | "template";
      text?: string;
      templateName?: string;
      templateLanguage?: string;
    }) => {
      const res = await fetch("/api/internal/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to send message");
      }
      return res.json();
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["messages", payload.conversationId] });
      const prev = queryClient.getQueryData<{ messages: MessageItem[]; nextCursor: string | null }>(
        ["messages", payload.conversationId],
      );
      const optimistic: MessageItem = {
        id: `temp-${Date.now()}`,
        direction: "outbound",
        contentType: payload.type,
        contentText: payload.text ?? `[template: ${payload.templateName}]`,
        mediaUrl: null,
        templateName: payload.templateName ?? null,
        status: "queued",
        errorTitle: null,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData<{ messages: MessageItem[]; nextCursor: string | null }>(
        ["messages", payload.conversationId],
        {
          messages: [...(prev?.messages ?? []), optimistic],
          nextCursor: prev?.nextCursor ?? null,
        },
      );
      return { prev, conversationId: payload.conversationId };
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

  const loadOlderMutation = useMutation({
    mutationFn: async ({ conversationId, cursor }: { conversationId: string; cursor: string }) => {
      const res = await fetch(
        `/api/internal/conversations/${conversationId}/messages?cursor=${encodeURIComponent(cursor)}`,
      );
      if (!res.ok) throw new Error("Failed to load earlier messages");
      return res.json() as Promise<{ messages: MessageItem[]; nextCursor: string | null }>;
    },
    onSuccess: (older, vars) => {
      queryClient.setQueryData<{ messages: MessageItem[]; nextCursor: string | null }>(
        ["messages", vars.conversationId],
        (prev) => ({
          messages: [...older.messages, ...(prev?.messages ?? [])],
          nextCursor: older.nextCursor,
        }),
      );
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

  const updateConvMutation = useMutation({
    mutationFn: async ({
      conversationId,
      status,
      assignedToUserId,
      markRead,
    }: {
      conversationId: string;
      status?: string;
      assignedToUserId?: string | null;
      markRead?: boolean;
    }) => {
      const res = await fetch(`/api/internal/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, assignedToUserId, markRead }),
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

  const tagMutation = useMutation({
    mutationFn: async ({
      contactId,
      tagId,
      action,
    }: {
      contactId: string;
      tagId: string;
      action: "add" | "remove";
    }) => {
      const res =
        action === "add"
          ? await fetch(`/api/internal/contacts/${contactId}/tags`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ tagId }),
            })
          : await fetch(
              `/api/internal/contacts/${contactId}/tags?tagId=${encodeURIComponent(tagId)}`,
              { method: "DELETE" },
            );
      if (!res.ok) throw new Error("Failed to update tag");
      return res.json();
    },
    onSuccess: (_d, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["contact-tags", vars.contactId] });
    },
  });

  function handleSelectConversation(conv: ConversationItem) {
    setSelectedId(conv.id);
    setShowTemplates(false);
    if (conv.unreadCount > 0) {
      updateConvMutation.mutate({ conversationId: conv.id, markRead: true });
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !draft.trim() || !canSend) return;
    const text = draft.trim();
    setDraft("");
    sendMutation.mutate({ conversationId: activeConv.id, type: "text", text });
  }

  const assignedTags = contactTagsData?.tags ?? [];
  const availableTags = (allTagsData?.tags ?? []).filter(
    (t) => !assignedTags.some((at) => at.id === t.id),
  );

  return (
    <div className="glass-panel flex h-[calc(100vh-4.5rem)] overflow-hidden rounded-2xl">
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
              className="w-full rounded-lg border border-zinc-200 bg-transparent py-1.5 pr-2.5 pl-8 text-xs transition outline-none focus:border-emerald-600 dark:border-zinc-700"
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
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800/60"
                />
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
                        <span className="rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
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
            <p className="text-xs text-zinc-500">
              Pick a thread on the left or start one from Contacts.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 bg-white px-4 py-3 dark:border-zinc-800/80 dark:bg-zinc-900/50">
              <div>
                <p className="text-sm font-semibold">
                  {activeConv.contactName || activeConv.contactPhone}
                </p>
                <p className="text-xs text-zinc-500 tabular-nums">
                  {activeConv.contactPhone} · {activeConv.channelName}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={activeConv.assignedToUserId ?? ""}
                  disabled={!canSend}
                  onChange={(e) =>
                    updateConvMutation.mutate({
                      conversationId: activeConv.id,
                      assignedToUserId: e.target.value || null,
                    })
                  }
                  aria-label="Assign agent"
                  className="rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
                >
                  <option value="">Unassigned</option>
                  {(membersData?.members ?? []).map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <select
                  value={activeConv.status}
                  disabled={!canSend}
                  onChange={(e) =>
                    updateConvMutation.mutate({
                      conversationId: activeConv.id,
                      status: e.target.value,
                    })
                  }
                  aria-label="Conversation status"
                  className="rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs capitalize outline-none focus:border-emerald-600 dark:border-zinc-700"
                >
                  <option value="open">Open</option>
                  <option value="pending">Pending</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {msgData?.nextCursor && (
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    disabled={loadOlderMutation.isPending}
                    onClick={() =>
                      loadOlderMutation.mutate({
                        conversationId: activeConv.id,
                        cursor: msgData.nextCursor!,
                      })
                    }
                    className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  >
                    {loadOlderMutation.isPending ? "Loading..." : "Load earlier messages"}
                  </button>
                </div>
              )}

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
                      {msg.mediaUrl && msg.contentType === "image" && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={msg.mediaUrl}
                          alt="WhatsApp image"
                          className="mb-1.5 max-h-60 rounded-lg object-cover"
                        />
                      )}
                      {msg.mediaUrl && msg.contentType === "audio" && (
                        <audio controls src={msg.mediaUrl} className="mb-1.5 max-w-full" />
                      )}
                      {msg.mediaUrl &&
                        msg.contentType !== "image" &&
                        msg.contentType !== "audio" && (
                          <a
                            href={msg.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mb-1.5 inline-flex items-center gap-1.5 text-xs underline"
                          >
                            <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Download {msg.contentType}
                          </a>
                        )}
                      {(msg.contentText || !msg.mediaUrl) && (
                        <p className="whitespace-pre-wrap">
                          {msg.contentText ??
                            (msg.templateName
                              ? `[template: ${msg.templateName}]`
                              : `[${msg.contentType}]`)}
                        </p>
                      )}
                      {msg.status === "failed" && msg.errorTitle && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-red-100">
                          <AlertCircle className="h-3 w-3" strokeWidth={1.5} />
                          {msg.errorTitle}
                        </p>
                      )}
                      <div className="mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums opacity-75">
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
                          ) : msg.status === "failed" ? (
                            <AlertCircle className="h-3 w-3 text-red-200" strokeWidth={1.5} />
                          ) : (
                            <Check className="h-3 w-3" strokeWidth={1.5} />
                          ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {showTemplates && canSend && (
              <div className="max-h-44 overflow-y-auto border-t border-zinc-200/80 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold">Approved Templates</p>
                  <button
                    type="button"
                    onClick={() => setShowTemplates(false)}
                    className="text-xs text-zinc-400 hover:text-zinc-700"
                  >
                    Close
                  </button>
                </div>
                {(templatesData?.templates ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-500">
                    No templates yet. Sync templates from Broadcasts.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(templatesData?.templates ?? []).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => {
                          sendMutation.mutate({
                            conversationId: activeConv.id,
                            type: "template",
                            templateName: tpl.name,
                            templateLanguage: tpl.language,
                          });
                          setShowTemplates(false);
                        }}
                        className="rounded-lg border border-zinc-200 p-2 text-left text-xs transition hover:border-emerald-500 dark:border-zinc-700"
                      >
                        <p className="font-medium">
                          {tpl.name} ({tpl.language})
                        </p>
                        <p className="mt-0.5 truncate text-zinc-500">{tpl.bodyText}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {quickRepliesOpen && (
              <QuickReplyPopover
                items={filteredQuickReplies}
                highlightedIndex={
                  filteredQuickReplies.length > 0
                    ? Math.min(quickReplyIndex, filteredQuickReplies.length - 1)
                    : 0
                }
                onSelect={handleInsertQuickReply}
                onClose={() => {
                  setShowQuickReplies(false);
                  if (slashQuery !== null) setDraft("");
                }}
                onOpenManager={() => setShowQuickReplyManager(true)}
              />
            )}

            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 border-t border-zinc-200/80 bg-white p-3 dark:border-zinc-800/80 dark:bg-zinc-900/50"
            >
              {canSend && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickReplies((v) => !v);
                      setShowTemplates(false);
                      setQuickReplyIndex(0);
                    }}
                    title="Quick replies (/)"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Zap className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                    Quick
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTemplates((v) => !v);
                      setShowQuickReplies(false);
                    }}
                    title="Send template"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <FileText className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                    Templates
                  </button>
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
                </>
              )}
              <input
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setQuickReplyIndex(0);
                }}
                onKeyDown={(e) => {
                  if (!quickRepliesOpen || filteredQuickReplies.length === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setQuickReplyIndex((i) => (i + 1) % filteredQuickReplies.length);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setQuickReplyIndex(
                      (i) => (i - 1 + filteredQuickReplies.length) % filteredQuickReplies.length,
                    );
                  } else if (e.key === "Enter" && slashQuery !== null) {
                    e.preventDefault();
                    const chosen =
                      filteredQuickReplies[
                        Math.min(quickReplyIndex, filteredQuickReplies.length - 1)
                      ];
                    if (chosen) handleInsertQuickReply(chosen);
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setShowQuickReplies(false);
                    if (slashQuery !== null) setDraft("");
                  }
                }}
                disabled={!canSend}
                placeholder={
                  canSend
                    ? "Reply on WhatsApp or type / for quick replies..."
                    : "Read-only viewer role"
                }
                className="flex-1 rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm transition outline-none focus:border-emerald-600 dark:border-zinc-700"
              />
              <button
                type="submit"
                disabled={!canSend || !draft.trim() || sendMutation.isPending}
                className="clay-pill inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" strokeWidth={1.5} />
                Send
              </button>
            </form>
          </>
        )}
      </div>

      {/* Pane 3: Contact, Tags & Notes Sidebar */}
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
              <dd className="font-mono tabular-nums">{activeConv.contactPhone || "—"}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Email</dt>
              <dd>{activeConv.contactEmail || "—"}</dd>
            </div>
          </dl>

          {/* Contact Tags */}
          <div className="mt-5 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
              <Tag className="h-3.5 w-3.5" strokeWidth={1.5} />
              Tags
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {assignedTags.map((t) => (
                <span
                  key={t.id}
                  className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                  {t.name}
                  {canSend && (
                    <button
                      type="button"
                      onClick={() =>
                        tagMutation.mutate({
                          contactId: activeConv.contactId,
                          tagId: t.id,
                          action: "remove",
                        })
                      }
                      aria-label={`Remove ${t.name}`}
                      className="text-zinc-400 hover:text-zinc-700"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            {canSend && availableTags.length > 0 && (
              <select
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  tagMutation.mutate({
                    contactId: activeConv.contactId,
                    tagId: e.target.value,
                    action: "add",
                  });
                }}
                className="mt-2 w-full rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs dark:border-zinc-700"
              >
                <option value="">+ Assign tag...</option>
                {availableTags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="mt-5 flex flex-1 flex-col border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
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
                  className="w-full rounded-lg border border-zinc-200 bg-transparent p-2 text-xs transition outline-none focus:border-emerald-600 dark:border-zinc-700"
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
      {showQuickReplyManager && (
        <QuickReplyManagerModal
          items={quickRepliesData?.quickReplies ?? []}
          onClose={() => setShowQuickReplyManager(false)}
        />
      )}
    </div>
  );
}
