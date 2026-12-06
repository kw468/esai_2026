import assert from "node:assert/strict";
import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import { summarizeAirports } from "../src/results/airport-summary";
import type { MapGeometry } from "../src/results/types";
import { readOrdPrediction } from "../src/scoring/ord";
import { parseCsv } from "../src/shared/csv";
import { inspectPredictionFile } from "../src/shared/prediction-file";
import type { Competition } from "../src/shared/types";
import { assertCompetition } from "../src/shared/validation";

const output = process.argv[2];
if (!output || process.argv.length !== 3)
  throw new Error(
    "Usage: bun scripts/rehearsal-prepare.ts NEW_PRIVATE_DIRECTORY",
  );
const directory = resolve(output);
const project = resolve(import.meta.dir, "..");
if (
  directory === project ||
  (directory.startsWith(`${project}/`) &&
    !directory.startsWith(`${project}/.local/`))
)
  throw new Error("Keep rehearsal records outside the public repository.");
const config = JSON.parse(
  await readFile(resolve(project, "config/competition.json"), "utf8"),
) as Competition;
if (
  config.id !== "esai-airports-2026" ||
  config.mode !== "draft" ||
  config.rounds.some((r) => r.enabled || r.opensAt || r.closesAt)
)
  throw new Error("Prepare only from the unused, closed real game.");
await mkdir(directory, { mode: 0o700 });
await mkdir(resolve(directory, "files"), { mode: 0o700 });
const save = async (filename: string, content: string): Promise<void> => {
  await writeFile(resolve(directory, filename), content, {
    flag: "wx",
    mode: 0o600,
  });
};
await save("game-config-before.json", `${JSON.stringify(config, null, 2)}\n`);
await save(
  "results-before.json",
  await readFile(resolve(project, "public/results/results.json"), "utf8"),
);

const source = resolve(
  project,
  "../Competition_Data/initial/BTS/bts_2026-09-01_to_2026-09-23.csv.gz",
);
const stream = createInterface({
  input: createReadStream(source).pipe(createGunzip()),
  crlfDelay: Number.POSITIVE_INFINITY,
});
const rows: string[][] = [];
let header: string[] | undefined;
let dateColumn = -1;
for await (const line of stream) {
  if (!header) {
    header = parseCsv(line)[0] ?? [];
    dateColumn = header.indexOf("FlightDate");
    if (dateColumn < 0) throw new Error("Missing FlightDate");
    rows.push(header);
    continue;
  }
  if (!line.includes("2026-09-23")) continue;
  const row = parseCsv(line)[0];
  if (!row || row.length !== header.length)
    throw new Error("Unexpected multiline/irregular BTS record.");
  if (row[dateColumn]?.startsWith("2026-09-23")) rows.push(row);
}
const map = JSON.parse(
  await readFile(resolve(project, "public/results/map.json"), "utf8"),
) as MapGeometry;
const truth = summarizeAirports(
  rows,
  map.airports.map((airport) => airport.code),
);
const ord = truth.airports.find((airport) => airport.code === "ORD");
if (!ord) throw new Error("ORD summary missing.");
assert.equal(truth.forecastDate, "2026-09-23");
await save(
  "truth.json",
  `${JSON.stringify({ ...truth, source, sourceRows: rows.length - 1, target: "Cancelled departures at ORD", value: ord.cancellations }, null, 2)}\n`,
);

const formats: [string, (p: number, id: string) => string][] = [
  ["csv", (p) => `airport,predicted_cancellations\nORD,${p}\n`],
  ["csv", (p) => `Forecast,Airport\n${p},ord\n`],
  ["csv", (p) => `\uFEFF"Airport","Cancellations"\r\n"ORD","${p}"\r\n`],
  [
    "csv",
    (p, id) => `student_id,airport,cancelled,date\n${id},ORD,${p},2026-09-23\n`,
  ],
  ["tsv", (p) => `airport\tforecast\nORD\t${p}\n`],
  ["csv", (p) => `ORD,${p}\n`],
  ["txt", (p) => `ORD: ${p}\n`],
  ["txt", (p) => `Airport: ORD\nPredicted cancellations: ${p}\n`],
  ["csv", (p) => `airport;cancellations\nORD;${p}\n`],
  ["tsv", (p) => `ORD\t${p}\n`],
];
let seed = 6342026;
const random = (): number => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const entries: {
  participantId: string;
  filename: string;
  prediction: number;
  layout: number;
  revision: boolean;
}[] = [];
for (let i = 1; i <= 31; i++) {
  const id = String(i);
  const prediction =
    Math.round(random() * 30 * (i % 4 === 0 ? 10 : 1)) / (i % 4 === 0 ? 10 : 1);
  const layout = (i - 1) % formats.length;
  const format = formats[layout];
  if (!format) throw new Error("Missing layout");
  const filename = `participant-${id}.${format[0]}`;
  const text = format[1](prediction, id);
  assert.deepEqual(inspectPredictionFile(text, filename).errors, []);
  assert.equal(readOrdPrediction(text), prediction);
  await save(`files/${filename}`, text);
  entries.push({
    participantId: id,
    filename,
    prediction,
    layout: layout + 1,
    revision: false,
  });
}
// One later upload exercises latest-within-round selection, including a changed file type.
const prediction = Math.round(random() * 30);
await save("files/participant-1-revision.txt", `ORD = ${prediction}\n`);
entries.push({
  participantId: "1",
  filename: "participant-1-revision.txt",
  prediction,
  layout: 11,
  revision: true,
});
const competitionId = `esai-rehearsal-ord-${new Date().toISOString().replace(/[-:.TZ]/g, "")}`;
const rehearsal: Competition = {
  ...config,
  id: competitionId,
  title: "ORD upload rehearsal — test submissions",
  mode: "live",
  rounds: config.rounds.map((round, i) =>
    i === 0
      ? {
          ...round,
          label: "Practice round",
          forecastDate: "2026-09-23",
          enabled: true,
          opensAt: new Date().toISOString(),
        }
      : round,
  ),
};
assertCompetition(rehearsal);
await save(
  "rehearsal-config-open.json",
  `${JSON.stringify(rehearsal, null, 2)}\n`,
);
await save(
  "manifest.json",
  `${JSON.stringify({ competitionId, createdAt: new Date().toISOString(), seed: 6342026, forecastDate: truth.forecastDate, entries }, null, 2)}\n`,
);
console.log(
  `Prepared ${entries.length} uploads for 31 IDs in ${formats.length + 1} layouts. Historical truth: ${ord.cancellations} cancelled ORD departures on ${truth.forecastDate}. Nothing opened or published.`,
);
