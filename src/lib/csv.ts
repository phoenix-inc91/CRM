import type { LeadPriority, LeadStatus } from "@/lib/types";

export type ParsedTable = {
  headers: string[];
  rows: string[][];
  delimiter: string;
  /** True when the first row looked like data rather than column names. */
  headerlessFallback: boolean;
};

/** Fields the importer knows how to fill from a spreadsheet column. */
export const IMPORT_FIELDS = [
  "full_name",
  "first_name",
  "last_name",
  "email",
  "company",
  "job_title",
  "phone",
  "website",
  "location",
  "tags",
  "notes",
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const FIELD_LABELS: Record<ImportField, string> = {
  full_name: "Full name",
  first_name: "First name",
  last_name: "Last name",
  email: "Email",
  company: "Company",
  job_title: "Job title",
  phone: "Phone",
  website: "Website",
  location: "Location",
  tags: "Tags",
  notes: "Notes",
};

/** Header aliases, checked as normalized substrings. Order matters: the first
 *  field whose alias matches a header wins that column. */
const FIELD_ALIASES: Record<ImportField, string[]> = {
  email: ["email", "emailaddress", "mail", "workemail", "e mail"],
  first_name: ["firstname", "givenname", "fname", "first"],
  last_name: ["lastname", "surname", "familyname", "lname", "last"],
  full_name: ["fullname", "name", "contactname", "leadname", "contact"],
  company: ["company", "organisation", "organization", "org", "account", "employer", "businessname"],
  job_title: ["jobtitle", "title", "role", "position", "designation"],
  phone: ["phone", "mobile", "telephone", "tel", "phonenumber", "cell", "contactnumber"],
  website: ["website", "url", "site", "domain", "webpage", "linkedin"],
  location: ["location", "city", "country", "region", "address", "state"],
  tags: ["tags", "labels", "segment", "categories"],
  notes: ["notes", "note", "comment", "comments", "description", "remarks"],
};

const DELIMITERS = [",", "\t", ";", "|"];

/** Fields are claimed in this order. The narrower name fields go first so a
 *  header like "First Name" is not swallowed by full_name's "name" alias. */
const DETECTION_ORDER: ImportField[] = [
  "email",
  "first_name",
  "last_name",
  "full_name",
  "company",
  "job_title",
  "phone",
  "website",
  "location",
  "tags",
  "notes",
];

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Picks the delimiter that yields the most consistent column count. */
export function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  if (sample.length === 0) return ",";

  let best = ",";
  let bestScore = -1;

  for (const delimiter of DELIMITERS) {
    const counts = sample.map((line) => splitLine(line, delimiter).length);
    const max = Math.max(...counts);
    if (max < 2) continue;
    const consistent = counts.filter((c) => c === max).length;
    const score = max * 10 + consistent;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }

  return best;
}

/** RFC4180-ish single line split honouring quotes and "" escapes. */
function splitLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      out.push(field.trim());
      field = "";
    } else {
      field += char;
    }
  }
  out.push(field.trim());
  return out;
}

/**
 * Parses pasted text or a CSV file body into a header + rows table.
 * Handles quoted fields containing the delimiter or newlines.
 */
export function parseDelimited(text: string, delimiterOverride?: string): ParsedTable {
  const clean = text.replace(/^﻿/, "").trim();
  if (!clean) {
    return { headers: [], rows: [], delimiter: ",", headerlessFallback: false };
  }

  const delimiter = delimiterOverride ?? detectDelimiter(clean);
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;

  const pushField = () => {
    record.push(field.trim());
    field = "";
  };
  const pushRecord = () => {
    pushField();
    if (record.some((cell) => cell !== "")) records.push(record);
    record = [];
  };

  for (let i = 0; i < clean.length; i++) {
    const char = clean[i];
    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === "\n") {
      pushRecord();
    } else if (char !== "\r") {
      field += char;
    }
  }
  pushRecord();

  if (records.length === 0) {
    return { headers: [], rows: [], delimiter, headerlessFallback: false };
  }

  const first = records[0];
  const looksLikeHeader = first.some((cell) =>
    Object.values(FIELD_ALIASES).some((aliases) => aliases.includes(normalizeHeader(cell))),
  );

  if (looksLikeHeader) {
    return { headers: first, rows: records.slice(1), delimiter, headerlessFallback: false };
  }

  return {
    headers: first.map((_, i) => `Column ${i + 1}`),
    rows: records,
    delimiter,
    headerlessFallback: true,
  };
}

export type ColumnMapping = Partial<Record<ImportField, number>>;

/**
 * Guesses which column holds which lead field. Falls back to sniffing the
 * data itself when headers are missing or unhelpful (e.g. an "@" column is
 * an email column, a mostly-digits column is a phone column).
 */
