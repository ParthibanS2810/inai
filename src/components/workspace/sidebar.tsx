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
            <InaiLogo size={28} subtitle={workspaceName} />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1 text-zinc-500 hover:bg-zinc-200/60 md:hidden dark:hover:bg-zinc-800"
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
                      "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors duration-150",
                      active
                        ? "bg-zinc-900/5 text-zinc-950 ring-1 ring-zinc-900/10 dark:bg-white/10 dark:text-zinc-50 dark:ring-white/10"
                        : "text-zinc-600 hover:bg-zinc-900/[0.04] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.05] dark:hover:text-zinc-100",
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-emerald-600 dark:text-emerald-400" : "text-zinc-400",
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

      <div className="space-y-2 border-t border-zinc-200/80 pt-3.5 dark:border-zinc-800/80">
        <div className="flex items-center justify-between px-2">
          <span className="truncate text-xs text-zinc-500 dark:text-zinc-400">{userEmail}</span>
          <span className="ml-2 shrink-0 rounded bg-zinc-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-700 capitalize dark:bg-zinc-800 dark:text-zinc-300">
            {role}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium text-zinc-600 transition hover:bg-zinc-200/60 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-zinc-200/80 bg-white px-4 py-2.5 md:hidden dark:border-zinc-800 dark:bg-zinc-950">
        <Link href="/dashboard">
          <InaiLogo size={24} />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* Mobile slide-over */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="w-64 bg-zinc-50 p-4 dark:bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-zinc-200/80 bg-zinc-50/80 p-4 md:block dark:border-zinc-800/80 dark:bg-zinc-950">
        {navContent}
      </aside>
    </>
  );
}
