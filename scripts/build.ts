import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import production from "../config/competition.json";
import { parseResults } from "../src/results/validation";
import type { Competition } from "../src/shared/types";
import { assertCompetition } from "../src/shared/validation";

export async function build(): Promise<void> {
  assertCompetition(production as Competition);
  if (production.mode !== "draft" && production.mode !== "live")
    throw new Error("Only draft/live production configuration is allowed.");
  const directory = resolve(import.meta.dir, "../dist/site");
  await mkdir(directory, { recursive: true });
  const result = await Bun.build({
    entrypoints: [resolve(import.meta.dir, "../src/client/main.ts")],
    target: "browser",
    minify: true,
    outdir: directory,
    naming: "app.js",
  });
  if (!result.success) throw new Error(result.logs.map(String).join("\n"));
  const resultsDirectory = resolve(directory, "results");
  await mkdir(resultsDirectory, { recursive: true });
  parseResults(
    await Bun.file(
      resolve(import.meta.dir, "../public/results/results.json"),
    ).json(),
  );
  const dashboard = await Bun.build({
    entrypoints: [resolve(import.meta.dir, "../src/results/main.ts")],
    target: "browser",
    minify: true,
    outdir: resultsDirectory,
    naming: "results.js",
  });
  if (!dashboard.success)
    throw new Error(dashboard.logs.map(String).join("\n"));
  for (const filename of [
    "index.html",
    "results.css",
    "results.json",
    "map.json",
    "map-licenses.txt",
  ]) {
    await copyFile(
      resolve(import.meta.dir, "../public/results", filename),
      resolve(resultsDirectory, filename),
    );
  }
  for (const filename of ["index.html", "styles.css", "responsive.css"]) {
    await copyFile(
      resolve(import.meta.dir, "../public", filename),
      resolve(directory, filename),
    );
  }
  const apiBaseUrl = process.env.API_BASE_URL ?? "";
  if (
    apiBaseUrl &&
    (new URL(apiBaseUrl).protocol !== "https:" ||
      new URL(apiBaseUrl).origin !== apiBaseUrl)
  ) {
    throw new Error(
      "API_BASE_URL must be the HTTPS Worker origin, with no path or trailing slash.",
    );
  }
  await writeFile(
    resolve(directory, "site-config.json"),
    JSON.stringify({ apiBaseUrl }),
  );
  await writeFile(resolve(directory, ".nojekyll"), "");
  console.log(
    `Built ${directory}${apiBaseUrl ? "" : " (not connected; safe closed preview)"}`,
  );
}
if (import.meta.main) await build();
