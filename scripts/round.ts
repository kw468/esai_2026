import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Competition } from "../src/shared/types";
import { assertCompetition } from "../src/shared/validation";

const [action, number] = process.argv.slice(2);
if (!["open", "close"].includes(action ?? "") || !/^[1-7]$/.test(number ?? ""))
  throw new Error("Usage: bun scripts/round.ts open|close ROUND_NUMBER");
const path = resolve(import.meta.dir, "../config/competition.json");
const config = (await Bun.file(path).json()) as Competition;
const id = `R${number?.padStart(2, "0")}`;
const time = new Date().toISOString();
const selected = config.rounds.find((round) => round.id === id);
if (!selected) throw new Error("Unknown round.");
const updated = {
  ...config,
  mode: "live" as const,
  rounds: config.rounds.map((round) =>
    round.id === id
      ? {
          ...round,
          enabled: action === "open",
          opensAt: action === "open" ? time : round.opensAt,
          closesAt: action === "close" ? time : null,
        }
      : round,
  ),
};
assertCompetition(updated);
await writeFile(path, `${JSON.stringify(updated, null, 2)}\n`);
console.log(
  `Round ${number}: ${action} requested at ${time}. Configuration saved locally. Deploy the Worker to apply it; do not announce completion until deployment succeeds.`,
);
if (action === "close")
  console.log(
    `Use this exact closesAt as the scoring cutoff, including any uploads that reached an older Worker during deployment.`,
  );
