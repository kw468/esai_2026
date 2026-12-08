import { resolve } from "node:path";
import config from "../config/competition.json";
import { captureScoringCutoff } from "../src/admin/scoring-cutoff";

// Run this first when Kevin says "process round N", before collection or analysis.
const receivedCommandAt = new Date();
const [number] = process.argv.slice(2);
if (!/^[1-7]$/.test(number ?? ""))
  throw new Error("Usage: bun scripts/capture-cutoff.ts ROUND_NUMBER");
const roundId = `R${number?.padStart(2, "0")}`;
const path = resolve(
  import.meta.dir,
  "../../Submission_Admin/Scoring_Cutoffs",
  `${config.id}__${roundId}.json`,
);
const record = await captureScoringCutoff(
  path,
  config.id,
  roundId,
  receivedCommandAt,
);
console.log(
  `Round ${number}: fixed scoring cutoff ${record.cutoff}. Later arrivals do not count.`,
);
console.log(`Cutoff file: ${path}`);
console.log(
  "The uploader is unchanged. Rerunning this command retains the original cutoff.",
);
