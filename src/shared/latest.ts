import type { Receipt } from "./types";

export function latestBefore(
  receipts: readonly Receipt[],
  competitionId: string,
  roundId: string,
  cutoff: string,
): Receipt[] {
  const end = Date.parse(cutoff);
  if (!Number.isFinite(end))
    throw new Error("Use an explicit UTC scoring cutoff.");
  const selected = new Map<string, Receipt>();
  for (const receipt of receipts) {
    if (
      receipt.competitionId !== competitionId ||
      receipt.roundId !== roundId ||
      receipt.mode !== "live"
    )
      continue;
    const time = Date.parse(receipt.receivedAt);
    if (!Number.isFinite(time) || time >= end) continue;
    const prior = selected.get(receipt.teamId);
    if (
      !prior ||
      receipt.receivedAt > prior.receivedAt ||
      (receipt.receivedAt === prior.receivedAt &&
        receipt.submissionId > prior.submissionId)
    )
      selected.set(receipt.teamId, receipt);
  }
  return [...selected.values()].sort(
    (a, b) => Number(a.teamId) - Number(b.teamId),
  );
}
