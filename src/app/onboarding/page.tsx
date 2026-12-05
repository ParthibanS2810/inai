"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { InaiLogo } from "@/components/brand/inai-logo";
import { organization } from "@/lib/auth-client";

export default function OnboardingPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const slugBase = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const slug = `${slugBase || "workspace"}-${Math.random().toString(36).slice(2, 6)}`;

      const { error } = await organization.create({ name: name.trim(), slug });
      if (error) {
        toast.error(error.message ?? "Could not create workspace");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 p-6 dark:bg-zinc-950">
      <div className="animate-inai-enter w-full max-w-sm space-y-6 rounded-2xl border border-zinc-200/80 bg-white p-7 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="space-y-3">
          <InaiLogo size={32} />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Create a workspace</h1>
            <p className="mt-0.5 text-xs text-zinc-500">
              Workspaces hold your WhatsApp channels, contacts, and team members
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="space-y-4">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sales & Support"
            className="w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15 dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700 active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? "Creating..." : "Create workspace"}
          </button>
        </form>
      </div>
    </main>
  );
}
