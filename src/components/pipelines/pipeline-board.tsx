"use client";

import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderPlus, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { DealDetailModal, type DealRecord } from "@/components/pipelines/deal-detail-modal";
import { PipelineAnalyticsBar } from "@/components/pipelines/pipeline-analytics";
import { computeStageProbability, sortStagesByPosition } from "@/lib/pipelines";

interface PipelineItem {
  id: string;
  name: string;
}

interface StageItem {
  id: string;
  pipelineId: string;
  name: string;
  position: number;
  color: string;
}

interface ContactOption {
  id: string;
  name: string;
  phone: string;
}

const STATUS_BADGE: Record<string, string> = {
  open: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  won: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  lost: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
};

function DealCard({
  deal,
  isOverlay = false,
  onSelect,
}: {
  deal: DealRecord;
  isOverlay?: boolean;
  onSelect?: (deal: DealRecord) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: deal.id,
    data: { deal },
  });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : attributes)}
      {...(isOverlay ? {} : listeners)}
      onClick={() => onSelect?.(deal)}
      className={`clay-card cursor-grab p-3.5 active:cursor-grabbing ${
        isDragging ? "opacity-40" : "hover:-translate-y-0.5"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{deal.title}</p>
        {deal.status !== "open" && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
              STATUS_BADGE[deal.status] ?? STATUS_BADGE.open
            }`}
          >
            {deal.status}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs font-semibold text-emerald-600">
        {deal.currency} {Number(deal.value).toLocaleString()}
      </p>
      {(deal.contactName || deal.contactPhone) && (
        <p className="mt-1.5 truncate text-[11px] text-zinc-500">
          {deal.contactName ?? deal.contactPhone}
        </p>
      )}
    </div>
  );
}

