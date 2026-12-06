import type { AirportOutcome } from "./types";

/** Descriptive map outcomes only. This does not grade predictions. */
export function summarizeAirports(
  rows: readonly string[][],
  codes: readonly string[],
): { forecastDate: string; airports: AirportOutcome[] } {
  const header = rows[0] ?? [];
  const columns = [
    "FlightDate",
    "Origin",
    "Dest",
    "Cancelled",
    "Diverted",
    "DepDelayMinutes",
    "ArrDelayMinutes",
  ] as const;
  const indices = Object.fromEntries(
    columns.map((key) => {
      const index = header.indexOf(key);
      if (index < 0) throw new Error(`Missing BTS column: ${key}`);
      return [key, index];
    }),
  ) as Record<(typeof columns)[number], number>;
  const counts = new Map(
    codes.map((code) => [
      code,
      {
        code,
        cancellations: 0,
        departureDelay: 0,
        arrivalDelay: 0,
        departureObservations: 0,
        arrivalObservations: 0,
      },
    ]),
  );
  const dates = new Set<string>();
  const delay = (raw: string | undefined): number | null => {
    if (!raw?.trim()) return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error("Non-numeric BTS delay.");
    return Math.max(0, value);
  };
  const flag = (raw: string | undefined): number => {
    if (!raw?.trim() || ![0, 1].includes(Number(raw)))
      throw new Error("Invalid BTS cancellation/diversion flag.");
    return Number(raw);
  };
  for (const row of rows.slice(1)) {
    const rawDate = row[indices.FlightDate] ?? "";
    const parsed = new Date(rawDate);
    if (!Number.isFinite(parsed.valueOf()))
      throw new Error("Invalid BTS FlightDate.");
    dates.add(parsed.toISOString().slice(0, 10));
    const origin = counts.get(row[indices.Origin] ?? "");
    const destination = counts.get(row[indices.Dest] ?? "");
    const cancelled = flag(row[indices.Cancelled]);
    const diverted = flag(row[indices.Diverted]);
    if (cancelled) {
      if (origin) origin.cancellations += 1;
      continue;
    }
    const departure = delay(row[indices.DepDelayMinutes]);
    const arrival = diverted ? null : delay(row[indices.ArrDelayMinutes]);
    if (origin && departure !== null) {
      origin.departureDelay += departure;
      origin.departureObservations += 1;
    }
    if (destination && arrival !== null) {
      destination.arrivalDelay += arrival;
      destination.arrivalObservations += 1;
    }
  }
  if (dates.size !== 1)
    throw new Error("Summarize exactly one BTS FlightDate per release.");
  return {
    forecastDate: [...dates][0] ?? "",
    airports: [...counts.values()].map((entry) => ({
      ...entry,
      departureDelay: entry.departureObservations
        ? entry.departureDelay / entry.departureObservations
        : null,
      arrivalDelay: entry.arrivalObservations
        ? entry.arrivalDelay / entry.arrivalObservations
        : null,
    })),
  };
}
