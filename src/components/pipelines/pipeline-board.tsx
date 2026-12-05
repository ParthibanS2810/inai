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
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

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

interface DealItem {
  id: string;
  pipelineId: string;
  stageId: string;
  title: string;
  value: string;
  currency: string;
  status: string;
  contactName: string | null;
  contactPhone: string | null;
}

function DealCard({ deal, isOverlay = false }: { deal: DealItem; isOverlay?: boolean }) {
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
      className={`cursor-grab rounded-lg border border-zinc-200 bg-white p-3 shadow-xs transition active:cursor-grabbing dark:border-zinc-800 dark:bg-zinc-950 ${
        isDragging ? "opacity-40" : ""
      }`}
    >
      <p className="text-sm font-medium">{deal.title}</p>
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
  deals,
}: {
  stage: StageItem;
  deals: DealItem[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const totalValue = deals.reduce((sum, d) => sum + Number(d.value), 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 shrink-0 flex-col rounded-xl border p-3 transition ${
        isOver
          ? "border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20"
          : "border-zinc-200 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40"
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: stage.color }}
          />
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">{stage.name}</h3>
        </div>
        <span className="tabular-nums text-[11px] text-zinc-500">
          {deals.length} · ${totalValue.toLocaleString()}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5">
        {deals.map((deal) => (
          <DealCard key={deal.id} deal={deal} />
        ))}
      </div>
    </div>
  );
}

export function PipelineBoard({ canEdit }: { canEdit: boolean }) {
  const queryClient = useQueryClient();
  const [activeDeal, setActiveDeal] = useState<DealItem | null>(null);
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("0");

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

  const activePipeline = pipelineData?.pipelines[0] ?? null;
  const stages = useMemo(
    () =>
      (pipelineData?.stages ?? []).filter((s) =>
        activePipeline ? s.pipelineId === activePipeline.id : false,
      ),
    [pipelineData?.stages, activePipeline],
  );

  const { data: dealsData } = useQuery<{ deals: DealItem[] }>({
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
      const prev = queryClient.getQueryData<{ deals: DealItem[] }>(["deals", activePipeline?.id]);
      if (prev) {
        queryClient.setQueryData<{ deals: DealItem[] }>(["deals", activePipeline?.id], {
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
        }),
      });
      if (!res.ok) throw new Error("Failed to create deal");
      return res.json();
    },
    onSuccess: () => {
      setTitle("");
      setValue("0");
      void queryClient.invalidateQueries({ queryKey: ["deals", activePipeline?.id] });
      toast.success("Deal created");
    },
  });

  const dealsByStage = useMemo(() => {
    const map = new Map<string, DealItem[]>();
    for (const s of stages) map.set(s.id, []);
    for (const d of dealsData?.deals ?? []) {
      const arr = map.get(d.stageId);
      if (arr) arr.push(d);
    }
    return map;
  }, [stages, dealsData?.deals]);

  function handleDragStart(event: DragStartEvent) {
    const deal = event.active.data.current?.deal as DealItem | undefined;
    if (deal) setActiveDeal(deal);
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDeal(null);
    if (!canEdit || !event.over) return;
    const dealId = String(event.active.id);
    const targetStageId = String(event.over.id);
    const existing = (dealsData?.deals ?? []).find((d) => d.id === dealId);
    if (!existing || existing.stageId === targetStageId) return;
    moveDealMutation.mutate({ dealId, stageId: targetStageId });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {activePipeline?.name ?? "Sales Pipeline"}
          </h1>
          <p className="text-sm text-zinc-500">
            Drag deals across stages to track WhatsApp conversions.
          </p>
        </div>

        {canEdit && stages.length > 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              createDealMutation.mutate();
            }}
            className="flex items-center gap-2"
          >
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New deal title..."
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <input
              type="number"
              min="0"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Value"
              className="w-24 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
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
      </div>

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
              deals={dealsByStage.get(stage.id) ?? []}
            />
          ))}
        </div>

        <DragOverlay>
          {activeDeal ? <DealCard deal={activeDeal} isOverlay /> : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