function StageColumn({
  stage,
  probabilityPercent,
  deals,
  onSelectDeal,
}: {
  stage: StageItem;
  probabilityPercent: number;
  deals: DealRecord[];
  onSelectDeal: (deal: DealRecord) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const totalValue = deals.reduce((sum, d) => sum + Number(d.value), 0);

  return (
    <div
      ref={setNodeRef}
      className={`glass-panel flex w-72 shrink-0 flex-col rounded-2xl p-3.5 transition ${
        isOver ? "ring-2 ring-emerald-500/60" : ""
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: stage.color }}
          />
          <h3 className="truncate text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            {stage.name}
          </h3>
          <span className="text-[10px] text-zinc-400">{probabilityPercent}%</span>
        </div>
        <span className="shrink-0 tabular-nums text-[11px] text-zinc-500">
          {deals.length} · ${totalValue.toLocaleString()}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5">
        {deals.map((deal) => (
          <DealCard key={deal.id} deal={deal} onSelect={onSelectDeal} />
        ))}
      </div>
    </div>
  );
}

export function PipelineBoard({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [selectedPipelineId, setSelectedPipelineId] = useState<string | null>(null);
  const [activeDeal, setActiveDeal] = useState<DealRecord | null>(null);
  const [inspectingDeal, setInspectingDeal] = useState<DealRecord | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "won" | "lost">("all");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("0");
  const [contactId, setContactId] = useState("");
  const [newPipelineName, setNewPipelineName] = useState("");
  const [showNewPipeline, setShowNewPipeline] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const { data: pipelineData } = useQuery<{
    pipelines: PipelineItem[];
    stages: StageItem[];
  }>({
    queryKey: ["pipelines"],
    queryFn: async () => {
      const res = await fetch("/api/internal/pipelines");
      if (!res.ok) throw new Error("Failed to load pipelines");
      return res.json();
    },
  });

  const { data: contactsData } = useQuery<{ contacts: ContactOption[] }>({
    queryKey: ["contacts-mini"],
    queryFn: async () => {
      const res = await fetch("/api/internal/contacts");
      if (!res.ok) throw new Error("Failed to load contacts");
      return res.json();
    },
  });

  const pipelinesList = pipelineData?.pipelines ?? [];
  const activePipeline =
    pipelinesList.find((p) => p.id === selectedPipelineId) ?? pipelinesList[0] ?? null;

  const stages = useMemo(
    () =>
      sortStagesByPosition(
        (pipelineData?.stages ?? []).filter((s) =>
          activePipeline ? s.pipelineId === activePipeline.id : false,
        ),
      ),
    [pipelineData?.stages, activePipeline],
  );

  const { data: dealsData } = useQuery<{ deals: DealRecord[] }>({
    queryKey: ["deals", activePipeline?.id],
    enabled: Boolean(activePipeline?.id),
    queryFn: async () => {
      const res = await fetch(`/api/internal/deals?pipelineId=${activePipeline!.id}`);
      if (!res.ok) throw new Error("Failed to load deals");
      return res.json();
    },
  });

  const moveDealMutation = useMutation({
    mutationFn: async ({ dealId, stageId }: { dealId: string; stageId: string }) => {
      const res = await fetch(`/api/internal/deals/${dealId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stageId }),
      });
      if (!res.ok) throw new Error("Failed to move deal");
      return res.json();
    },
    onMutate: async ({ dealId, stageId }) => {
      await queryClient.cancelQueries({ queryKey: ["deals", activePipeline?.id] });
      const prev = queryClient.getQueryData<{ deals: DealRecord[] }>(["deals", activePipeline?.id]);
      if (prev) {
        queryClient.setQueryData<{ deals: DealRecord[] }>(["deals", activePipeline?.id], {
          deals: prev.deals.map((d) => (d.id === dealId ? { ...d, stageId } : d)),
        });
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["deals", activePipeline?.id], ctx.prev);
      }
      toast.error("Could not move deal");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["deals", activePipeline?.id] });
    },
  });

  const createDealMutation = useMutation({
    mutationFn: async () => {
      if (!activePipeline || stages.length === 0) throw new Error("No pipeline ready");
      const res = await fetch("/api/internal/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pipelineId: activePipeline.id,
          stageId: stages[0].id,
          title,
          value: Number(value) || 0,
          contactId: contactId || null,
        }),
      });
      if (!res.ok) throw new Error("Failed to create deal");
      return res.json();
    },
    onSuccess: () => {
      setTitle("");
      setValue("0");
      setContactId("");
      void queryClient.invalidateQueries({ queryKey: ["deals", activePipeline?.id] });
      toast.success("Deal created");
    },
  });

  const createPipelineMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/pipelines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newPipelineName.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to create pipeline");
      return json as { pipeline: PipelineItem };
    },
    onSuccess: (data) => {
      setNewPipelineName("");
      setShowNewPipeline(false);
      setSelectedPipelineId(data.pipeline.id);
      void queryClient.invalidateQueries({ queryKey: ["pipelines"] });
      toast.success("Pipeline created");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const allDeals = useMemo(() => dealsData?.deals ?? [], [dealsData?.deals]);

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDeals.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return [d.title, d.contactName ?? "", d.contactPhone ?? ""].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [allDeals, statusFilter, search]);

  const dealsByStage = useMemo(() => {
    const map = new Map<string, DealRecord[]>();
    for (const s of stages) map.set(s.id, []);
    for (const d of filteredDeals) {
      const arr = map.get(d.stageId);
      if (arr) arr.push(d);
    }
    return map;
  }, [stages, filteredDeals]);

  function handleDragStart(event: DragStartEvent) {
    const deal = event.active.data.current?.deal as DealRecord | undefined;
    if (deal) setActiveDeal(deal);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDeal(null);
    if (!canEdit || !event.over) return;
    const dealId = String(event.active.id);
    const targetStageId = String(event.over.id);
    const existing = allDeals.find((d) => d.id === dealId);
    if (!existing || existing.stageId === targetStageId) return;
    moveDealMutation.mutate({ dealId, stageId: targetStageId });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {activePipeline?.name ?? "Sales Pipeline"}
            </h1>
            <p className="text-sm text-zinc-500">
              Drag deals across stages or click any card to edit, win, or lose.
            </p>
          </div>
          {pipelinesList.length > 1 && (
            <select
              value={activePipeline?.id ?? ""}
              onChange={(e) => setSelectedPipelineId(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-xs font-medium dark:border-zinc-700"
            >
              {pipelinesList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowNewPipeline((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <FolderPlus className="h-3.5 w-3.5 text-emerald-600" />
              New Pipeline
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search deals..."
              className="rounded-lg border border-zinc-200 bg-transparent py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | "open" | "won" | "lost")
            }
            className="rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1.5 text-xs dark:border-zinc-700"
          >
            <option value="all">All statuses</option>
            <option value="open">Open</option>
            <option value="won">Won</option>
            <option value="lost">Lost</option>
          </select>
        </div>
      </div>

      {showNewPipeline && canEdit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newPipelineName.trim()) return;
            createPipelineMutation.mutate();
          }}
          className="glass-panel flex flex-wrap items-center gap-2 rounded-2xl p-3.5"
        >
          <input
            required
            value={newPipelineName}
            onChange={(e) => setNewPipelineName(e.target.value)}
            placeholder="Pipeline name (e.g. Enterprise Renewals)"
            className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={createPipelineMutation.isPending}
            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            Create Pipeline
          </button>
        </form>
      )}

      <PipelineAnalyticsBar stages={stages} deals={allDeals} />

      {canEdit && stages.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            createDealMutation.mutate();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New deal title..."
            className="min-w-48 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
          <input
            type="number"
            min="0"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Value"
            className="w-28 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 text-xs dark:border-zinc-700"
          >
            <option value="">Link contact (optional)</option>
            {(contactsData?.contacts ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.phone})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={createDealMutation.isPending}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add Deal
          </button>
        </form>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="flex gap-4 overflow-x-auto pb-4">
          {stages.map((stage) => (
            <StageColumn
              key={stage.id}
              stage={stage}
              probabilityPercent={Math.round(computeStageProbability(stage.id, stages) * 100)}
              deals={dealsByStage.get(stage.id) ?? []}
              onSelectDeal={setInspectingDeal}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDeal ? <DealCard deal={activeDeal} isOverlay /> : null}
        </DragOverlay>
      </DndContext>

      {inspectingDeal && (
        <DealDetailModal
          deal={inspectingDeal}
          stages={stages}
          contacts={contactsData?.contacts ?? []}
          canEdit={canEdit}
          onClose={() => setInspectingDeal(null)}
        />
      )}
    </div>
  );
}
