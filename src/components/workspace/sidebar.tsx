"use client";

import {
  Bot,
  Kanban,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Settings,
  Users,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { InaiLogo } from "@/components/brand/inai-logo";
import { signOut } from "@/lib/auth-client";
import type { WorkspaceRole } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { CommandPalette } from "./command-palette";

interface SidebarProps {
  workspaceName: string;
  userEmail: string;
  role: WorkspaceRole;
}

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/inbox", label: "Inbox", icon: MessageSquare },
      { href: "/contacts", label: "Contacts", icon: Users },
      { href: "/pipelines", label: "Pipelines", icon: Kanban },
    ],
  },
  {
    label: "Automation",
    items: [
      { href: "/broadcasts", label: "Broadcasts", icon: Megaphone },
      { href: "/workflows", label: "Workflows", icon: Workflow },
      { href: "/ai", label: "AI Copilot", icon: Bot },
    ],
  },
  {
    label: "System",
    items: [{ href: "/settings", label: "Settings", icon: Settings }],
  },
];

export function WorkspaceSidebar({ workspaceName, userEmail, role }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    await signOut();
    router.push("/login");
    router.refresh();
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/dashboard" className="group">
            <InaiLogo size={30} subtitle={workspaceName} />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-200/60 md:hidden dark:hover:bg-zinc-800"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <CommandPalette />

        <nav className="space-y-5" aria-label="Primary navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-2.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
                {group.label}
              </p>
              {group.items.map(({ href, label, icon: Icon }) => {
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13.5px] font-medium transition-all duration-150",
                      active
                        ? "clay-pill bg-emerald-600 text-white"
                        : "text-zinc-600 hover:bg-white/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-white" : "text-zinc-400",
                      )}
                      strokeWidth={1.5}
                    />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-zinc-200/70 pt-3.5 dark:border-zinc-800/70">
        <div className="flex items-center justify-between rounded-xl bg-white/50 px-2.5 py-2 dark:bg-white/[0.03]">
          <span className="truncate text-xs text-zinc-600 dark:text-zinc-300">{userEmail}</span>
          <span className="ml-2 shrink-0 rounded-md bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 capitalize dark:text-emerald-300">
            {role}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex h-8 w-full items-center gap-2.5 rounded-xl px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-white/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-100"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      <div className="glass-panel flex items-center justify-between px-4 py-2.5 md:hidden">
        <Link href="/dashboard">
          <InaiLogo size={26} />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-xl border border-zinc-200/80 p-1.5 text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="glass-panel w-64 p-4"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}

      <aside className="glass-panel hidden w-64 shrink-0 border-y-0 border-l-0 p-4 md:block">
        {navContent}
      </aside>
    </>
  );
}
