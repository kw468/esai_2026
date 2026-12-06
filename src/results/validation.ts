import type { ResultsFeed, Standing } from "./types";

function record(
  value: unknown,
  keys: readonly string[],
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected a results object.");
  const result = value as Record<string, unknown>;
  if (Object.keys(result).some((key) => !keys.includes(key)))
    throw new Error(
      "Unexpected field in public results. Only approved fields are allowed.",
    );
  if (keys.some((key) => !(key in result)))
    throw new Error("Missing results field.");
  return result;
}

function list(value: unknown, limit: number): unknown[] {
  if (!Array.isArray(value) || value.length > limit)
    throw new Error("Invalid results list.");
  return value;
}

function text(value: unknown, limit = 300): asserts value is string {
  if (typeof value !== "string" || !value.trim() || value.length > limit)
    throw new Error("Missing or excessively long display text.");
}

function number(value: unknown, integer = false): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    (integer && !Number.isInteger(value))
  )
    throw new Error("Results must be finite, nonnegative numbers.");
}

function timestamp(value: unknown): void {
  text(value, 35);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || !Number.isFinite(Date.parse(value)))
    throw new Error("Use an ISO timestamp for released results.");
}

function participant(value: unknown): void {
  if (typeof value !== "string" || !/^(?:[1-9]|[12][0-9]|3[01])$/.test(value))
    throw new Error("Participant ID must be 1–31.");
}

function unique(values: unknown[]): void {
  if (new Set(values).size !== values.length)
    throw new Error("Duplicate results ID.");
}

function score(
  row: Record<string, unknown>,
  statuses: readonly string[],
): void {
  participant(row.participantId);
  if (!statuses.includes(String(row.status)))
    throw new Error("Invalid score status.");
  if (row.value !== null) number(row.value);
  const hasScore = row.status === "ranked" || row.status === "scored";
  if (hasScore !== (row.value !== null))
    throw new Error("A score and its status disagree.");
}

export function parseResults(input: unknown): ResultsFeed {
  const root = record(input, [
    "version",
    "mode",
    "updatedAt",
    "overallLabel",
    "overallDescription",
    "standings",
    "rounds",
  ]);
  if (root.version !== 1) throw new Error("Unsupported results version.");
  if (root.mode !== "competition" && root.mode !== "rehearsal")
    throw new Error("Invalid results mode.");
  if (root.updatedAt !== null) timestamp(root.updatedAt);
  text(root.overallLabel, 70);
  text(root.overallDescription, 500);
  const rounds = list(root.rounds, 7).map((value) => {
    const round = record(value, [
      "id",
      "label",
      "forecastDate",
      "releasedAt",
      "task",
      "metricLabel",
      "metricDescription",
      "unit",
      "scores",
      "airports",
    ]);
    if (typeof round.id !== "string" || !/^R0[1-7]$/.test(round.id))
      throw new Error("Unknown round ID.");
    if (
      root.mode === "competition" &&
      round.forecastDate !== `2026-09-${23 + Number(round.id.slice(1))}`
    )
      throw new Error("Round and forecast date disagree.");
    if (
      root.mode === "rehearsal" &&
      (typeof round.forecastDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(round.forecastDate) ||
        round.forecastDate > "2026-09-23" ||
        !Number.isFinite(Date.parse(round.forecastDate)))
    )
      throw new Error("Rehearsal outcomes must precede the competition week.");
    timestamp(round.releasedAt);
    if (
      !root.updatedAt ||
      Date.parse(String(round.releasedAt)) > Date.parse(String(root.updatedAt))
    )
      throw new Error("Release must not be later than feed update.");
    for (const key of [
      "label",
      "task",
      "metricLabel",
      "metricDescription",
      "unit",
    ])
      text(round[key], key === "metricDescription" ? 500 : 160);
    const scores = list(round.scores, 31).map((item) => {
      const entry = record(item, ["participantId", "value", "status"]);
      score(entry, ["scored", "missing", "pending"]);
      return entry;
    });
    unique(scores.map((entry) => entry.participantId));
    const airports = list(round.airports, 100).map((item) => {
      const airport = record(item, [
        "code",
        "cancellations",
        "departureDelay",
        "arrivalDelay",
        "departureObservations",
        "arrivalObservations",
      ]);
      if (typeof airport.code !== "string" || !/^[A-Z]{3}$/.test(airport.code))
        throw new Error("Invalid airport code.");
      for (const key of [
        "cancellations",
        "departureObservations",
        "arrivalObservations",
      ])
        number(airport[key], true);
      for (const [delay, observations] of [
        ["departureDelay", "departureObservations"],
        ["arrivalDelay", "arrivalObservations"],
      ] as const) {
        if (airport[delay] !== null) number(airport[delay]);
        if ((airport[delay] === null) !== (airport[observations] === 0))
          throw new Error("Airport mean and observation count disagree.");
      }
      return airport;
    });
    unique(airports.map((airport) => airport.code));
    return round;
  });
  unique(rounds.map((round) => round.id));
  const standings = list(root.standings, 31).map((value) => {
    const entry = record(value, [
      "participantId",
      "value",
      "roundsScored",
      "status",
    ]);
    score(entry, ["ranked", "incomplete", "pending"]);
    number(entry.roundsScored, true);
    if (entry.roundsScored > rounds.length)
      throw new Error("More scored rounds than released rounds.");
    if (entry.status === "ranked" && entry.roundsScored !== rounds.length)
      throw new Error("Incomplete participants cannot appear as leaders.");
    if (entry.status === "ranked" && rounds.length === 0)
      throw new Error("No ranked scores before results.");
    const scored = rounds.filter((round) =>
      (round.scores as Record<string, unknown>[]).some(
        (s) => s.participantId === entry.participantId && s.status === "scored",
      ),
    ).length;
    if (entry.roundsScored !== scored)
      throw new Error("Scored-round count disagrees with round entries.");
    return entry;
  });
  unique(standings.map((entry) => entry.participantId));
  const ids = new Set(standings.map((entry) => entry.participantId));
  for (const round of rounds) {
    if (
      (round.scores as Record<string, unknown>[]).some(
        (entry) => !ids.has(entry.participantId),
      )
    )
      throw new Error("Round score has no corresponding standing.");
  }
  return input as ResultsFeed;
}

export function rankedStandings(
  standings: readonly Standing[],
): (Standing & { rank: number | null })[] {
  const sorted = [...standings].sort((a, b) => {
    if (a.value === null || b.value === null)
      return a.value === null && b.value === null
        ? Number(a.participantId) - Number(b.participantId)
        : a.value === null
          ? 1
          : -1;
    return (
      a.value - b.value || Number(a.participantId) - Number(b.participantId)
    );
  });
  let rank = 0;
  return sorted.map((entry, index) => {
    if (
      entry.value !== null &&
      (index === 0 || entry.value !== sorted[index - 1]?.value)
    )
      rank = index + 1;
    return { ...entry, rank: entry.value === null ? null : rank };
  });
}
