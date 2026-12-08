import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import config from "../config/competition.json";
import {
  captureScoringCutoff,
  parseScoringCutoff,
} from "../src/admin/scoring-cutoff";
import type { Receipt } from "../src/shared/types";

test("processing again preserves the first cutoff and rejects another round's record", async () => {
  const directory = await mkdtemp(join(tmpdir(), "esai-cutoff-"));
  try {
    const path = join(directory, "cutoff.json");
    const first = await captureScoringCutoff(
      path,
      "game",
      "R01",
      new Date("2026-12-08T15:00:00.000Z"),
    );
    const repeated = await captureScoringCutoff(
      path,
      "game",
      "R01",
      new Date("2026-12-08T15:30:00.000Z"),
    );
    expect(repeated).toEqual(first);
    expect(
      parseScoringCutoff(
        JSON.parse(await readFile(path, "utf8")),
        "game",
        "R01",
      ),
    ).toEqual(first);
    expect(() => parseScoringCutoff(first, "game", "R02")).toThrow();
    expect(() => parseScoringCutoff(first, "other-game", "R01")).toThrow();
    expect(() =>
      parseScoringCutoff({ ...first, cutoff: "tomorrow" }, "game", "R01"),
    ).toThrow();
  } finally {
    await rm(directory, { recursive: true });
  }
});

test("collector accepts a separate cutoff without closing uploads and excludes late revisions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "esai-collect-"));
  try {
    const cutoffFile = join(directory, "cutoff.json");
    const cutoff = "2026-12-08T15:10:00.000Z";
    await captureScoringCutoff(cutoffFile, config.id, "R01", new Date(cutoff));
    const attempts = [
      ["1", "earlier", "2026-12-08T15:00:00.000Z", "ORD,1\n"],
      ["1", "latest", "2026-12-08T15:05:00.000Z", "ORD,2\n"],
      ["1", "at-cutoff", cutoff, "ORD,3\n"],
      ["1", "late", "2026-12-08T15:12:00.000Z", "ORD,4\n"],
      ["2", "late-only", "2026-12-08T15:12:00.000Z", "ORD,5\n"],
    ] as const;
    for (const [teamId, submissionId, receivedAt, contents] of attempts) {
      const filename = `${config.id}__R01__${teamId}__${submissionId}.txt`;
      const hash = createHash("sha256").update(contents).digest("hex");
      const receipt: Receipt = {
        competitionId: config.id,
        roundId: "R01",
        forecastDate: "2026-09-24",
        teamId,
        submissionId,
        submitter: "Test Student",
        receivedAt,
        savedAt: "2026-12-08T15:13:00.000Z",
        rowCount: 1,
        sourceSha256: hash,
        storedSha256: hash,
        filename,
        originalFilename: "answer.txt",
        metadataFilename: filename.replace(/\.txt$/, ".receipt.json"),
        mode: "live",
      };
      await writeFile(join(directory, filename), contents);
      await writeFile(
        join(directory, receipt.metadataFilename),
        JSON.stringify(receipt),
      );
    }
    const output = join(directory, "selected");
    const result = Bun.spawnSync([
      process.execPath,
      resolve(import.meta.dir, "../scripts/collect-latest.ts"),
      directory,
      "1",
      output,
      cutoffFile,
    ]);
    expect(result.exitCode).toBe(0);
    expect(await readFile(join(output, "ID_1.txt"), "utf8")).toBe("ORD,2\n");
    const selection = JSON.parse(
      await readFile(join(output, "selection.json"), "utf8"),
    );
    expect(selection.cutoff).toBe(cutoff);
    expect(selection.selected.map((r: Receipt) => r.submissionId)).toEqual([
      "latest",
    ]);
    expect(selection.missing).toContain("2");
  } finally {
    await rm(directory, { recursive: true });
  }
});
