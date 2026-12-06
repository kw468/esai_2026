import { resolve } from "node:path";

const directory = resolve(import.meta.dir, "../../Submission_Admin");
const dropbox = (await Bun.file(
  resolve(directory, "dropbox.secret.json"),
).json()) as Record<string, string>;
const codes = await Bun.file(
  resolve(directory, "participant-codes.secret.json"),
).text();
const secrets: Record<string, string> = {
  PARTICIPANT_CODES: codes,
  DROPBOX_APP_KEY: dropbox.DROPBOX_APP_KEY ?? "",
  DROPBOX_REFRESH_TOKEN: dropbox.DROPBOX_REFRESH_TOKEN ?? "",
};
if (Object.values(secrets).some((value) => !value))
  throw new Error("Private setup files are incomplete.");
for (const [name, value] of Object.entries(secrets)) {
  const process = Bun.spawn(
    ["bunx", "--no-install", "wrangler", "secret", "put", name],
    {
      cwd: resolve(import.meta.dir, ".."),
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  process.stdin.write(`${value}\n`);
  process.stdin.end();
  await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
  ]);
  if ((await process.exited) !== 0)
    throw new Error(
      `Installing ${name} failed. No credential values were printed.`,
    );
  console.log(`Installed ${name}.`);
}
