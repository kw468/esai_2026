import { parseCsv } from "./csv";

export interface CsvContents {
  readonly headers: string[];
  readonly rows: string[][];
  readonly errors: string[];
}

// File structure only. The instructor defines what counts as a correct prediction.
export function inspectCsv(text: string): CsvContents {
  try {
    const [header = [], ...rows] = parseCsv(text);
    const headers = header.map((cell) => cell.trim());
    const errors: string[] = [];
    if (!headers.length || headers.some((value) => !value))
      errors.push("Give each column a name in the first row.");
    if (new Set(headers).size !== headers.length)
      errors.push("Use distinct column names.");
    if (!rows.length) errors.push("Include at least one row below the header.");
    if (headers.length > 100) errors.push("Use at most 100 columns.");
    for (const [index, row] of rows.entries()) {
      if (row.length !== headers.length)
        errors.push(`Row ${index + 2}: column count differs from the header.`);
    }
    return { headers, rows, errors: errors.slice(0, 25) };
  } catch (error) {
    return {
      headers: [],
      rows: [],
      errors: [error instanceof Error ? error.message : "Cannot read CSV."],
    };
  }
}
