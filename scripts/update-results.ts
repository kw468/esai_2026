import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseResults } from "../src/results/validation";

const source = process.argv[2];
if (!source || process.argv.length !== 3)
  throw new Error(
    "Usage: bun scripts/update-results.ts /private/path/released-results.json",
  );
const feed = parseResults(JSON.parse(await readFile(resolve(source), "utf8")));
const target = resolve(import.meta.dir, "../public/results/results.json");
if (!feed.updatedAt) throw new Error("A release needs an update timestamp.");
const history = resolve(import.meta.dir, "../.local/results-history");
await mkdir(history, { recursive: true });
await writeFile(
  resolve(history, `${Date.now()}-before.json`),
  await readFile(target),
  { flag: "wx", mode: 0o600 },
);
await writeFile(`${target}.tmp`, `${JSON.stringify(feed, null, 2)}\n`);
await rename(`${target}.tmp`, target);
console.log(
  `Staged ${feed.rounds.length} released rounds and ${feed.standings.length} participant IDs. Run the build/checks, review the diff, then publish GitHub Pages. No grading was performed.`,
);
