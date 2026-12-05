"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { InaiLogo } from "@/components/brand/inai-logo";

export default function JoinInvitationPage() {
  const { invitationId } = useParams<{ invitationId: string }>();
  const router = useRouter();
  const [joining, setJoining] = useState(false);

  async function handleAccept() {
    setJoining(true);
    try {
      const res = await fetch(`/api/internal/invitations/${invitationId}/accept`, {
        method: "POST",
      });
      const json = await res.json();
      if (res.status === 401) {
        toast.info("Please sign in or sign up first, then open this invite link again.");
        router.push("/login");
        return;
      }
      if (!res.ok) {
        toast.error(json.error ?? "Could not accept invitation");
        return;
      }
      toast.success("Joined workspace");
      router.push("/dashboard");
      router.refresh();
    } finally {
      setJoining(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="clay-card w-full max-w-sm space-y-5 p-7 text-center">
        <div className="flex justify-center">
          <InaiLogo size={34} />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Workspace Invitation</h1>
          <p className="text-xs text-zinc-500">
            Accept this invitation to join the team workspace in Inai.
          </p>
        </div>
        <button
          type="button"
          disabled={joining}
          onClick={handleAccept}
          className="clay-pill w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {joining ? "Joining..." : "Accept & Join Workspace"}
        </button>
      </div>
    </main>
  );
}
