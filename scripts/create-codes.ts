import { randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import config from "../config/competition.json";

const directory = resolve(import.meta.dir, "../../Submission_Admin");
await mkdir(directory, { recursive: true, mode: 0o700 });
const codes: Record<string, string> = {};
const used = new Set<string>(["1234", "5678", "9999"]);
for (const id of config.teams) {
  let code: string;
  do {
    code = String(randomInt(1000, 10000));
  } while (used.has(code));
  used.add(code);
  codes[id] = code;
}
// Never overwrite a roster already distributed to students.
await writeFile(
  resolve(directory, "participant-codes.secret.json"),
  JSON.stringify(codes),
  { flag: "wx", mode: 0o600 },
);
await writeFile(
  resolve(directory, "Participant_Codes_PRIVATE.csv"),
  `participant_id,name,code\n${Object.entries(codes)
    .map(([id, code]) => `${id},,${code}`)
    .join("\n")}\n`,
  { flag: "wx", mode: 0o600 },
);
console.log(
  `Created ${config.teams.length} unique codes in ${directory}. Codes were not printed. Give each participant only their own code.`,
);
