import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { AirportOutcome, ResultsFeed } from "../src/results/types";
import { parseResults, rankedStandings } from "../src/results/validation";
import { readOrdPrediction, singleOutcomeRmse } from "../src/scoring/ord";
import { writeCsv } from "../src/shared/csv";
import { predictionExtension } from "../src/shared/prediction-file";
import type { Receipt } from "../src/shared/types";
import { sha256 } from "../src/worker/hash";

const input = process.argv[2];
if (!input)
  throw new Error(
    "Usage: bun scripts/rehearsal-score.ts PRIVATE_REHEARSAL_DIRECTORY",
  );
const directory = resolve(input);
const selection = JSON.parse(
  await readFile(resolve(directory, "collected/selection.json"), "utf8"),
) as { missing: string[]; selected: Receipt[] };
const manifest = JSON.parse(
  await readFile(resolve(directory, "manifest.json"), "utf8"),
) as {
  competitionId: string;
  entries: { participantId: string; prediction: number; filename: string }[];
};
const truth = JSON.parse(
  await readFile(resolve(directory, "truth.json"), "utf8"),
) as { value: number; forecastDate: string; airports: AirportOutcome[] };
if (
  !manifest.competitionId.startsWith("esai-rehearsal-ord-") ||
  selection.missing.length ||
  selection.selected.length !== 31
)
  throw new Error("The rehearsal needs all 31 selected submissions.");
const results: {
  participantId: string;
  prediction: number;
  value: number;
  filename: string;
}[] = [];
for (const receipt of selection.selected) {
  assert.equal(receipt.competitionId, manifest.competitionId);
  const file = `ID_${receipt.teamId}.${predictionExtension(receipt.filename)}`;
  const bytes = await readFile(resolve(directory, "collected", file));
  assert.equal(
    await sha256(
      bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
      ) as ArrayBuffer,
    ),
    receipt.storedSha256,
  );
  const prediction = readOrdPrediction(bytes.toString("utf8"));
  // Score the actual retrieved file. The generated manifest is only an independent check afterward.
  const value = singleOutcomeRmse(prediction, truth.value);
  results.push({
    participantId: receipt.teamId,
    prediction,
    value,
    filename: receipt.originalFilename,
  });
  const expected = manifest.entries
    .filter((entry) => entry.participantId === receipt.teamId)
    .at(-1);
  assert.equal(prediction, expected?.prediction);
  assert.equal(receipt.originalFilename, expected?.filename);
}
const releasedAt = new Date().toISOString();
const feed: ResultsFeed = {
  version: 1,
  mode: "rehearsal",
  updatedAt: releasedAt,
  overallLabel: "Cumulative error",
  overallDescription:
    "One practice round. Cumulative error equals the ORD prediction error. Random submissions; no student performance is represented.",
  standings: results.map((row) => ({
    participantId: row.participantId,
    value: row.value,
    roundsScored: 1,
    status: "ranked",
  })),
  rounds: [
    {
      id: "R01",
      label: "Practice round",
      forecastDate: truth.forecastDate,
      releasedAt,
      task: `Cancelled departures at ORD · Actual: ${truth.value} flights`,
      metricLabel: "RMSE for one forecast",
      unit: "flights",
      metricDescription:
        "With one forecast, RMSE equals the absolute difference between the prediction and the actual count. Lower error ranks first.",
      scores: results.map((row) => ({
        participantId: row.participantId,
        value: row.value,
        status: "scored",
      })),
      airports: truth.airports,
    },
  ],
};
parseResults(feed);
const ranks = rankedStandings(feed.standings);
const csv = writeCsv([
  [
    "rank",
    "participant_id",
    "prediction",
    "actual",
    "rmse",
    "submitted_filename",
  ],
  ...ranks.map((entry) => {
    const result = results.find(
      (row) => row.participantId === entry.participantId,
    );
    if (!result) throw new Error("Missing result.");
    return [
      entry.rank ?? "",
      entry.participantId,
      result.prediction,
      truth.value,
      entry.value ?? "",
      result.filename,
    ];
  }),
]);
await writeFile(resolve(directory, "scores.csv"), csv, {
  flag: "wx",
  mode: 0o600,
});
await writeFile(
  resolve(directory, "released-results.json"),
  `${JSON.stringify(feed, null, 2)}\n`,
  { flag: "wx", mode: 0o600 },
);
console.log(
  `Scored all 31 retrieved submissions. ORD actual cancellations: ${truth.value}. ID 1's later TXT revision was selected. Best error: ${ranks[0]?.value}; leading IDs: ${ranks
    .filter((r) => r.rank === 1)
    .map((r) => r.participantId)
    .join(", ")}. Release feed remains private until staged.`,
);