export function detectColumnMapping(headers: string[], rows: string[][] = []): ColumnMapping {
  const mapping: ColumnMapping = {};
  const taken = new Set<number>();
  const normalized = headers.map(normalizeHeader);

  // Two passes: every exact header match is claimed before any fuzzy one, so
  // a "First Name" column is never stolen by full_name's "name" alias.
  for (const field of DETECTION_ORDER) {
    const index = normalized.findIndex(
      (h, i) => !taken.has(i) && FIELD_ALIASES[field].includes(h),
    );
    if (index !== -1) {
      mapping[field] = index;
      taken.add(index);
    }
  }

  for (const field of DETECTION_ORDER) {
    if (mapping[field] !== undefined) continue;
    const index = normalized.findIndex(
      (h, i) => !taken.has(i) && h.length > 2 && FIELD_ALIASES[field].some((a) => h.includes(a)),
    );
    if (index !== -1) {
      mapping[field] = index;
      taken.add(index);
    }
  }

  const sample = rows.slice(0, 25);
  const columnValues = (index: number) => sample.map((r) => r[index] ?? "").filter(Boolean);

  if (mapping.email === undefined) {
    for (let i = 0; i < headers.length; i++) {
      if (taken.has(i)) continue;
      const values = columnValues(i);
      if (values.length && values.every((v) => v.includes("@") && v.includes("."))) {
        mapping.email = i;
        taken.add(i);
        break;
      }
    }
  }

  if (mapping.phone === undefined) {
    for (let i = 0; i < headers.length; i++) {
      if (taken.has(i)) continue;
      const values = columnValues(i);
      if (
        values.length &&
        values.every((v) => /^[+()\-\s\d.]{7,}$/.test(v) && (v.match(/\d/g)?.length ?? 0) >= 7)
      ) {
        mapping.phone = i;
        taken.add(i);
        break;
      }
    }
  }

  if (mapping.full_name === undefined && mapping.first_name === undefined) {
    const firstFree = headers.findIndex((_, i) => !taken.has(i));
    if (firstFree !== -1) {
      mapping.full_name = firstFree;
      taken.add(firstFree);
    }
  }

  return mapping;
}

export type CandidateLead = {
  full_name: string;
  email: string | null;
  company: string | null;
  job_title: string | null;
  phone: string | null;
  website: string | null;
  location: string | null;
  tags: string[];
  notes: string | null;
  /** 0-based index of the source row, for error reporting in the UI. */
  rowIndex: number;
};

function cell(row: string[], index: number | undefined): string {
  if (index === undefined) return "";
  return (row[index] ?? "").trim();
}

function orNull(value: string): string | null {
  return value === "" ? null : value;
}

export function normalizeEmail(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim().toLowerCase();
  return trimmed === "" ? null : trimmed;
}

export function parseTags(value: string): string[] {
  return value
    .split(/[,;|]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Applies a column mapping to raw rows, producing lead candidates.
 *  Rows with neither a name nor an email are dropped as junk. */
export function rowsToCandidates(rows: string[][], mapping: ColumnMapping): CandidateLead[] {
  const out: CandidateLead[] = [];

  rows.forEach((row, rowIndex) => {
    const first = cell(row, mapping.first_name);
    const last = cell(row, mapping.last_name);
    const explicit = cell(row, mapping.full_name);
    const fullName = explicit || [first, last].filter(Boolean).join(" ").trim();
    const email = normalizeEmail(cell(row, mapping.email));

    if (!fullName && !email) return;

    out.push({
      full_name: fullName || (email ? email.split("@")[0] : "Unknown"),
      email,
      company: orNull(cell(row, mapping.company)),
      job_title: orNull(cell(row, mapping.job_title)),
      phone: orNull(cell(row, mapping.phone)),
      website: orNull(cell(row, mapping.website)),
      location: orNull(cell(row, mapping.location)),
      tags: parseTags(cell(row, mapping.tags)),
      notes: orNull(cell(row, mapping.notes)),
      rowIndex,
    });
  });

  return out;
}

export type DedupeResult = {
  unique: CandidateLead[];
  /** Duplicates of a lead already in the database. */
  existing: CandidateLead[];
  /** Duplicates of an earlier row in the same file. */
  inFile: CandidateLead[];
};

/**
 * Splits candidates by email collision. Candidates without an email can never
 * be matched, so they always land in `unique`.
 */
export function dedupeCandidates(
  candidates: CandidateLead[],
  existingEmails: Iterable<string>,
): DedupeResult {
  const known = new Set<string>();
  for (const email of existingEmails) {
    const normalized = normalizeEmail(email);
    if (normalized) known.add(normalized);
  }

  const seen = new Set<string>();
  const result: DedupeResult = { unique: [], existing: [], inFile: [] };

  for (const candidate of candidates) {
    const email = candidate.email;
    if (!email) {
      result.unique.push(candidate);
      continue;
    }
    if (known.has(email)) {
      result.existing.push(candidate);
      continue;
    }
    if (seen.has(email)) {
      result.inFile.push(candidate);
      continue;
    }
    seen.add(email);
    result.unique.push(candidate);
  }

  return result;
}

/** Serialises leads back out to a CSV download. */
export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const escape = (value: unknown) => {
    if (value === null || value === undefined) return "";
    const str = Array.isArray(value) ? value.join(", ") : String(value);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };

  const header = columns.map(escape).join(",");
  const body = rows.map((row) => columns.map((col) => escape(row[col])).join(","));
  return [header, ...body].join("\n");
}

export type ImportDefaults = {
  status: LeadStatus;
  priority: LeadPriority;
  tags: string[];
};
