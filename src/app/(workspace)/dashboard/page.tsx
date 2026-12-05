import Link from "next/link";
import { getDashboardMetrics } from "@/lib/dashboard/metrics";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function DashboardPage() {
  const ctx = await requireWorkspaceRole("viewer");
  const metrics = await getDashboardMetrics(ctx.workspaceId);

  const cards = [
    { label: "Open Conversations", value: metrics.openConversations.toLocaleString() },
    { label: "Unread Messages", value: metrics.unreadMessages.toLocaleString() },
    { label: "Total Contacts", value: metrics.totalContacts.toLocaleString() },
    { label: "Connected Channels", value: metrics.connectedChannels.toLocaleString() },
    { label: "Open Pipeline Value", value: `$${metrics.openPipelineValue.toLocaleString()}` },
    { label: "Messages (7d)", value: metrics.messagesLast7Days.toLocaleString() },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-zinc-500">
          {ctx.workspaceName} · <span className="capitalize">{ctx.role}</span>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
          >
            <p className="text-xs font-medium text-zinc-500">{card.label}</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent Conversations</h2>
          <Link href="/inbox" className="text-xs font-medium text-emerald-600 hover:underline">
            Open Inbox
          </Link>
        </div>

        {metrics.recentConversations.length === 0 ? (
          <p className="text-sm text-zinc-500">No conversations yet.</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-900">
            {metrics.recentConversations.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.contactName || c.contactPhone}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {c.lastMessageText ?? "No messages"}
                  </p>
                </div>
                <span className="ml-4 shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs capitalize dark:bg-zinc-900">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
