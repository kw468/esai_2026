import { expect, test } from "bun:test";
import { summarizeAirports } from "../src/results/airport-summary";

const header = [
  "FlightDate",
  "Origin",
  "Dest",
  "Cancelled",
  "Diverted",
  "DepDelayMinutes",
  "ArrDelayMinutes",
];
test("counts cancellations at origin; zeros early flights; excludes missing and diverted arrivals", () => {
  const output = summarizeAirports(
    [
      header,
      ["2026-09-24", "ATL", "BOS", "0", "0", "-3", "10"],
      ["2026-09-24", "ATL", "BOS", "0", "0", "20", "-4"],
      ["2026-09-24", "ATL", "BOS", "1", "0", "", ""],
      ["2026-09-24", "ATL", "BOS", "0", "1", "40", "90"],
      ["2026-09-24", "ATL", "BOS", "0", "0", "", ""],
    ],
    ["ATL", "BOS", "LAX"],
  );
  expect(output.airports[0]).toEqual({
    code: "ATL",
    cancellations: 1,
    departureDelay: 20,
    arrivalDelay: null,
    departureObservations: 3,
    arrivalObservations: 0,
  });
  expect(output.airports[1]?.arrivalDelay).toBe(5);
  expect(output.airports[1]?.arrivalObservations).toBe(2);
  expect(output.airports[2]?.departureDelay).toBeNull();
});
test("refuses silently combining dates", () => {
  expect(() =>
    summarizeAirports(
      [
        header,
        ["2026-09-24", "ATL", "BOS", "0", "0", "0", "0"],
        ["2026-09-25", "ATL", "BOS", "0", "0", "0", "0"],
      ],
      ["ATL"],
    ),
  ).toThrow("exactly one");
});
