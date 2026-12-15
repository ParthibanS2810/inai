"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Settings2, Trash2, X, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { QuickReplyItem } from "@/lib/quick-replies";
import { cn } from "@/lib/utils";

interface QuickReplyPopoverProps {
  items: QuickReplyItem[];
  highlightedIndex: number;
  onSelect: (item: QuickReplyItem) => void;
  onClose: () => void;
  onOpenManager: () => void;
}

export function QuickReplyPopover({
  items,
  highlightedIndex,
  onSelect,
  onClose,
  onOpenManager,
}: QuickReplyPopoverProps) {
  return (
    <div className="max-h-56 overflow-y-auto border-t border-zinc-200/80 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-2 flex items-center justify-between">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Zap className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
          Quick Replies
          <span className="font-normal text-zinc-400">(type / to filter, Enter to insert)</span>
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenManager}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700"
          >
            <Settings2 className="h-3 w-3" strokeWidth={1.5} />
            Manage
          </button>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            Close
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex items-center justify-between rounded-lg border border-dashed border-zinc-200 px-3 py-2 text-xs text-zinc-500 dark:border-zinc-700">
          <span>No matching quick replies.</span>
          <button
            type="button"
            onClick={onOpenManager}
            className="font-medium text-emerald-600 hover:underline"
          >
            + Create one
          </button>
        </div>
      ) : (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item)}
              className={cn(
                "rounded-lg border p-2 text-left text-xs transition",
                idx === highlightedIndex
                  ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
                  : "border-zinc-200 hover:border-emerald-400 dark:border-zinc-700",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{item.title}</span>
                {item.shortcut && (
                  <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    /{item.shortcut}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-zinc-500">{item.contentText}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface QuickReplyManagerModalProps {
  items: QuickReplyItem[];
  onClose: () => void;
}

export function QuickReplyManagerModal({ items, onClose }: QuickReplyManagerModalProps) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [shortcut, setShortcut] = useState("");
  const [category, setCategory] = useState("");
  const [contentText, setContentText] = useState("");

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setShortcut("");
    setCategory("");
    setContentText("");
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: title.trim(),
        shortcut: shortcut.trim() || null,
        category: category.trim() || null,
        contentText: contentText.trim(),
      };
      const url = editingId
        ? `/api/internal/quick-replies/${editingId}`
        : "/api/internal/quick-replies";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to save quick reply");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success(editingId ? "Quick reply updated" : "Quick reply created");
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["quick-replies"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/internal/quick-replies/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? "Failed to delete quick reply");
      }
    },
    onSuccess: () => {
      toast.success("Quick reply deleted");
      void queryClient.invalidateQueries({ queryKey: ["quick-replies"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function startEdit(item: QuickReplyItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setShortcut(item.shortcut ?? "");
    setCategory(item.category ?? "");
    setContentText(item.contentText ?? "");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div>
            <h2 className="text-sm font-semibold">Manage Quick Replies</h2>
            <p className="text-xs text-zinc-500">
              Use <code className="font-mono">{"{{first_name}}"}</code>,{" "}
              <code className="font-mono">{"{{name}}"}</code>,{" "}
              <code className="font-mono">{"{{phone}}"}</code>, or{" "}
              <code className="font-mono">{"{{email}}"}</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-3 rounded-xl border border-zinc-200 p-3.5 dark:border-zinc-800"
          >
            <p className="text-xs font-semibold">
              {editingId ? "Edit Quick Reply" : "New Quick Reply"}
            </p>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Title (e.g. Pricing Overview)"
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value)}
                placeholder="/shortcut (optional)"
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 font-mono text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
              />
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Category (e.g. Sales)"
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
              />
            </div>
            <textarea
              value={contentText}
              onChange={(e) => setContentText(e.target.value)}
              required
              rows={4}
              placeholder="Hi {{first_name}}, thanks for reaching out! ..."
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saveMutation.isPending || !title.trim() || !contentText.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                {editingId ? "Update" : "Create"}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-zinc-500">
              Saved Replies ({items.length})
            </p>
            {items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-400 dark:border-zinc-800">
                No quick replies yet. Create your first one on the left.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-zinc-200 p-2.5 text-xs dark:border-zinc-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium">{item.title}</span>
                        {item.shortcut && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            /{item.shortcut}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          title="Edit"
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(item.id)}
                          title="Delete"
                          className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-zinc-500">{item.contentText}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
