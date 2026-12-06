import { expect, test } from "bun:test";
import { demoConfig } from "../scripts/demo-config";
import { latestBefore } from "../src/shared/latest";
import { inspectCsv } from "../src/shared/open-csv";
import type { Receipt } from "../src/shared/types";
import { roundStatus } from "../src/shared/validation";

test("open CSV has no fixed targets; requires readable header and rows", () => {
  expect(inspectCsv("total\n12.5\n").errors).toEqual([]);
  expect(inspectCsv("airport,delay\nBOS,4\nJFK,5\n").errors).toEqual([]);
  for (const text of [
    "",
    "a,b\n",
    "a,a\n1,2",
    "a,b\n1,2,3",
    'a\n"unterminated',
  ])
    expect(inspectCsv(text).errors.length).toBeGreaterThan(0);
});
test("manual rounds need no scheduled opening or closing time", () => {
  const round = demoConfig().rounds[0];
  if (!round) throw new Error();
  expect(roundStatus(round, "demo", new Date())).toBe("open");
  expect(roundStatus({ ...round, enabled: false }, "demo", new Date())).toBe(
    "closed",
  );
});
test("latest selection excludes later, other-round, other-game and demo submissions", () => {
  const base: Receipt = {
    submissionId: "a",
    competitionId: "game",
    roundId: "R01",
    forecastDate: "2026-09-24",
    teamId: "1",
    submitter: "Test",
    receivedAt: "2026-12-08T15:00:00.000Z",
    savedAt: "2026-12-08T15:00:01.000Z",
    rowCount: 1,
    sourceSha256: "hash",
    storedSha256: "hash",
    filename: "a.csv",
    originalFilename: "total.csv",
    metadataFilename: "a.receipt.json",
    mode: "live",
  };
  const result = latestBefore(
    [
      base,
      { ...base, submissionId: "b", receivedAt: "2026-12-08T15:05:00.000Z" },
      { ...base, submissionId: "late", receivedAt: "2026-12-08T15:10:00.000Z" },
      { ...base, teamId: "2" },
      { ...base, teamId: "3", mode: "demo" },
      { ...base, teamId: "4", roundId: "R02" },
      { ...base, teamId: "5", competitionId: "other" },
    ],
    "game",
    "R01",
    "2026-12-08T15:10:00.000Z",
  );
  expect(result.map((r) => [r.teamId, r.submissionId])).toEqual([
    ["1", "b"],
    ["2", "a"],
  ]);
  expect(() => latestBefore([], "game", "R01", "nonsense")).toThrow();
});
