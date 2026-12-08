import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export interface ScoringCutoff {
  readonly competitionId: string;
  readonly roundId: string;
  readonly cutoff: string;
}

export function parseScoringCutoff(
  value: unknown,
  competitionId: string,
  roundId: string,
): ScoringCutoff {
  const record = value as Partial<ScoringCutoff> | null;
  if (
    !record ||
    record.competitionId !== competitionId ||
    record.roundId !== roundId ||
    typeof record.cutoff !== "string" ||
    !Number.isFinite(Date.parse(record.cutoff)) ||
    new Date(record.cutoff).toISOString() !== record.cutoff
  )
    throw new Error(
      "Cutoff must match this competition/round and use an ISO UTC timestamp.",
    );
  return { competitionId, roundId, cutoff: record.cutoff };
}

export async function captureScoringCutoff(
  path: string,
  competitionId: string,
  roundId: string,
  now: Date,
): Promise<ScoringCutoff> {
  const record = parseScoringCutoff(
    { competitionId, roundId, cutoff: now.toISOString() },
    competitionId,
    roundId,
  );
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try {
    await writeFile(path, `${JSON.stringify(record, null, 2)}\n`, {
      flag: "wx",
      mode: 0o600,
    });
    return record;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    return parseScoringCutoff(
      JSON.parse(await readFile(path, "utf8")),
      competitionId,
      roundId,
    );
  }
}
