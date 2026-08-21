"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { LEAD_SOURCES, LEAD_STATUSES, SOURCE_LABELS, STATUS_LABELS } from "@/lib/types";

export function LeadsFilters({ tags }: { tags: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  const [term, setTerm] = useState(params.get("q") ?? "");

  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
    },
    [params, pathname, router],
  );

  // Debounced so typing in the search box does not fire a query per keystroke.
  useEffect(() => {
    const current = params.get("q") ?? "";
    if (term === current) return;
    const handle = setTimeout(() => setParam("q", term), 300);
    return () => clearTimeout(handle);
  }, [term, params, setParam]);

  const hasFilters = ["q", "status", "source", "tag"].some((key) => params.get(key));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-56 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search name, company or email"
          className="pl-9"
          data-testid="leads-search"
        />
      </div>

      <FilterSelect
        label="Status"
        value={params.get("status") ?? ""}
        onChange={(value) => setParam("status", value)}
        options={LEAD_STATUSES.map((status) => ({ value: status, label: STATUS_LABELS[status] }))}
      />
      <FilterSelect
        label="Source"
        value={params.get("source") ?? ""}
        onChange={(value) => setParam("source", value)}
        options={LEAD_SOURCES.map((source) => ({ value: source, label: SOURCE_LABELS[source] }))}
      />
      <FilterSelect
        label="Tag"
        value={params.get("tag") ?? ""}
        onChange={(value) => setParam("tag", value)}
        options={tags.map((tag) => ({ value: tag, label: tag }))}
      />

      {hasFilters ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setTerm("");
            startTransition(() => router.replace(pathname, { scroll: false }));
          }}
        >
          <X /> Clear
        </Button>
      ) : null}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 rounded-md border border-input bg-card px-3 text-sm shadow-sm"
    >
      <option value="">All {label.toLowerCase()}s</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
