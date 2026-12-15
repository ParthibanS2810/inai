"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, RotateCcw, Trash2, X, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export interface DealRecord {
  id: string;
  pipelineId: string;
  stageId: string;
  title: string;
  value: string;
  currency: string;
  status: string;
  notes: string | null;
  contactId: string | null;
  contactName: string | null;
  contactPhone: string | null;
  closedAt: string | null;
  createdAt: string;
}

interface StageOption {
  id: string;
  name: string;
}

interface ContactOption {
  id: string;
  name: string;
  phone: string;
}

interface DealDetailModalProps {
  deal: DealRecord;
  stages: StageOption[];
  contacts: ContactOption[];
  canEdit: boolean;
  onClose: () => void;
}

export function DealDetailModal({
  deal,
  stages,
  contacts,
  canEdit,
  onClose,
}: DealDetailModalProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(deal.title);
  const [value, setValue] = useState(String(Number(deal.value) || 0));
  const [currency, setCurrency] = useState(deal.currency || "USD");
  const [stageId, setStageId] = useState(deal.stageId);
  const [contactId, setContactId] = useState(deal.contactId ?? "");
  const [notes, setNotes] = useState(deal.notes ?? "");

  const updateMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch(`/api/internal/deals/${deal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to update deal");
      return json;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["deals", deal.pipelineId] });
      toast.success("Deal updated");
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/internal/deals/${deal.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete deal");
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["deals", deal.pipelineId] });
      toast.success("Deal deleted");
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold">Deal Details</h2>
            <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] capitalize dark:bg-zinc-800">
              {deal.status}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate({
              title: title.trim(),
              value: Number(value) || 0,
              currency: currency.trim().toUpperCase() || "USD",
              stageId,
              contactId: contactId || null,
              notes: notes.trim() || null,
            });
          }}
          className="space-y-3.5 p-5 text-xs"
        >
          <div>
            <label className="mb-1 block font-medium text-zinc-500">Deal Title</label>
            <input
              required
              disabled={!canEdit}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="mb-1 block font-medium text-zinc-500">Value</label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={!canEdit}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-zinc-500">Currency</label>
              <input
                maxLength={6}
                disabled={!canEdit}
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm uppercase outline-none focus:border-emerald-600 dark:border-zinc-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block font-medium text-zinc-500">Stage</label>
              <select
                disabled={!canEdit}
                value={stageId}
                onChange={(e) => setStageId(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-xs dark:border-zinc-700"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium text-zinc-500">Linked Contact</label>
              <select
                disabled={!canEdit}
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-xs dark:border-zinc-700"
              >
                <option value="">No contact linked</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium text-zinc-500">Notes</label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Deal context, next steps, objections..."
              className="w-full rounded-lg border border-zinc-200 bg-transparent p-2.5 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
          </div>

          {canEdit && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <div className="flex items-center gap-1.5">
                {deal.status !== "won" && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ status: "won" })}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/10 px-2.5 py-1.5 font-medium text-emerald-700 hover:bg-emerald-600/20 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Won
                  </button>
                )}
                {deal.status !== "lost" && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ status: "lost" })}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600/10 px-2.5 py-1.5 font-medium text-rose-700 hover:bg-rose-600/20 dark:text-rose-300"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Mark Lost
                  </button>
                )}
                {deal.status !== "open" && (
                  <button
                    type="button"
                    disabled={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ status: "open" })}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reopen
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending || !title.trim()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {updateMutation.isPending ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
