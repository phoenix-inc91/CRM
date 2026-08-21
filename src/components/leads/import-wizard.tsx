"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FIELD_LABELS,
  IMPORT_FIELDS,
  dedupeCandidates,
  detectColumnMapping,
  parseDelimited,
  rowsToCandidates,
  type CandidateLead,
  type ColumnMapping,
  type ParsedTable,
} from "@/lib/csv";
import { LEAD_PRIORITIES, LEAD_STATUSES, STATUS_LABELS } from "@/lib/types";
import { cn } from "@/lib/utils";
import { commitImport, findExistingEmails } from "@/server/actions/import";

type Step = "paste" | "map" | "review" | "done";

const SAMPLE = `name,email,company,title,phone
Ada Lovelace,ada@analytical.io,Analytical Engines,CTO,+1 555 0100
Grace Hopper,grace@navy.mil,US Navy,Rear Admiral,+1 555 0111`;

export function ImportWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("paste");
  const [raw, setRaw] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [table, setTable] = useState<ParsedTable | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [duplicateEmails, setDuplicateEmails] = useState<Set<string>>(new Set());
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [status, setStatus] = useState("new");
  const [priority, setPriority] = useState("medium");
  const [extraTags, setExtraTags] = useState("");
  const [summary, setSummary] = useState<{ inserted: number; skipped: number } | null>(null);
  const [pending, startTransition] = useTransition();

  const candidates = useMemo(
    () => (table ? rowsToCandidates(table.rows, mapping) : []),
    [table, mapping],
  );

  const dedupe = useMemo(
    () => dedupeCandidates(candidates, duplicateEmails),
    [candidates, duplicateEmails],
  );

  function handleParse() {
    const parsed = parseDelimited(raw);
    if (parsed.rows.length === 0) {
      toast.error("Nothing to import — paste some rows or pick a file");
      return;
    }
    setTable(parsed);
    setMapping(detectColumnMapping(parsed.headers, parsed.rows));
    setStep("map");
  }

  async function handleFile(file: File) {
    const text = await file.text();
    setRaw(text);
    setFileName(file.name);
    const parsed = parseDelimited(text);
    setTable(parsed);
    setMapping(detectColumnMapping(parsed.headers, parsed.rows));
    if (parsed.rows.length > 0) setStep("map");
  }

  function goToReview() {
    if (!table) return;
    const rows = rowsToCandidates(table.rows, mapping);
    if (rows.length === 0) {
      toast.error("No usable rows — map at least a name or an email column");
      return;
    }
    const emails = rows.map((row) => row.email).filter((email): email is string => Boolean(email));

    startTransition(async () => {
      const result = await findExistingEmails(emails);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDuplicateEmails(new Set(result.data));
      setStep("review");
    });
  }

  function handleCommit() {
    const rows = skipDuplicates ? dedupe.unique : [...dedupe.unique, ...dedupe.existing];
    if (rows.length === 0) {
      toast.error("Every row was a duplicate — nothing to import");
      return;
    }

    startTransition(async () => {
      const result = await commitImport({
        source_filename: fileName,
        status,
        priority,
        extra_tags: extraTags,
        leads: rows.map(({ rowIndex: _rowIndex, ...lead }) => lead),
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSummary({ inserted: result.data.inserted, skipped: result.data.skipped });
      setStep("done");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <Steps current={step} />

      {step === "paste" ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Paste rows or upload a CSV</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={raw}
              onChange={(event) => setRaw(event.target.value)}
              rows={10}
              placeholder={SAMPLE}
              className="font-mono text-xs"
              data-testid="import-textarea"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={handleParse} disabled={!raw.trim()} data-testid="import-parse">
                Parse rows <ArrowRight />
              </Button>
              <span className="text-sm text-muted-foreground">or</span>
              <Input
                type="file"
                accept=".csv,.tsv,.txt,text/csv"
                className="w-auto cursor-pointer"
                data-testid="import-file"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFile(file);
                }}
              />
              <Button variant="ghost" size="sm" onClick={() => setRaw(SAMPLE)}>
                Use sample data
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Commas, tabs, semicolons and pipes are all detected automatically. Quoted fields are
              handled, and rows without a name or an email are dropped.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {step === "map" && table ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Map the columns</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {table.headerlessFallback ? (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
                No header row detected — the first row is being treated as data.
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {IMPORT_FIELDS.map((field) => (
                <div key={field} className="space-y-1.5">
                  <Label htmlFor={`map-${field}`}>{FIELD_LABELS[field]}</Label>
                  <select
                    id={`map-${field}`}
                    value={mapping[field] ?? ""}
                    onChange={(event) => {
                      const value = event.target.value;
                      setMapping((prev) => {
                        const next = { ...prev };
                        if (value === "") delete next[field];
                        else next[field] = Number(value);
                        return next;
                      });
                    }}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
                  >
                    <option value="">— not imported —</option>
                    {table.headers.map((header, index) => (
                      <option key={`${header}-${index}`} value={index}>
                        {header || `Column ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <PreviewTable table={table} />

            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("paste")}>
                <ArrowLeft /> Back
              </Button>
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  {candidates.length} usable row{candidates.length === 1 ? "" : "s"}
                </span>
                <Button onClick={goToReview} disabled={pending} data-testid="import-review">
                  {pending ? "Checking duplicates…" : "Review"} <ArrowRight />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === "review" ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Review and import</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Badge variant="success">{dedupe.unique.length} new</Badge>
              <Badge variant="warning">{dedupe.existing.length} already in CRM</Badge>
              <Badge variant="secondary">{dedupe.inFile.length} repeated in this file</Badge>
            </div>

            {dedupe.existing.length > 0 ? (
              <label className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(event) => setSkipDuplicates(event.target.checked)}
                  className="size-4"
                />
                Skip the {dedupe.existing.length} lead(s) already in your CRM. Unchecked, they are
                still skipped at the database level but counted in the batch.
              </label>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="import-status">Status for all</Label>
                <select
                  id="import-status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm shadow-sm"
                >
                  {LEAD_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-priority">Priority for all</Label>
                <select
                  id="import-priority"
                  value={priority}
                  onChange={(event) => setPriority(event.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm capitalize shadow-sm"
                >
                  {LEAD_PRIORITIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="import-tags">Tags to add</Label>
                <Input
                  id="import-tags"
                  value={extraTags}
                  onChange={(event) => setExtraTags(event.target.value)}
                  placeholder="linkedin, q3-outreach"
                />
              </div>
            </div>

            <CandidateTable candidates={dedupe.unique.slice(0, 25)} />

            <div className="flex items-center justify-between">
              <Button variant="ghost" onClick={() => setStep("map")}>
                <ArrowLeft /> Back
              </Button>
              <Button onClick={handleCommit} disabled={pending} data-testid="import-commit">
                <Upload />
                {pending
                  ? "Importing…"
                  : `Import ${skipDuplicates ? dedupe.unique.length : dedupe.unique.length + dedupe.existing.length} leads`}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {step === "done" && summary ? (
        <Card>
          <CardContent className="space-y-4 pt-6 text-center">
            <CheckCircle2 className="mx-auto size-10 text-emerald-500" />
            <div>
              <p className="text-lg font-semibold">Imported {summary.inserted} leads</p>
              <p className="text-sm text-muted-foreground">
                {summary.skipped} row{summary.skipped === 1 ? " was" : "s were"} skipped as
                duplicates.
              </p>
            </div>
            <div className="flex justify-center gap-2">
              <Button onClick={() => router.push("/leads")} data-testid="import-view-leads">
                View leads
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setRaw("");
                  setFileName(null);
                  setTable(null);
                  setMapping({});
                  setSummary(null);
                  setStep("paste");
                }}
              >
                Import another list
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

function Steps({ current }: { current: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: "paste", label: "1. Paste" },
    { key: "map", label: "2. Map columns" },
    { key: "review", label: "3. Review" },
    { key: "done", label: "4. Done" },
  ];
  const index = steps.findIndex((step) => step.key === current);

  return (
    <ol className="flex flex-wrap gap-2 text-sm">
      {steps.map((step, i) => (
        <li
          key={step.key}
          className={cn(
            "rounded-full border px-3 py-1",
            i === index
              ? "border-primary bg-primary/10 text-primary"
              : i < index
                ? "border-transparent bg-muted text-muted-foreground"
                : "border-border text-muted-foreground",
          )}
        >
          {step.label}
        </li>
      ))}
    </ol>
  );
}

function PreviewTable({ table }: { table: ParsedTable }) {
  return (
    <div className="rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {table.headers.map((header, index) => (
              <TableHead key={`${header}-${index}`}>{header || `Column ${index + 1}`}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.slice(0, 5).map((row, rowIndex) => (
            <TableRow key={rowIndex}>
              {table.headers.map((_, cellIndex) => (
                <TableCell key={cellIndex} className="max-w-48 truncate text-xs">
                  {row[cellIndex] ?? ""}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function CandidateTable({ candidates }: { candidates: CandidateLead[] }) {
  if (candidates.length === 0) {
    return <p className="text-sm text-muted-foreground">No new leads in this batch.</p>;
  }

  return (
    <div className="rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Phone</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {candidates.map((candidate) => (
            <TableRow key={`${candidate.rowIndex}-${candidate.email ?? candidate.full_name}`}>
              <TableCell className="text-sm">{candidate.full_name}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{candidate.email ?? "—"}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{candidate.company ?? "—"}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{candidate.phone ?? "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
