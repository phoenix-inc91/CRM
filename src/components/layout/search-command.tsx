"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Hit = { id: string; full_name: string; company: string | null; email: string | null };

/** ⌘K palette. Searches name/company/email across the caller's org. */
export function SearchCommand() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    const handle = setTimeout(async () => {
      const supabase = createClient();
      let request = supabase.from("leads").select("id, full_name, company, email").limit(8);
      if (term) {
        const escaped = term.replace(/[%,()]/g, "");
        request = request.or(
          `full_name.ilike.%${escaped}%,company.ilike.%${escaped}%,email.ilike.%${escaped}%`,
        );
      }
      const { data } = await request.order("updated_at", { ascending: false });
      setHits((data as Hit[]) ?? []);
    }, 180);
    return () => clearTimeout(handle);
  }, [query, open]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-xs items-center gap-2 rounded-md border border-input bg-card px-3 text-sm text-muted-foreground shadow-sm transition hover:bg-accent"
      >
        <Search className="size-4" />
        <span>Search leads…</span>
        <kbd className="ml-auto rounded border border-border px-1.5 text-[10px]">⌘K</kbd>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Close search"
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]"
        onClick={() => setOpen(false)}
      />
      <Command
        label="Search leads"
        shouldFilter={false}
        className="fixed left-1/2 top-24 z-50 w-full max-w-lg -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-popover shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-border px-4">
          <Search className="size-4 text-muted-foreground" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="Search by name, company or email…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">
            No leads matched.
          </Command.Empty>
          {hits.map((hit) => (
            <Command.Item
              key={hit.id}
              value={hit.id}
              onSelect={() => {
                setOpen(false);
                startTransition(() => router.push(`/leads/${hit.id}`));
              }}
              className={cn(
                "flex cursor-pointer flex-col rounded-md px-3 py-2 text-sm",
                "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
              )}
            >
              <span className="font-medium">{hit.full_name}</span>
              <span className="text-xs text-muted-foreground">
                {[hit.company, hit.email].filter(Boolean).join(" · ") || "No company on file"}
              </span>
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </>
  );
}
