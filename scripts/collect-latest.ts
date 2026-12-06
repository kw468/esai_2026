import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import config from "../config/competition.json";
import { latestBefore } from "../src/shared/latest";
import { predictionExtension } from "../src/shared/prediction-file";
import type { Receipt } from "../src/shared/types";
import { sha256 } from "../src/worker/hash";

const [input, number, output] = process.argv.slice(2);
if (!input || !output || !/^[1-7]$/.test(number ?? ""))
  throw new Error(
    "Usage: bun scripts/collect-latest.ts PRIVATE_DROPBOX_FOLDER ROUND_NUMBER NEW_OUTPUT_FOLDER",
  );
const round = config.rounds.find(
  (r) => r.id === `R${number?.padStart(2, "0")}`,
);
if (!round?.closesAt)
  throw new Error("Close the round first so collection uses a fixed cutoff.");
const receipts: Receipt[] = [];
for (const filename of await readdir(input)) {
  if (
    !filename.startsWith(`${config.id}__${round.id}__`) ||
    !filename.endsWith(".receipt.json")
  )
    continue;
  const text = await readFile(resolve(input, filename), "utf8");
  if (!text.trim())
    throw new Error(
      "A receipt is empty or online-only. Make the Dropbox folder available offline, wait for sync, then collect again.",
    );
  receipts.push(JSON.parse(text) as Receipt);
}
const selected = latestBefore(receipts, config.id, round.id, round.closesAt);
// Do not silently fall back to an older submission when a selected file is missing.
const checked: { receipt: Receipt; contents: Buffer }[] = [];
for (const receipt of selected) {
  if (
    !config.teams.includes(receipt.teamId) ||
    basename(receipt.filename) !== receipt.filename ||
    !predictionExtension(receipt.filename)
  )
    throw new Error("Invalid receipt metadata.");
  const contents = await readFile(resolve(input, receipt.filename));
  const digest = await sha256(
    contents.buffer.slice(
      contents.byteOffset,
      contents.byteOffset + contents.byteLength,
    ) as ArrayBuffer,
  );
  if (digest !== receipt.storedSha256)
    throw new Error(
      `ID ${receipt.teamId}: file hash differs; check Dropbox offline availability.`,
    );
  checked.push({ receipt, contents });
}
await mkdir(output, { recursive: false, mode: 0o700 });
for (const { receipt, contents } of checked)
  await writeFile(
    resolve(
      output,
      `ID_${receipt.teamId}.${predictionExtension(receipt.filename)}`,
    ),
    contents,
    {
      flag: "wx",
      mode: 0o600,
    },
  );
const missing = config.teams.filter(
  (id) => !selected.some((r) => r.teamId === id),
);
await writeFile(
  resolve(output, "selection.json"),
  JSON.stringify(
    { round: round.id, cutoff: round.closesAt, missing, selected },
    null,
    2,
  ),
  { flag: "wx", mode: 0o600 },
);
console.log(
  `Collected ${selected.length} latest submissions. Missing IDs: ${missing.join(", ") || "none"}. No grades calculated.`,
);
