"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: string;
}

interface InvitationRow {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
}

export function TeamPanel({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "agent" | "viewer">("agent");
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);

  const { data } = useQuery<{ members: MemberRow[]; invitations: InvitationRow[] }>({
    queryKey: ["workspace-members"],
    queryFn: async () => {
      const res = await fetch("/api/internal/members");
      if (!res.ok) throw new Error("Failed to load team");
      return res.json();
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create invite");
      return json as { inviteUrl: string };
    },
    onSuccess: (res) => {
      setEmail("");
      setLastInviteUrl(res.inviteUrl);
      void queryClient.invalidateQueries({ queryKey: ["workspace-members"] });
      toast.success("Invitation created");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Invite failed");
    },
  });

  const roleMutation = useMutation({
    mutationFn: async ({ memberId, newRole }: { memberId: string; newRole: string }) => {
      const res = await fetch("/api/internal/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId, role: newRole }),
      });
      if (!res.ok) throw new Error("Failed to update role");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["workspace-members"] });
      toast.success("Role updated");
    },
  });

  const members = data?.members ?? [];
  const invitations = data?.invitations ?? [];

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Team Members & Invitations</h2>

      {lastInviteUrl && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-50/70 p-3 text-xs dark:bg-emerald-950/30">
          <code className="truncate font-mono text-emerald-900 dark:text-emerald-200">
            {lastInviteUrl}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(lastInviteUrl);
              toast.success("Invite link copied");
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white"
          >
            <Copy className="h-3 w-3" strokeWidth={1.5} />
            Copy
          </button>
        </div>
      )}

      {canManage && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            inviteMutation.mutate();
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@company.com"
            className="flex-1 rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "admin" | "agent" | "viewer")}
            className="rounded-xl border border-zinc-200 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
          >
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            disabled={inviteMutation.isPending}
            className="clay-pill inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" strokeWidth={1.5} />
            Invite
          </button>
        </form>
      )}

      <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between p-3 text-sm">
            <div>
              <p className="font-medium">{m.name}</p>
              <p className="text-xs text-zinc-500">{m.email}</p>
            </div>
            {canManage && m.role !== "owner" ? (
              <select
                value={m.role}
                onChange={(e) =>
                  roleMutation.mutate({ memberId: m.id, newRole: e.target.value })
                }
                className="rounded-lg border border-zinc-200 bg-transparent px-2 py-1 text-xs capitalize dark:border-zinc-700"
              >
                <option value="admin">Admin</option>
                <option value="agent">Agent</option>
                <option value="viewer">Viewer</option>
              </select>
            ) : (
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs capitalize dark:bg-zinc-800">
                {m.role}
              </span>
            )}
          </div>
        ))}
      </div>

      {invitations.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-zinc-500">Pending invitations</p>
          <div className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between p-2.5 text-xs">
                <span>{inv.email}</span>
                <span className="text-zinc-500 capitalize">{inv.role} · pending</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
