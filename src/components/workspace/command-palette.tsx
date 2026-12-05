"use client";

import {
  Bot,
  Kanban,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Search,
  Settings,
  Users,
  Workflow,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const ROUTES = [
  { href: "/dashboard", label: "Dashboard", hint: "Overview & metrics", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", hint: "Shared WhatsApp conversations", icon: MessageSquare },
  { href: "/contacts", label: "Contacts", hint: "CRM directory & notes", icon: Users },
  { href: "/pipelines", label: "Pipelines", hint: "Kanban deal boards", icon: Kanban },
  { href: "/broadcasts", label: "Broadcasts", hint: "Template campaigns", icon: Megaphone },
  { href: "/workflows", label: "Workflows", hint: "Visual automation builder", icon: Workflow },
  { href: "/ai", label: "AI Copilot", hint: "LLM & Knowledge Base", icon: Bot },
  { href: "/settings", label: "Settings", hint: "Channels & API keys", icon: Settings },
];

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filtered = ROUTES.filter(
    (r) =>
      r.label.toLowerCase().includes(query.toLowerCase()) ||
      r.hint.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between rounded-lg border border-zinc-200/80 bg-white px-2.5 py-1.5 text-xs text-zinc-500 transition hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100"
      >
        <span className="inline-flex items-center gap-2">
          <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
          Jump to...
        </span>
        <kbd className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[14vh] backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="animate-inai-enter w-full max-w-md overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
              <Search className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages..."
                className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-400"
              />
            </div>

            <div className="max-h-72 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-zinc-500">No matching routes.</p>
              ) : (
                filtered.map(({ href, label, hint, icon: Icon }) => (
                  <button
                    key={href}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setQuery("");
                      router.push(href);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-zinc-500" strokeWidth={1.5} />
                      <span className="font-medium">{label}</span>
                    </span>
                    <span className="text-xs text-zinc-400">{hint}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
