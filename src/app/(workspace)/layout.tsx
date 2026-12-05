import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WorkspaceSidebar } from "@/components/workspace/sidebar";
import { getAuth } from "@/lib/auth";
import { getWorkspaceContext } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const ctx = await getWorkspaceContext();

  if (!ctx) {
    const reqHeaders = await headers();
    const session = await getAuth().api.getSession({ headers: reqHeaders });
    if (!session?.user) {
      redirect("/login");
    }
    redirect("/onboarding");
  }

  return (
    <div className="flex min-h-screen">
      <WorkspaceSidebar
        workspaceName={ctx.workspaceName}
        userEmail={ctx.userEmail}
        role={ctx.role}
      />
      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
