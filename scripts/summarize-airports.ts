import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { summarizeAirports } from "../src/results/airport-summary";
import type { MapGeometry } from "../src/results/types";
import { parseCsv } from "../src/shared/csv";

const [source, destination] = process.argv.slice(2);
if (!source || !destination || process.argv.length !== 4)
  throw new Error(
    "Usage: bun scripts/summarize-airports.ts /private/day.csv.gz /private/airport-outcomes.json",
  );
const output = resolve(destination);
const publicRoot = resolve(import.meta.dir, "../public");
const distRoot = resolve(import.meta.dir, "../dist");
if (
  [publicRoot, distRoot].some(
    (root) => output === root || output.startsWith(`${root}/`),
  )
)
  throw new Error(
    "Write outcomes to a private location. Release them explicitly with results later.",
  );
const raw = await readFile(resolve(source));
const csv = source.endsWith(".gz")
  ? gunzipSync(raw).toString("utf8")
  : raw.toString("utf8");
const map = JSON.parse(
  await readFile(resolve(publicRoot, "results/map.json"), "utf8"),
) as MapGeometry;
const summary = summarizeAirports(
  parseCsv(csv, 1_000_000),
  map.airports.map((a) => a.code),
);
await writeFile(output, `${JSON.stringify(summary, null, 2)}\n`, {
  flag: "wx",
  mode: 0o600,
});
console.log(
  `Prepared ${summary.airports.length} airport summaries for ${summary.forecastDate}. Nothing published.`,
);
