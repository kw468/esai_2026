import { describe, expect, test } from "bun:test";
import type { ResultsFeed } from "../src/results/types";
import { parseResults, rankedStandings } from "../src/results/validation";

export function fixture(): ResultsFeed {
  return {
    version: 1,
    mode: "competition",
    updatedAt: "2026-12-08T18:00:00Z",
    overallLabel: "Cumulative error",
    overallDescription: "Sum of released round errors. Lower is better.",
    standings: [
      { participantId: "1", value: 4, roundsScored: 1, status: "ranked" },
      { participantId: "2", value: 2, roundsScored: 1, status: "ranked" },
      {
        participantId: "3",
        value: null,
        roundsScored: 0,
        status: "incomplete",
      },
    ],
    rounds: [
      {
        id: "R01",
        label: "Round 1",
        forecastDate: "2026-09-24",
        releasedAt: "2026-12-08T18:00:00Z",
        task: "Cancelled departures by airport",
        metricLabel: "RMSE",
        unit: "flights",
        metricDescription:
          "Square each airport error, average, then take the square root.",
        scores: [
          { participantId: "1", value: 4, status: "scored" },
          { participantId: "2", value: 2, status: "scored" },
          { participantId: "3", value: null, status: "missing" },
        ],
        airports: [
          {
            code: "ATL",
            cancellations: 0,
            departureDelay: 0,
            arrivalDelay: null,
            departureObservations: 10,
            arrivalObservations: 0,
          },
        ],
      },
    ],
  };
}

describe("public results contract", () => {
  test("rehearsals require an explicit label and cannot expose competition dates", () => {
    const feed = fixture();
    feed.mode = "rehearsal";
    expect(() => parseResults(feed)).toThrow();
    const round = feed.rounds[0];
    if (!round) throw new Error("Missing fixture");
    round.forecastDate = "2026-09-23";
    expect(parseResults(feed).mode).toBe("rehearsal");
    expect(() => parseResults({ ...feed, mode: "unknown" })).toThrow();
  });
  test("accepts an empty release and zero outcomes, distinguishing unavailable data", () => {
    expect(parseResults(fixture()).rounds[0]?.airports[0]?.cancellations).toBe(
      0,
    );
    const empty = fixture();
    empty.rounds = [];
    empty.standings = [];
    empty.updatedAt = null;
    expect(parseResults(empty).rounds).toEqual([]);
  });
  test("sorts lower first and keeps incomplete entrants out of ranked places", () => {
    expect(
      rankedStandings(fixture().standings).map((r) => [
        r.participantId,
        r.rank,
      ]),
    ).toEqual([
      ["2", 1],
      ["1", 2],
      ["3", null],
    ]);
  });
  test("assigns shared ranks without inventing a tie-break winner", () => {
    const standings = fixture().standings;
    const first = standings[0];
    if (!first) throw new Error("Missing fixture");
    first.value = 2;
    expect(rankedStandings(standings).map((r) => r.rank)).toEqual([1, 1, null]);
  });
  test("rejects identity or credential fields at any level", () => {
    expect(() =>
      parseResults({ ...fixture(), names: { "1": "Private" } }),
    ).toThrow("Unexpected field");
    const feed = fixture();
    Object.assign(feed.standings[0] ?? {}, { name: "Private" });
    expect(() => parseResults(feed)).toThrow("Unexpected field");
    const another = fixture();
    Object.assign(another.rounds[0] ?? {}, { code: "1234" });
    expect(() => parseResults(another)).toThrow("Unexpected field");
  });
  test("rejects invalid scores, duplicate IDs and incomplete leaders", () => {
    for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const feed = fixture();
      const first = feed.standings[0];
      if (first) first.value = value;
      expect(() => parseResults(feed)).toThrow();
    }
    const duplicate = fixture();
    duplicate.standings.push({
      ...(duplicate.standings[0] as NonNullable<
        (typeof duplicate.standings)[0]
      >),
    });
    expect(() => parseResults(duplicate)).toThrow("Duplicate");
    const incomplete = fixture();
    const first = incomplete.standings[0];
    if (first) first.roundsScored = 0;
    expect(() => parseResults(incomplete)).toThrow("Incomplete");
  });
  test("rejects a zero mean without observations and a wrong round date", () => {
    const feed = fixture();
    const airport = feed.rounds[0]?.airports[0];
    if (airport) airport.arrivalDelay = 0;
    expect(() => parseResults(feed)).toThrow("observation count");
    const date = fixture();
    const round = date.rounds[0];
    if (round) round.forecastDate = "2026-09-25";
    expect(() => parseResults(date)).toThrow("forecast date");
  });
  test("displays supplied cumulative quantities without imposing a summation rule", () => {
    const feed = fixture();
    const first = feed.standings[0];
    if (first) first.value = 100;
    expect(parseResults(feed).standings[0]?.value).toBe(100);
  });
});
