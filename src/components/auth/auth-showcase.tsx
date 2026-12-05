import { CheckCheck, Layers, MessageSquare, ShieldCheck, Sparkles, Zap } from "lucide-react";

/**
 * Floating 3D-layered clay + glass product showcase for auth screens.
 */
export function AuthShowcase() {
  return (
    <div className="relative hidden flex-col justify-between overflow-hidden rounded-3xl border border-white/60 bg-gradient-to-br from-emerald-950 via-zinc-950 to-slate-950 p-10 text-white shadow-2xl lg:flex">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl"
      />

      <div className="relative z-10 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
          Self-hosted & multi-workspace
        </span>
        <h2 className="pt-2 text-2xl font-semibold tracking-tight">
          Connect every WhatsApp conversation in one place
        </h2>
        <p className="max-w-md text-sm text-zinc-400">
          Durable BullMQ queues, multiplexed SSE realtime updates, Kanban deal pipelines, and
          bring-your-own-key AI drafting.
        </p>
      </div>

      {/* 3D floating preview stack */}
      <div className="animate-inai-float relative z-10 my-8 space-y-3 [perspective:1000px]">
        <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-xl shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                <MessageSquare className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <p className="text-xs font-semibold">Ananya Krishnan</p>
                <p className="text-[11px] text-zinc-400">+91 98765 43210 · Support Line</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Live SSE
            </span>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            <div className="w-fit rounded-xl bg-white/10 px-3 py-2 text-zinc-200">
              Hi, can we upgrade to the multi-number plan?
            </div>
            <div className="ml-auto flex w-fit items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-white shadow-lg">
              <span>Yes — your workspace supports unlimited channels.</span>
              <CheckCheck className="h-3.5 w-3.5 opacity-80" strokeWidth={1.5} />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { icon: Zap, label: "BullMQ Queues", val: "5 workers" },
            { icon: Layers, label: "Pipelines", val: "$48,200" },
            { icon: Sparkles, label: "AI Copilot", val: "BYOK RAG" },
          ].map(({ icon: Icon, label, val }) => (
            <div
              key={label}
              className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-md"
            >
              <Icon className="h-4 w-4 text-emerald-400" strokeWidth={1.5} />
              <p className="mt-2 text-xs font-semibold">{val}</p>
              <p className="text-[10px] text-zinc-400">{label}</p>
            </div>
          ))}
        </div>
      </div>

      <p className="relative z-10 text-xs text-zinc-500">
        Inai (இணை) · Built for speed and data sovereignty
      </p>
    </div>
  );
}
