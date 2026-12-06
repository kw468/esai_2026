import { describe, expect, test } from "bun:test";
import { demoConfig } from "../scripts/demo-config";
import { parseCsv } from "../src/shared/csv";
import {
  assertCompetition,
  roundStatus,
  templateCsv,
  validateCsv,
} from "../src/shared/validation";

const now = new Date("2026-12-06T17:00:00Z");
const config = demoConfig(now);
const round = config.rounds[0];
if (!round) throw new Error("Missing fixture round");
const csv =
  "airport,predicted_delayed_flights,predicted_cancellations\nATL,1.5,0\nBOS,2,0\nJFK,3,1\nLAX,4,0\n";
describe("CSV validation", () => {
  test("requires all units; expected counts may be fractional", () => {
    expect(validateCsv(csv, round, "airport").errors).toEqual([]);
    expect(
      validateCsv(csv, round, "airport").predictions[0]?.values
        .predicted_delayed_flights,
    ).toBe(1.5);
  });
  test("supports UTF-8 BOM, CRLF, quoted headers and reordered columns", () => {
    const source =
      '\uFEFF"predicted_cancellations","airport","predicted_delayed_flights"\r\n0,ATL,1\r\n0,BOS,2\r\n1,JFK,3\r\n0,LAX,4\r\n';
    expect(validateCsv(source, round, "airport").errors).toEqual([]);
  });
  test("rejects duplicates and missing airports", () => {
    const result = validateCsv(csv.replace("BOS", "ATL"), round, "airport");
    expect(
      result.errors.some((error) => error.includes("more than once")),
    ).toBe(true);
    expect(result.errors.some((error) => error.includes("Missing: BOS"))).toBe(
      true,
    );
  });
  test("rejects unknown airports and wrong or duplicate columns", () => {
    expect(
      validateCsv(csv.replace("LAX", "XYZ"), round, "airport").errors.length,
    ).toBeGreaterThan(0);
    expect(
      validateCsv(csv.replace("airport,", "price,"), round, "airport").errors
        .length,
    ).toBeGreaterThan(0);
    expect(
      validateCsv(
        csv.replace("predicted_cancellations", "airport"),
        round,
        "airport",
      ).errors.length,
    ).toBeGreaterThan(0);
  });
  for (const value of [
    "",
    "-1",
    "NaN",
    "Infinity",
    "=1+1",
    "0x10",
    "1e999",
    "20 percent",
  ]) {
    test(`rejects invalid count ${JSON.stringify(value)}`, () => {
      expect(
        validateCsv(
          csv.replace("ATL,1.5,0", `ATL,${value},0`),
          round,
          "airport",
        ).errors.length,
      ).toBeGreaterThan(0);
    });
  }
  test("parser catches malformed quotes and handles quoted embedded newlines", () => {
    expect(() => parseCsv('airport\n"ATL')).toThrow();
    expect(() => parseCsv('airport\n"ATL"bad')).toThrow();
    expect(parseCsv('a,b\n"x,y","line1\nline2"\n')).toEqual([
      ["a", "b"],
      ["x,y", "line1\nline2"],
    ]);
  });
  test("template leaves predictions blank, rather than inserting fake zeros", () => {
    const template = templateCsv(round, "airport");
    expect(template).toContain("ATL,,");
    expect(
      validateCsv(template, round, "airport").errors.length,
    ).toBeGreaterThan(0);
  });
  test("a target can permit negative values for an explicitly signed metric", () => {
    const signed = {
      ...round,
      targets: [{ column: "signed_delay", label: "Signed delay", min: -60 }],
    };
    expect(
      validateCsv(
        "airport,signed_delay\nATL,-10\nBOS,0\nJFK,4\nLAX,-1",
        signed,
        "airport",
      ).errors,
    ).toEqual([]);
  });
});
describe("round and configuration controls", () => {
  test("cutoff is exclusive, opensAt inclusive", () => {
    const timed = {
      ...round,
      opensAt: now.toISOString(),
      closesAt: new Date(now.getTime() + 60000).toISOString(),
    };
    expect(roundStatus(timed, "demo", new Date(timed.opensAt))).toBe("open");
    expect(roundStatus(timed, "demo", new Date(timed.closesAt))).toBe("closed");
    expect(roundStatus(round, "draft", now)).toBe("draft");
    expect(roundStatus({ ...round, enabled: false }, "demo", now)).toBe(
      "closed",
    );
  });
  test("rejects reserved columns and an enabled incomplete round", () => {
    expect(() =>
      assertCompetition({ ...config, unitColumn: "team_id" }),
    ).toThrow();
    expect(() =>
      assertCompetition({
        ...config,
        fileMode: "predictions",
        rounds: [{ ...round, units: [] }],
      }),
    ).toThrow();
    expect(() => assertCompetition({ ...config, teams: [] })).toThrow();
  });
});
