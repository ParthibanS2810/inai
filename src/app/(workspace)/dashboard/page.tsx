import { ArrowUpRight, MessageSquare, Radio, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { getDashboardMetrics } from "@/lib/dashboard/metrics";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function DashboardPage() {
  const ctx = await requireWorkspaceRole("viewer");
  const metrics = await getDashboardMetrics(ctx.workspaceId);

  const kpis = [
    {
      label: "Open conversations",
      value: metrics.openConversations.toLocaleString(),
      sub: `${metrics.unreadMessages.toLocaleString()} unread`,
      icon: MessageSquare,
    },
    {
      label: "Total contacts",
      value: metrics.totalContacts.toLocaleString(),
      sub: "Deduplicated by phone & BSUID",
      icon: Users,
    },
    {
      label: "Open pipeline value",
      value: `$${metrics.openPipelineValue.toLocaleString()}`,
      sub: `$${metrics.wonRevenue.toLocaleString()} won`,
      icon: Wallet,
    },
    {
      label: "Messages (7d)",
      value: metrics.messagesLast7Days.toLocaleString(),
      sub: `${metrics.connectedChannels} active channel${metrics.connectedChannels === 1 ? "" : "s"}`,
      icon: Radio,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            {ctx.workspaceName}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Workspace overview · <span className="capitalize">{ctx.role}</span> access
          </p>
        </div>

        <Link
          href="/inbox"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98]"
        >
          Open Shared Inbox
          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
        </Link>
      </div>

      {/* 4-column compact KPI strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(({ label, value, sub, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-zinc-200/80 bg-white p-5 transition hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:hover:border-zinc-700"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</p>
              <Icon className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
            </div>
            <p className="tabular-nums mt-2.5 text-2xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              {value}
            </p>
            <p className="tabular-nums mt-1 text-xs text-zinc-500">{sub}</p>
          </div>
        ))}
      </div>

      {/* Asymmetric 2-column split */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 lg:col-span-2 dark:border-zinc-800/80 dark:bg-zinc-900/50">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Recent conversations</h2>
            <Link
              href="/inbox"
              className="text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
            >
              View all
            </Link>
          </div>

          {metrics.recentConversations.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800">
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                No conversations yet
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Connect a WhatsApp channel in Settings to receive inbound messages.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {metrics.recentConversations.map((c) => (
                <Link
                  key={c.id}
                  href="/inbox"
                  className="flex items-center justify-between gap-4 py-3 transition hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                      {(c.contactName || c.contactPhone || "?").slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {c.contactName || c.contactPhone}
                      </p>
                      <p className="truncate text-xs text-zinc-500">
                        {c.lastMessageText ?? "No messages"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {c.unreadCount > 0 && (
                      <span className="tabular-nums rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        {c.unreadCount}
                      </span>
                    )}
                    <span className="rounded-md border border-zinc-200 px-2 py-0.5 text-[11px] text-zinc-600 capitalize dark:border-zinc-700 dark:text-zinc-400">
                      {c.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-900/50">
          <h2 className="text-sm font-semibold">Quick setup</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Configure your workspace channels, automation, and developer keys.
          </p>

          <div className="mt-4 space-y-2">
            {[
              { href: "/settings", title: "WhatsApp Channels", desc: "Connect Cloud API numbers" },
              { href: "/workflows", title: "Workflows", desc: "Automate replies & handoffs" },
              { href: "/broadcasts", title: "Broadcasts", desc: "Send approved templates" },
              { href: "/ai", title: "AI Copilot", desc: "Configure LLM & knowledge base" },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between rounded-lg border border-zinc-200/70 px-3 py-2.5 transition hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/40"
              >
                <div>
                  <p className="text-xs font-medium">{item.title}</p>
                  <p className="text-[11px] text-zinc-500">{item.desc}</p>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
