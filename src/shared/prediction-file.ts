import { parseCsv } from "./csv";
import { type CsvContents, inspectCsv } from "./open-csv";

export type PredictionExtension = "csv" | "tsv" | "txt";
export interface FileContents extends CsvContents {
  kind: "table" | "text";
  text: string;
}

export function predictionExtension(
  filename: string,
): PredictionExtension | null {
  const extension = filename.toLowerCase().split(".").at(-1);
  return extension === "csv" || extension === "tsv" || extension === "txt"
    ? extension
    : null;
}

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

export function inspectPredictionFile(
  text: string,
  filename: string,
  strictCsv = false,
): FileContents {
  const extension = predictionExtension(filename);
  const fail = (message: string): FileContents => ({
    headers: [],
    rows: [],
    errors: [message],
    kind: "text",
    text,
  });
  if (!extension || (strictCsv && extension !== "csv"))
    return fail(
      strictCsv
        ? "Choose a CSV file for this round."
        : "Choose a CSV, TSV or TXT file.",
    );
  if (!text.trim()) return fail("The file is empty.");
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Reject binary/control bytes; allow ordinary tab and newline text.
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text))
    return fail("Use a readable UTF-8 text file, not a binary document.");
  if (strictCsv) return { ...inspectCsv(text), kind: "table", text };
  if (extension === "txt") {
    const rows = text
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .filter((line) => line.trim())
      .map((line) => [line]);
    if (rows.length > 5000) return fail("Use at most 5,000 nonempty lines.");
    return { headers: [], rows, errors: [], kind: "text", text };
  }
  try {
    let parsed: string[][];
    if (extension === "tsv") parsed = parseCsv(text, 5001, "\t");
    else {
      const candidates: string[][][] = [];
      for (const delimiter of [",", ";", "\t"] as const) {
        try {
          candidates.push(parseCsv(text, 5001, delimiter));
        } catch {
          /* Try other text-table delimiters. */
        }
      }
      parsed =
        candidates.sort(
          (a, b) => (b[0]?.length ?? 0) - (a[0]?.length ?? 0),
        )[0] ?? parseCsv(text);
    }
    const first = parsed[0] ?? [];
    const headerless = first.some((cell) => numeric.test(cell.trim()));
    const headers = headerless
      ? first.map((_, i) => `Column ${i + 1}`)
      : first.map((cell) => cell.trim());
    const rows = headerless ? parsed : parsed.slice(1);
    const errors: string[] = [];
    if (!headers.length || headers.some((cell) => !cell))
      errors.push(
        "Give each column a name, or supply a row of predictions without a header.",
      );
    if (new Set(headers).size !== headers.length)
      errors.push("Use distinct column names.");
    if (!rows.length)
      errors.push("Include a prediction, not just column names.");
    if (headers.length > 100 || rows.length > 5000)
      errors.push("Use at most 100 columns and 5,000 data rows.");
    for (const [index, row] of rows.entries())
      if (row.length !== headers.length)
        errors.push(
          `Row ${index + (headerless ? 1 : 2)}: column count differs from the first row.`,
        );
    return { headers, rows, errors: errors.slice(0, 25), kind: "table", text };
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "The table could not be read.",
    );
  }
}
