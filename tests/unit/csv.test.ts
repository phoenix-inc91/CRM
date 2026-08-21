import { describe, expect, it } from "vitest";
import {
  dedupeCandidates,
  detectColumnMapping,
  detectDelimiter,
  normalizeEmail,
  parseDelimited,
  parseTags,
  rowsToCandidates,
  toCsv,
} from "@/lib/csv";

describe("detectDelimiter", () => {
  it("picks commas for a normal CSV", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
  });

  it("picks tabs for spreadsheet paste", () => {
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
  });

  it("picks semicolons for European exports", () => {
    expect(detectDelimiter("name;email\nAda;ada@x.io")).toBe(";");
  });
});

describe("parseDelimited", () => {
  it("splits a header row from the data rows", () => {
    const table = parseDelimited("name,email\nAda,ada@x.io\nGrace,grace@x.io");
    expect(table.headers).toEqual(["name", "email"]);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[1]).toEqual(["Grace", "grace@x.io"]);
  });

  it("honours quoted fields containing the delimiter", () => {
    const table = parseDelimited('name,company\n"Lovelace, Ada","Analytical, Inc"');
    expect(table.rows[0]).toEqual(["Lovelace, Ada", "Analytical, Inc"]);
  });

  it("unescapes doubled quotes", () => {
    const table = parseDelimited('name,notes\nAda,"She said ""yes"""');
    expect(table.rows[0][1]).toBe('She said "yes"');
  });

  it("keeps newlines inside quoted fields", () => {
    const table = parseDelimited('name,notes\nAda,"line one\nline two"');
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0][1]).toBe("line one\nline two");
  });

  it("falls back to synthetic headers when the first row is data", () => {
    const table = parseDelimited("Ada Lovelace,ada@x.io\nGrace Hopper,grace@x.io");
    expect(table.headerlessFallback).toBe(true);
    expect(table.rows).toHaveLength(2);
    expect(table.headers[0]).toBe("Column 1");
  });

  it("drops blank lines and trailing whitespace", () => {
    const table = parseDelimited("name,email\n\n Ada , ada@x.io \n\n");
    expect(table.rows).toEqual([["Ada", "ada@x.io"]]);
  });

  it("returns an empty table for empty input", () => {
    expect(parseDelimited("   ").rows).toEqual([]);
  });
});

describe("detectColumnMapping", () => {
  it("maps common header names", () => {
    const mapping = detectColumnMapping(["Full Name", "Email Address", "Company", "Job Title", "Phone"]);
    expect(mapping.full_name).toBe(0);
    expect(mapping.email).toBe(1);
    expect(mapping.company).toBe(2);
    expect(mapping.job_title).toBe(3);
    expect(mapping.phone).toBe(4);
  });

  it("maps split first/last name columns", () => {
    const mapping = detectColumnMapping(["First Name", "Last Name", "E-mail"]);
    expect(mapping.first_name).toBe(0);
    expect(mapping.last_name).toBe(1);
    expect(mapping.email).toBe(2);
  });

  it("never assigns one column to two fields", () => {
    const mapping = detectColumnMapping(["name", "email", "organization"]);
    const used = Object.values(mapping);
    expect(new Set(used).size).toBe(used.length);
  });

  it("sniffs email and phone columns when headers are unhelpful", () => {
    const rows = [
      ["Ada Lovelace", "ada@x.io", "+1 555 0100"],
      ["Grace Hopper", "grace@x.io", "+1 555 0111"],
    ];
    const mapping = detectColumnMapping(["Column 1", "Column 2", "Column 3"], rows);
    expect(mapping.email).toBe(1);
    expect(mapping.phone).toBe(2);
    expect(mapping.full_name).toBe(0);
  });
});

describe("rowsToCandidates", () => {
  it("joins first and last name when there is no full-name column", () => {
    const candidates = rowsToCandidates(
      [["Ada", "Lovelace", "ada@x.io"]],
      { first_name: 0, last_name: 1, email: 2 },
    );
    expect(candidates[0].full_name).toBe("Ada Lovelace");
  });

  it("lowercases emails", () => {
    const candidates = rowsToCandidates([["Ada", "ADA@X.IO"]], { full_name: 0, email: 1 });
    expect(candidates[0].email).toBe("ada@x.io");
  });

  it("drops rows with neither a name nor an email", () => {
    const candidates = rowsToCandidates(
      [
        ["Ada", "ada@x.io"],
        ["", ""],
      ],
      { full_name: 0, email: 1 },
    );
    expect(candidates).toHaveLength(1);
  });

  it("falls back to the email local part when the name is missing", () => {
    const candidates = rowsToCandidates([["", "ada@x.io"]], { full_name: 0, email: 1 });
    expect(candidates[0].full_name).toBe("ada");
  });

  it("splits tag columns on commas and semicolons", () => {
    const candidates = rowsToCandidates([["Ada", "vip; linkedin,warm"]], { full_name: 0, tags: 1 });
    expect(candidates[0].tags).toEqual(["vip", "linkedin", "warm"]);
  });

  it("records the source row index for error reporting", () => {
    const candidates = rowsToCandidates(
      [
        ["Ada", "ada@x.io"],
        ["Grace", "grace@x.io"],
      ],
      { full_name: 0, email: 1 },
    );
    expect(candidates.map((c) => c.rowIndex)).toEqual([0, 1]);
  });
});

describe("dedupeCandidates", () => {
  const make = (name: string, email: string | null) => ({
    full_name: name,
    email,
    company: null,
    job_title: null,
    phone: null,
    website: null,
    location: null,
    tags: [],
    notes: null,
    rowIndex: 0,
  });

  it("separates leads already in the database", () => {
    const result = dedupeCandidates([make("Ada", "ada@x.io"), make("Grace", "grace@x.io")], [
      "ADA@X.IO",
    ]);
    expect(result.unique.map((c) => c.full_name)).toEqual(["Grace"]);
    expect(result.existing.map((c) => c.full_name)).toEqual(["Ada"]);
  });

  it("separates repeats within the same file", () => {
    const result = dedupeCandidates([make("Ada", "ada@x.io"), make("Ada dup", "ada@x.io")], []);
    expect(result.unique).toHaveLength(1);
    expect(result.inFile).toHaveLength(1);
  });

  it("never treats missing emails as duplicates", () => {
    const result = dedupeCandidates([make("A", null), make("B", null)], []);
    expect(result.unique).toHaveLength(2);
    expect(result.existing).toHaveLength(0);
  });
});

describe("helpers", () => {
  it("normalizeEmail trims, lowercases and nulls empties", () => {
    expect(normalizeEmail("  ADA@X.IO ")).toBe("ada@x.io");
    expect(normalizeEmail("   ")).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
  });

  it("parseTags drops empty entries", () => {
    expect(parseTags("a,, b ;c|")).toEqual(["a", "b", "c"]);
  });

  it("toCsv quotes fields containing commas and quotes", () => {
    const csv = toCsv([{ name: 'Ada, "the" first', tags: ["a", "b"] }], ["name", "tags"]);
    expect(csv.split("\n")[1]).toBe('"Ada, ""the"" first","a, b"');
  });

  it("toCsv renders nulls as empty cells", () => {
    expect(toCsv([{ a: null, b: undefined }], ["a", "b"])).toBe("a,b\n,");
  });
});
