"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bot,
  Kanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  MessageSquare,
  Settings,
  Users,
  Workflow,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import type { WorkspaceRole } from "@/lib/rbac";

interface SidebarProps {
  workspaceName: string;
  userEmail: string;
  role: WorkspaceRole;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: MessageSquare },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/pipelines", label: "Pipelines", icon: Kanban },
  { href: "/broadcasts", label: "Broadcasts", icon: Megaphone },
  { href: "/workflows", label: "Workflows", icon: Workflow },
  { href: "/ai", label: "AI Copilot", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function WorkspaceSidebar({ workspaceName, userEmail, role }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex w-60 shrink-0 flex-col justify-between border-r border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-semibold tracking-widest text-emerald-600 uppercase">
            Inai · இணை
          </p>
          <p className="mt-1 truncate text-sm font-semibold">{workspaceName}</p>
          <p className="text-xs text-zinc-500 capitalize">{role}</p>
        </div>

        <nav className="space-y-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                    : "text-zinc-600 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        <p className="truncate text-xs text-zinc-500">{userEmail}</p>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
