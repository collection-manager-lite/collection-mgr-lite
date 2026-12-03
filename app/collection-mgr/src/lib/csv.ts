/**
 * Small CSV reader and writer (RFC 4180: quotes, doubled quotes, commas and
 * new lines inside quotes). Used by CSV import, CSV export and cml-seed.
 */

/** Parse CSV text into rows of cells. A leading byte order mark is ignored; blank lines are skipped. */
export function parseCsvRows(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') ((cell += '"'), i++);
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") (row.push(cell), (cell = ""));
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((x) => x !== "")) rows.push(row);
  }
  return rows;
}

/** Parse CSV with a header row into objects keyed by the (trimmed) header. */
export function parseCsv(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsvRows(text);
  if (!head) return [];
  return body.map((r) =>
    Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])),
  );
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = Array.isArray(v) ? v.join("; ") : String(v);
  // Stop spreadsheets treating a value as a formula.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Byte order mark so Excel reads UTF-8 correctly. */
export const CSV_BOM = "﻿";

/** One CSV line, ending in CRLF. Used to stream large files row by row. */
export function csvLine(row: unknown[]): string {
  return row.map(cell).join(",") + "\r\n";
}

/** Write rows as CSV (with a byte order mark so Excel reads UTF-8 correctly). */
export function toCsv(header: string[], rows: unknown[][]): string {
  return CSV_BOM + [header, ...rows].map(csvLine).join("");
}
