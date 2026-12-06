import {
  inspectPredictionFile,
  predictionExtension,
} from "../shared/prediction-file";
import type { Competition, Receipt } from "../shared/types";
import { roundStatus, validateCsv } from "../shared/validation";
import { sha256 } from "./hash";
import type { Services, SubmissionResult } from "./types";
import { HttpError } from "./types";

async function boundedForm(
  request: Request,
  maximum: number,
): Promise<FormData> {
  if (
    !request.headers.get("content-type")?.startsWith("multipart/form-data;")
  ) {
    throw new HttpError(415, "Upload a prediction file using this page.");
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > maximum) throw new HttpError(413, "The upload is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "No file was received.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      bytes += result.value.byteLength;
      if (bytes > maximum) {
        await reader.cancel();
        throw new HttpError(413, "The upload is too large.");
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return await new Response(body, {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    throw new HttpError(
      400,
      "The upload could not be read. Select the file again.",
    );
  }
}
export async function acceptSubmission(
  request: Request,
  config: Competition,
  services: Services,
  participantId: string,
): Promise<SubmissionResult> {
  const form = await boundedForm(request, config.maxFileBytes + 16384);
  const fieldNames = ["teamId", "submitter", "roundId", "file"];
  if (
    [...form.keys()].some((key) => !fieldNames.includes(key)) ||
    fieldNames.some((key) => form.getAll(key).length !== 1)
  )
    throw new HttpError(400, "Submit one file and complete all fields.");
  const teamId = String(form.get("teamId") ?? "")
    .trim()
    .toUpperCase();
  const submitter = String(form.get("submitter") ?? "").trim();
  if (!config.teams.includes(teamId) || teamId !== participantId)
    throw new HttpError(
      400,
      "The participant ID must match the code used to sign in.",
    );
  if (!/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .’'-]{1,79}$/u.test(submitter)) {
    throw new HttpError(
      400,
      "Enter your name using letters, spaces, apostrophes or hyphens (2–80 characters).",
    );
  }
  const round = config.rounds.find((item) => item.id === form.get("roundId"));
  const receivedAt = services.now();
  if (!round || roundStatus(round, config.mode, receivedAt) !== "open") {
    throw new HttpError(
      409,
      "This round is not open. Refresh the page or contact the instructor.",
    );
  }
  const file = form.get("file");
  if (
    !file ||
    typeof file === "string" ||
    typeof file.name !== "string" ||
    !predictionExtension(file.name)
  ) {
    throw new HttpError(400, "Choose a CSV, TSV or TXT file.");
  }
  if (file.size > config.maxFileBytes)
    throw new HttpError(413, "The file is too large.");
  if (!file.size) throw new HttpError(400, "The file is empty.");
  const sourceBytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      sourceBytes,
    );
  } catch {
    throw new HttpError(400, "Save the file as UTF-8 text, then try again.");
  }
  const contents = inspectPredictionFile(
    text,
    file.name,
    config.fileMode === "predictions",
  );
  if (contents.errors.length)
    throw new HttpError(
      422,
      "Correct the file before submitting.",
      contents.errors,
    );
  const result =
    config.fileMode === "predictions"
      ? validateCsv(text, round, config.unitColumn)
      : contents;
  if (result.errors.length)
    throw new HttpError(
      422,
      "Correct the file before submitting.",
      result.errors,
    );
  const submissionId = services.id();
  const sourceSha256 = await sha256(sourceBytes);
  const timestamp = receivedAt.toISOString();
  const filename = `${config.id}__${round.id}__${teamId}__${timestamp.replaceAll(/[:.]/g, "-")}__${submissionId}.${predictionExtension(file.name)}`;
  const stored = await services.save(filename, text);
  if (stored.bytes !== sourceBytes.byteLength)
    throw new HttpError(503, "The saved file could not be verified.");
  const receipt: Receipt = {
    submissionId,
    competitionId: config.id,
    roundId: round.id,
    forecastDate: round.forecastDate,
    teamId,
    submitter,
    receivedAt: timestamp,
    savedAt: stored.savedAt,
    rowCount: contents.rows.length,
    sourceSha256,
    storedSha256: sourceSha256,
    filename,
    originalFilename:
      file.name.split(/[/\\]/).pop()?.slice(0, 200) ?? "predictions.csv",
    metadataFilename: filename.replace(/\.(csv|tsv|txt)$/, ".receipt.json"),
    mode: config.mode === "demo" ? "demo" : "live",
  };
  // The receipt file is the commit record. A prediction file without it is not scored automatically.
  const metadata = JSON.stringify(receipt, null, 2);
  const committed = await services.save(receipt.metadataFilename, metadata);
  if (committed.bytes !== new TextEncoder().encode(metadata).byteLength)
    throw new HttpError(
      503,
      "The submission record could not be confirmed. Contact the instructor.",
    );
  return { receipt };
}
