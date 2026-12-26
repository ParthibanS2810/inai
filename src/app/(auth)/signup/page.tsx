"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { InaiLogo } from "@/components/brand/inai-logo";
import { organization, signUp } from "@/lib/auth-client";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const { error: signUpErr } = await signUp.email({ name, email, password });
      if (signUpErr) {
        toast.error(signUpErr.message ?? "Sign up failed");
        return;
      }

      const slugBase = workspaceName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const slug = `${slugBase || "workspace"}-${Math.random().toString(36).slice(2, 6)}`;

      const { error: orgErr } = await organization.create({
        name: workspaceName.trim() || `${name.trim()}'s Workspace`,
        slug,
      });

      if (orgErr) {
        toast.error(orgErr.message ?? "Workspace creation failed");
        router.push("/onboarding");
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
              <h1 className="text-xl font-semibold tracking-tight">Create your workspace</h1>
              <p className="mt-1 text-xs text-zinc-500">
                Set up your team account and connect WhatsApp channels
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="name"
              >
                Full name
              </label>
              <input
                id="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="Karthik Raja"
              />
            </div>

            <div className="space-y-1">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="workspace"
              >
                Workspace name
              </label>
              <input
                id="workspace"
                required
                value={workspaceName}
                onChange={(e) => setWorkspaceName(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="Acme Support"
              />
            </div>

            <div className="space-y-1">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="email"
              >
                Work email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="you@company.com"
              />
            </div>

            <div className="space-y-1">
              <label
                className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                htmlFor="password"
              >
                Password (min 8 chars)
              </label>
              <input
                id="password"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-zinc-200/90 bg-white/70 px-3.5 py-2 text-sm transition outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-zinc-700 dark:bg-zinc-900/60"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="clay-pill w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? "Creating workspace..." : "Get started"}
            </button>
          </form>

          <p className="text-center text-xs text-zinc-500">
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-emerald-600 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      <AuthShowcase />
    </main>
  );
}
