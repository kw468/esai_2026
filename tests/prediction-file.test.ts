import { expect, test } from "bun:test";
import { readOrdPrediction, singleOutcomeRmse } from "../src/scoring/ord";
import {
  inspectPredictionFile,
  predictionExtension,
} from "../src/shared/prediction-file";

const examples = [
  ["simple.csv", "airport,predicted_cancellations\nORD,12\n"],
  ["reverse.csv", "Forecast,Airport\n12,ord\n"],
  ["quoted.csv", '\uFEFF"Airport","Cancellations"\r\n"ORD","12"\r\n'],
  ["extra.csv", "student_id,airport,cancelled,date\n31,ORD,12,2026-09-23\n"],
  ["tab.tsv", "airport\tforecast\nORD\t12\n"],
  ["short.csv", "ORD,12\n"],
  ["short.txt", "ORD: 12\n"],
  ["lines.txt", "Airport: ORD\nPredicted cancellations: 12\n"],
  ["semicolon.csv", "airport;cancellations\nORD;12\n"],
  ["plain.tsv", "ORD\t12\n"],
] as const;

test("different text formats retain the same ORD prediction", () => {
  for (const [filename, contents] of examples) {
    expect(inspectPredictionFile(contents, filename).errors).toEqual([]);
    expect(readOrdPrediction(contents)).toBe(12);
  }
  expect(singleOutcomeRmse(12, 10)).toBe(2);
  expect(singleOutcomeRmse(8, 10)).toBe(2);
});
test("readable is not the same as unambiguous: do not guess what to score", () => {
  for (const source of [
    "ORD: 12 or 14",
    "airport,prediction,forecast\nORD,12,14",
    "airport,cancellations\nORD,12\nORD,14",
    "airport,cancellations\nBOS,12",
    "ID 3 predicts ORD 12",
    "ORD: -1",
    "ORD: NaN",
    "ORD: 1e999",
    "ORD,=SUM(1,2)",
  ])
    expect(() => readOrdPrediction(source)).toThrow();
});
test("file type, binary content and malformed tables are rejected", () => {
  expect(predictionExtension("x.xlsx")).toBeNull();
  expect(
    inspectPredictionFile("ORD\0:12", "x.txt").errors.length,
  ).toBeGreaterThan(0);
  expect(
    inspectPredictionFile("a,b\n1,2,3", "x.csv").errors.length,
  ).toBeGreaterThan(0);
  expect(
    inspectPredictionFile("ORD: 12", "x.txt", true).errors.length,
  ).toBeGreaterThan(0);
});
