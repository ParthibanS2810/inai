"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Plus, Search, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

interface ContactItem {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string | null;
  createdAt: string;
}

export function ContactsDirectory({ canEdit }: { canEdit: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [tagName, setTagName] = useState("");

  const { data: tagsData } = useQuery<{
    tags: Array<{ id: string; name: string; color: string }>;
  }>({
    queryKey: ["tags"],
    queryFn: async () => {
      const res = await fetch("/api/internal/tags");
      if (!res.ok) throw new Error("Failed to load tags");
      return res.json();
    },
  });

  const createTagMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tagName }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create tag");
      return json;
    },
    onSuccess: () => {
      setTagName("");
      void queryClient.invalidateQueries({ queryKey: ["tags"] });
      toast.success("Tag created");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not create tag");
    },
  });

  const startChatMutation = useMutation({
    mutationFn: async (contactId: string) => {
      const res = await fetch("/api/internal/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to open conversation");
      return json as { conversation: { id: string } };
    },
    onSuccess: (res) => {
      router.push(`/inbox?c=${res.conversation.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not start chat");
    },
  });

  const deleteContactMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/internal/contacts/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete contact");
      return res.json();
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success("Contact deleted");
    },
  });

  const { data, isLoading } = useQuery<{ contacts: ContactItem[] }>({
    queryKey: ["contacts", search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/internal/contacts?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load contacts");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/internal/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email: email.trim() || null,
          company: company.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create contact");
      return json;
    },
    onSuccess: () => {
      setName("");
      setPhone("");
      setEmail("");
      setCompany("");
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success("Contact created");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not create contact");
    },
  });

  const importVcfMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/internal/contacts/import-vcf", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to import .vcf");
      return json as { totalParsed: number; importedCount: number; skippedCount: number };
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["contacts"] });
      toast.success(
        `Imported ${res.importedCount} contact${res.importedCount === 1 ? "" : "s"} (${res.skippedCount} duplicate${res.skippedCount === 1 ? "" : "s"} skipped)`,
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "VCF import failed");
    },
  });

  const contacts = data?.contacts ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Contacts</h1>
          <p className="mt-0.5 text-xs text-zinc-500">
            Workspace CRM directory deduplicated by phone and BSUID
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".vcf,text/vcard,text/x-vcard"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importVcfMutation.mutate(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importVcfMutation.isPending}
                className="glass-panel inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-emerald-500/40 active:scale-[0.98] disabled:opacity-50 dark:text-zinc-200"
              >
                <Upload className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                {importVcfMutation.isPending ? "Importing..." : "Import .vcf"}
              </button>
            </>
          )}
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-zinc-400"
              strokeWidth={1.5}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts"
              className="w-64 rounded-xl border border-zinc-200 bg-white/80 py-1.5 pr-3 pl-8 text-sm outline-none transition focus:border-emerald-600 dark:border-zinc-800 dark:bg-zinc-900/50"
            />
          </div>
        </div>
      </div>

      {canEdit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="grid gap-3 rounded-xl border border-zinc-200/80 bg-white p-4 sm:grid-cols-5 dark:border-zinc-800/80 dark:bg-zinc-900/50"
        >
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
          />
          <input
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone (+91...)"
            className="rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email (optional)"
            className="rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
          />
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company (optional)"
            className="rounded-lg border border-zinc-200 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700"
          />
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            {createMutation.isPending ? "Adding..." : "Add contact"}
          </button>
        </form>
      )}

      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500">Tags:</span>
          {(tagsData?.tags ?? []).length === 0 ? (
            <span className="text-xs text-zinc-400">None yet</span>
          ) : (
            (tagsData?.tags ?? []).map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white/80 px-2.5 py-0.5 text-xs font-medium dark:border-zinc-700 dark:bg-zinc-900"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: t.color }} />
                {t.name}
              </span>
            ))
          )}
        </div>
        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!tagName.trim()) return;
              createTagMutation.mutate();
            }}
            className="flex items-center gap-2"
          >
            <input
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="New tag..."
              className="w-36 rounded-lg border border-zinc-200 bg-transparent px-2.5 py-1 text-xs outline-none focus:border-emerald-600 dark:border-zinc-700"
            />
            <button
              type="submit"
              disabled={createTagMutation.isPending}
              className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Add tag
            </button>
          </form>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-900/50">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zinc-200/80 bg-zinc-50/70 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Company</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-zinc-500">
                  Loading contacts...
                </td>
              </tr>
            ) : contacts.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-xs text-zinc-500">
                  No contacts found.
                </td>
              </tr>
            ) : (
              contacts.map((c) => (
                <tr key={c.id} className="transition hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        {c.name.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-medium">{c.name}</span>
                    </div>
                  </td>
                  <td className="tabular-nums px-4 py-3 font-mono text-xs">{c.phone}</td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-zinc-500">{c.company ?? "—"}</td>
                  <td className="px-4 py-3 text-right">
                    {canEdit && (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => startChatMutation.mutate(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-zinc-700 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                        >
                          <MessageSquare className="h-3 w-3" strokeWidth={1.5} />
                          Message
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteContactMutation.mutate(c.id)}
                          aria-label={`Delete ${c.name}`}
                          className="rounded-lg p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
