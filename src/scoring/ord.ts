import { parseCsv } from "../shared/csv";

const normalized = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const airportHeaders = new Set([
  "airport",
  "airportcode",
  "iata",
  "origin",
  "code",
]);
const predictionHeaders = new Set([
  "prediction",
  "forecast",
  "cancellations",
  "cancelled",
  "canceled",
  "predictedcancellations",
  "predictedcancelled",
  "predictedcanceled",
  "predicted",
  "cancellationcount",
  "cancelcount",
  "value",
]);
const numeric = /^[+]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function checked(value: string): number {
  if (!numeric.test(value.trim()))
    throw new Error(
      "Prediction must be one nonnegative number; review this file.",
    );
  const prediction = Number(value);
  if (!Number.isFinite(prediction)) throw new Error("Invalid prediction.");
  return prediction;
}

/** Deliberately scoped to one ORD cancellation prediction; ambiguous files stop for review. */
export function readOrdPrediction(source: string): number {
  const text = source.replace(/^\uFEFF/, "").trim();
  const plain = text
    .replace(/^```(?:csv|tsv|text)?\s*\n/i, "")
    .replace(/\n```$/, "")
    .trim();
  const lines = plain.split(/\r?\n/).filter((line) => line.trim());
  const short =
    /^(?:cancellations\s+at\s+)?(?:K?ORD)\s*[:,=\t ]\s*([+]?(?:\d+(?:\.\d*)?|\.\d+))\s*$/i.exec(
      plain,
    );
  if (short?.[1]) return checked(short[1]);
  if (lines.length === 2 && /^airport\s*:\s*K?ORD\s*$/i.test(lines[0] ?? "")) {
    const prediction = /^(?:predicted\s+)?cancellations\s*:\s*(.+)$/i.exec(
      lines[1] ?? "",
    );
    if (prediction?.[1]) return checked(prediction[1]);
  }
  for (const delimiter of [",", "\t", ";"] as const) {
    let rows: string[][];
    try {
      rows = parseCsv(plain, 5001, delimiter);
    } catch {
      continue;
    }
    if ((rows[0]?.length ?? 0) < 2) continue;
    const first = rows[0] ?? [];
    if (rows.length === 1 && first.length === 2) {
      const index = first.findIndex((cell) => /^(K?ORD)$/i.test(cell.trim()));
      if (index >= 0) return checked(first[1 - index] ?? "");
    }
    const headers = first.map(normalized);
    const airportColumns = headers.flatMap((header, index) =>
      airportHeaders.has(header) ? [index] : [],
    );
    const predictionColumns = headers.flatMap((header, index) =>
      predictionHeaders.has(header) ? [index] : [],
    );
    if (airportColumns.length !== 1 || predictionColumns.length !== 1) continue;
    const airport = airportColumns[0] ?? -1;
    const prediction = predictionColumns[0] ?? -1;
    const data = rows.slice(1).filter((row) => row.some((cell) => cell.trim()));
    if (data.length !== 1 || data[0]?.length !== first.length)
      throw new Error(
        "Expected exactly one ORD row; review duplicates or extra airports.",
      );
    if (!/^K?ORD$/i.test(data[0]?.[airport]?.trim() ?? ""))
      throw new Error("This prediction is not for ORD.");
    return checked(data[0]?.[prediction] ?? "");
  }
  throw new Error(
    "Could not identify one unambiguous ORD cancellation forecast. Review the original file.",
  );
}

export function singleOutcomeRmse(prediction: number, truth: number): number {
  if (
    ![prediction, truth].every((value) => Number.isFinite(value) && value >= 0)
  )
    throw new Error("Invalid cancellation quantity.");
  return Math.abs(prediction - truth);
}
