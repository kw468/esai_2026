import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { ResultsFeed } from "../src/results/types";
import { parseResults } from "../src/results/validation";
import type { Competition } from "../src/shared/types";
import { assertCompetition } from "../src/shared/validation";

const [action, source] = process.argv.slice(2);
if (
  !source ||
  !["activate", "close", "restore-game", "reset"].includes(action ?? "")
)
  throw new Error(
    "Usage: bun scripts/rehearsal-control.ts activate|close|restore-game|reset PRIVATE_REHEARSAL_DIRECTORY",
  );
const directory = resolve(source);
const configPath = resolve(import.meta.dir, "../config/competition.json");
const feedPath = resolve(import.meta.dir, "../public/results/results.json");
const original = JSON.parse(
  await readFile(resolve(directory, "game-config-before.json"), "utf8"),
) as Competition;
const rehearsal = JSON.parse(
  await readFile(resolve(directory, "rehearsal-config-open.json"), "utf8"),
) as Competition;
const current = JSON.parse(await readFile(configPath, "utf8")) as Competition;
const manifest = JSON.parse(
  await readFile(resolve(directory, "manifest.json"), "utf8"),
) as { competitionId: string };
assertCompetition(original);
assertCompetition(rehearsal);
assertCompetition(current);
if (
  !manifest.competitionId.startsWith("esai-rehearsal-ord-") ||
  rehearsal.id !== manifest.competitionId ||
  original.id !== "esai-airports-2026" ||
  original.mode !== "draft" ||
  original.rounds.some((r) => r.enabled || r.opensAt || r.closesAt)
)
  throw new Error("Unexpected rehearsal snapshot.");
const isOriginal = JSON.stringify(current) === JSON.stringify(original);
if (!isOriginal && current.id !== rehearsal.id)
  throw new Error(
    "The configuration is no longer this rehearsal or the unused real game. Refusing to reset another game.",
  );
if (action === "activate") {
  if (!isOriginal)
    throw new Error("Restore the real game before activating a rehearsal.");
  await writeFile(configPath, `${JSON.stringify(rehearsal, null, 2)}\n`);
} else if (action === "close") {
  if (current.id !== rehearsal.id) throw new Error("Rehearsal is not active.");
  const closed = {
    ...current,
    rounds: current.rounds.map((r, i) =>
      i === 0
        ? { ...r, enabled: false, closesAt: new Date().toISOString() }
        : r,
    ),
  };
  await writeFile(configPath, `${JSON.stringify(closed, null, 2)}\n`);
  await writeFile(
    resolve(directory, "rehearsal-config-closed.json"),
    `${JSON.stringify(closed, null, 2)}\n`,
    { flag: "wx", mode: 0o600 },
  );
} else {
  if (action === "reset") {
    const currentFeed = parseResults(
      JSON.parse(await readFile(feedPath, "utf8")),
    );
    if (currentFeed.mode !== "rehearsal" && currentFeed.rounds.length)
      throw new Error(
        "Competition results exist. Refusing to clear real results.",
      );
    const before = parseResults(
      JSON.parse(
        await readFile(resolve(directory, "results-before.json"), "utf8"),
      ),
    );
    if (
      before.mode !== "competition" ||
      before.rounds.length ||
      before.standings.length
    )
      throw new Error("Expected an empty pre-rehearsal dashboard.");
    const archive = resolve(directory, "resets", String(Date.now()));
    await mkdir(archive, { recursive: true, mode: 0o700 });
    await copyFile(feedPath, resolve(archive, "results-before-reset.json"));
    await copyFile(configPath, resolve(archive, "config-before-reset.json"));
    const empty: ResultsFeed = {
      ...before,
      updatedAt: new Date().toISOString(),
    };
    await writeFile(feedPath, `${JSON.stringify(empty, null, 2)}\n`);
  }
  await writeFile(configPath, `${JSON.stringify(original, null, 2)}\n`);
}
console.log(
  `${action}: local configuration staged. No files, receipts or participant codes were deleted. Deploy the Worker to apply configuration changes${action === "reset" ? "; publish Pages to clear the live dashboard" : ""}.`,
);
