"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { InaiLogo } from "@/components/brand/inai-logo";
import { signIn } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error } = await signIn.email({ email, password });
      if (error) {
        toast.error(error.message ?? "Sign in failed");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen gap-6 p-4 sm:p-6 lg:grid-cols-2">
      <div className="flex items-center justify-center">
        <div className="clay-card animate-inai-enter w-full max-w-md space-y-6 p-8">
          <div className="space-y-3">
            <InaiLogo size={34} subtitle="WhatsApp Business CRM" />
            <div className="pt-1">
              <h1 className="text-xl font-semibold tracking-tight">Sign in to your workspace</h1>
              <p className="mt-1 text-xs text-zinc-500">
                Access your shared inbox, contacts, and automated workflows
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="email"
              >
                Email address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2.5 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="you@company.com"
              />
            </div>

            <div className="space-y-1.5">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="password"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2.5 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="clay-pill w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-500">
            New to Inai?{" "}
            <Link href="/signup" className="font-medium text-emerald-600 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>

      <AuthShowcase />
    </main>
  );
}
