/** Small RFC-4180-style parser. Strict quotes; CRLF, BOM and quoted newlines supported. */
export function parseCsv(
  source: string,
  maxRows = 5001,
  delimiter: "," | "\t" | ";" = ",",
): string[][] {
  const text = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let closed = false;
  const finishField = (): void => {
    row.push(field);
    field = "";
    closed = false;
  };
  const finishRow = (): void => {
    finishField();
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    row = [];
    if (rows.length > maxRows) throw new Error("The CSV has too many rows.");
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += char;
      continue;
    }
    if (closed && char !== delimiter && char !== "\r" && char !== "\n") {
      throw new Error("Unexpected text after a closing CSV quote.");
    }
    if (char === '"') {
      if (field) throw new Error("A quote appears inside an unquoted field.");
      quoted = true;
    } else if (char === delimiter) finishField();
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      finishRow();
    } else field += char;
  }
  if (quoted) throw new Error("A quoted field is missing its closing quote.");
  if (field || row.length || closed) finishRow();
  return rows;
}
export function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
export function writeCsv(
  rows: readonly (readonly (string | number)[])[],
): string {
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}
