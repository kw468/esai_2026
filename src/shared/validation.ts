import { parseCsv, writeCsv } from "./csv";
import type {
  Competition,
  Prediction,
  Round,
  RoundStatus,
  Validation,
} from "./types";

export function roundStatus(
  round: Round,
  mode: Competition["mode"],
  now: Date,
): RoundStatus {
  if (mode === "draft" || !round.enabled)
    return mode === "draft" ? "draft" : "closed";
  const open = round.opensAt ? Date.parse(round.opensAt) : -Infinity;
  const close = round.closesAt ? Date.parse(round.closesAt) : Infinity;
  if (Number.isNaN(open) || Number.isNaN(close) || open >= close)
    return "draft";
  if (now.getTime() < open) return "upcoming";
  if (now.getTime() >= close) return "closed";
  return "open";
}
export function validateCsv(
  text: string,
  round: Round,
  unitColumn: string,
): Validation {
  let rows: string[][];
  try {
    rows = parseCsv(text);
  } catch (error) {
    return {
      errors: [error instanceof Error ? error.message : "Cannot read CSV."],
      predictions: [],
    };
  }
  const errors: string[] = [];
  const headers = (rows[0] ?? []).map((cell) => cell.trim());
  const expected = [
    unitColumn,
    ...round.targets.map((target) => target.column),
  ];
  if (
    headers.length !== expected.length ||
    new Set(headers).size !== headers.length ||
    expected.some((header) => !headers.includes(header))
  ) {
    return {
      errors: [`Use exactly these columns: ${expected.join(", ")}.`],
      predictions: [],
    };
  }
  if (rows.length < 2)
    return {
      errors: ["Add one prediction row for each required airport or unit."],
      predictions: [],
    };
  const allowed = new Set(round.units);
  const seen = new Set<string>();
  const predictions: Prediction[] = [];
  const unitIndex = headers.indexOf(unitColumn);
  for (const [index, row] of rows.slice(1).entries()) {
    const rowNumber = index + 2;
    if (row.length !== headers.length) {
      errors.push(`Row ${rowNumber}: column count differs from the header.`);
      continue;
    }
    const unit = (row[unitIndex] ?? "").trim().toUpperCase();
    if (!allowed.has(unit))
      errors.push(`Row ${rowNumber}: "${unit}" is not on the required list.`);
    if (seen.has(unit))
      errors.push(`Row ${rowNumber}: ${unit} appears more than once.`);
    seen.add(unit);
    const values: Record<string, number> = {};
    for (const target of round.targets) {
      const raw = (row[headers.indexOf(target.column)] ?? "").trim();
      const value = Number(raw);
      if (
        !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) ||
        !Number.isFinite(value)
      ) {
        errors.push(
          `Row ${rowNumber}: ${target.column} must be a finite number.`,
        );
      } else if (target.min !== undefined && value < target.min) {
        errors.push(
          `Row ${rowNumber}: ${target.column} must be at least ${target.min}.`,
        );
      } else if (target.max !== undefined && value > target.max) {
        errors.push(
          `Row ${rowNumber}: ${target.column} must be at most ${target.max}.`,
        );
      } else if (target.integer && !Number.isInteger(value)) {
        errors.push(
          `Row ${rowNumber}: ${target.column} must be a whole number.`,
        );
      }
      values[target.column] = value;
    }
    predictions.push({ unit, values });
  }
  const missing = round.units.filter((unit) => !seen.has(unit));
  if (missing.length)
    errors.push(
      `Missing: ${missing.slice(0, 20).join(", ")}${missing.length > 20 ? " …" : ""}.`,
    );
  return {
    errors: errors.slice(0, 25),
    predictions: errors.length ? [] : predictions,
  };
}
export function templateCsv(round: Round, unitColumn: string): string {
  return writeCsv([
    [unitColumn, ...round.targets.map((target) => target.column)],
    ...round.units.map((unit) => [unit, ...round.targets.map(() => "")]),
  ]);
}
export function assertCompetition(config: Competition): void {
  const safe = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
  const reserved = new Set([
    "submission_id",
    "received_at_utc",
    "competition_id",
    "round_id",
    "forecast_date",
    "team_id",
    "submitter",
    "source_sha256",
  ]);
  if (
    !safe.test(config.id) ||
    !safe.test(config.unitColumn) ||
    reserved.has(config.unitColumn) ||
    !["draft", "live", "demo"].includes(config.mode) ||
    !["open", "predictions"].includes(config.fileMode) ||
    config.maxFileBytes < 1 ||
    config.maxFileBytes > 1048576 ||
    new Set(config.rounds.map((round) => round.id)).size !==
      config.rounds.length ||
    new Set(config.teams).size !== config.teams.length ||
    config.teams.some((id) => !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(id))
  ) {
    throw new Error("Invalid competition configuration.");
  }
  for (const round of config.rounds) {
    const columns = round.targets.map((target) => target.column);
    if (
      !safe.test(round.id) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(round.forecastDate) ||
      new Set(round.units).size !== round.units.length ||
      round.units.some((unit) => !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(unit)) ||
      new Set(columns).size !== columns.length ||
      columns.some(
        (column) =>
          !safe.test(column) ||
          column === config.unitColumn ||
          reserved.has(column),
      ) ||
      round.targets.some(
        (target) =>
          (target.min !== undefined && !Number.isFinite(target.min)) ||
          (target.max !== undefined && !Number.isFinite(target.max)) ||
          (target.min !== undefined &&
            target.max !== undefined &&
            target.min > target.max),
      )
    ) {
      throw new Error("Invalid round configuration.");
    }
    if (
      round.enabled &&
      (!config.teams.length ||
        (config.fileMode === "predictions" &&
          (!round.units.length || !round.targets.length)) ||
        roundStatus(
          round,
          config.mode === "draft" ? "live" : config.mode,
          new Date(round.opensAt ?? ""),
        ) === "draft")
    )
      throw new Error("An enabled round must be fully configured.");
  }
}
