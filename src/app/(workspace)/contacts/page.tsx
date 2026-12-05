import { ContactsDirectory } from "@/components/contacts/contacts-directory";
import { canEditContacts } from "@/lib/rbac";
import { requireWorkspaceRole } from "@/lib/workspace";

export default async function ContactsPage() {
  const ctx = await requireWorkspaceRole("viewer");
  return <ContactsDirectory canEdit={canEditContacts(ctx.role)} />;
}
