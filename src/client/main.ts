import {
  inspectPredictionFile,
  predictionExtension,
} from "../shared/prediction-file";
import type { PublicConfig, PublicRound, Receipt } from "../shared/types";
import { templateCsv, validateCsv } from "../shared/validation";
import {
  download,
  element,
  errors,
  node,
  showCsvPreview,
  showPreview,
  showReceipt,
  showRound,
  showTextPreview,
} from "./ui";

let config: PublicConfig | undefined;
let apiBase = "";
let fileIsValid = false;
let checking = 0;
let busy = false;
let latestReceipt: Receipt | undefined;
const form = element<HTMLFormElement>("submission-form");
const roundInput = element<HTMLInputElement>("round");
const teamInput = element<HTMLInputElement>("team");
const fileInput = element<HTMLInputElement>("csv");
const submitButton = element<HTMLButtonElement>("submit");
const fields = element<HTMLFieldSetElement>("form-fields");
const currentRound = (): PublicRound | undefined =>
  config?.rounds.find(
    (round) => round.id === `R${roundInput.value.padStart(2, "0")}`,
  );
function refreshSubmit(): void {
  submitButton.disabled =
    busy ||
    !fileIsValid ||
    !config?.teams.includes(teamInput.value) ||
    currentRound()?.status !== "open" ||
    !form.checkValidity();
}
async function checkFile(): Promise<void> {
  const version = ++checking;
  const round = currentRound();
  const file = fileInput.files?.[0];
  fileIsValid = false;
  element("submit-hint").textContent = "Check the file before submitting.";
  errors([]);
  element("preview").hidden = true;
  refreshSubmit();
  const status = element("file-status");
  status.classList.remove("valid");
  if (!config || !round) {
    status.textContent = "Enter a round number from 1 to 7.";
    element("round-details").textContent =
      "Enter the round number announced in class.";
    return;
  }
  showRound(round, config);
  if (round.status !== "open") {
    status.textContent = "This round is not accepting submissions.";
    return;
  }
  if (!file) {
    status.textContent = "Select your prediction file to check it.";
    return;
  }
  if (file.size > config.maxFileBytes) {
    errors(["This file is too large. Upload predictions only."]);
    return;
  }
  if (!predictionExtension(file.name)) {
    errors(["Save your predictions as a .csv, .tsv or .txt file."]);
    return;
  }
  if (!file.size) {
    errors(["This file is empty. Save a local copy and select it again."]);
    return;
  }
  status.textContent = "Checking rows and prediction values…";
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(
      await file.arrayBuffer(),
    );
    if (version !== checking) return;
    const contents = inspectPredictionFile(
      text,
      file.name,
      config.fileMode === "predictions",
    );
    const result =
      config.fileMode === "open" || contents.errors.length
        ? contents
        : validateCsv(text, round, config.unitColumn);
    errors(result.errors);
    if (result.errors.length) {
      status.textContent = "The file needs corrections.";
      return;
    }
    fileIsValid = true;
    status.classList.add("valid");
    const unit = contents.kind === "text" ? "text line" : "data row";
    status.textContent = `${contents.rows.length} ${unit}${contents.rows.length === 1 ? "" : "s"} read. Check the preview before sending.`;
    if (config.fileMode === "open") {
      if (contents.kind === "text") showTextPreview(contents.text);
      else showCsvPreview(contents);
    } else
      showPreview(
        validateCsv(text, round, config.unitColumn).predictions,
        round,
        config,
      );
    element("submit-hint").textContent =
      "Ready to send. Accuracy is scored after the round.";
  } catch {
    if (version !== checking) return;
    errors([
      "Cannot read this file. Save a local UTF-8 CSV, TSV or TXT file and try again.",
    ]);
    status.textContent = "File not checked.";
  } finally {
    refreshSubmit();
  }
}
async function loadConfig(): Promise<void> {
  const site = (await (
    await fetch("./site-config.json", { cache: "no-store" })
  ).json()) as { apiBaseUrl?: string };
  if (!site.apiBaseUrl)
    throw new Error(
      "This page is not connected yet. The instructor must configure the submission service.",
    );
  const url = new URL(site.apiBaseUrl, location.href);
  if (
    url.protocol !== "https:" &&
    !["localhost", "127.0.0.1"].includes(url.hostname)
  )
    throw new Error("The submission service must use HTTPS.");
  apiBase = url.origin;
  const response = await fetch(`${apiBase}/api/config`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error(
      "The submission service is unavailable. Please contact the instructor.",
    );
  config = (await response.json()) as PublicConfig;
  element("competition-title").textContent = config.title;
  element("demo-banner").hidden = config.mode !== "demo";
  teamInput.max = String(Math.max(...config.teams.map(Number)));
  roundInput.max = String(config.rounds.length);
  fields.disabled = false;
  const connection = element("connection");
  const open = config.rounds.some((round) => round.status === "open");
  connection.hidden = open;
  connection.textContent =
    config.mode === "draft"
      ? "Submissions are not open yet."
      : "No round is currently open. Refresh when your instructor opens the next round.";
  element("file-help").textContent =
    `Upload a CSV, TSV or TXT file (up to ${Math.round(config.maxFileBytes / 1024)} KB), following this round's instructions.`;
  await checkFile();
}
form.addEventListener("input", refreshSubmit);
roundInput.addEventListener("input", () => {
  void checkFile();
});
fileInput.addEventListener("change", () => {
  void checkFile();
});
element("template").addEventListener("click", () => {
  const round = currentRound();
  if (round && config)
    download(
      `${config.id}_${round.id}_template.csv`,
      templateCsv(round, config.unitColumn),
      "text/csv",
    );
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || !fileIsValid || !config || !form.reportValidity()) return;
  const file = fileInput.files?.[0];
  if (!file) return;
  busy = true;
  fields.disabled = true;
  submitButton.textContent = "Sending…";
  errors([]);
  const data = new FormData();
  data.set("teamId", teamInput.value);
  data.set("submitter", element<HTMLInputElement>("submitter").value);
  data.set("roundId", currentRound()?.id ?? "");
  data.set("file", file);
  try {
    const response = await fetch(`${apiBase}/api/submit`, {
      method: "POST",
      body: data,
      headers: {
        "X-Participant-ID": teamInput.value,
        "X-Participant-Code": element<HTMLInputElement>("access-code").value,
      },
      signal: AbortSignal.timeout(45000),
    });
    const result = (await response.json()) as {
      receipt?: Receipt;
      error?: string;
      details?: string[];
    };
    if (!response.ok || !result.receipt) {
      errors([
        result.error ?? "Submission was not confirmed.",
        ...(result.details ?? []),
      ]);
      if (response.status === 409) {
        fileIsValid = false;
        element("file-status").textContent =
          "The round has closed. Refresh to see current rounds.";
      }
      return;
    }
    latestReceipt = result.receipt;
    element<HTMLInputElement>("access-code").value = "";
    showReceipt(result.receipt);
  } catch {
    errors([
      "Receipt not confirmed. The file may have reached the server. Contact the instructor before trying again.",
    ]);
  } finally {
    busy = false;
    fields.disabled = false;
    submitButton.textContent = "Submit predictions";
    refreshSubmit();
  }
});
element("download-receipt").addEventListener("click", () => {
  if (latestReceipt)
    download(
      `receipt_${latestReceipt.teamId}_${latestReceipt.roundId}_${latestReceipt.submissionId}.json`,
      JSON.stringify(latestReceipt, null, 2),
      "application/json",
    );
});
element("another").addEventListener("click", () => {
  element("receipt").hidden = true;
  form.hidden = false;
  fileInput.value = "";
  void loadConfig().catch(showConnectionError);
});
window.addEventListener("beforeunload", (event) => {
  if (busy) {
    event.preventDefault();
    event.returnValue = "";
  }
});
function showConnectionError(error: unknown): void {
  const connection = element("connection");
  connection.hidden = false;
  connection.replaceChildren(
    node("p", error instanceof Error ? error.message : "Could not connect."),
  );
  const retry = node("button", "Try connecting again");
  retry.className = "secondary";
  retry.type = "button";
  retry.addEventListener("click", () => {
    void loadConfig().catch(showConnectionError);
  });
  connection.append(retry);
  fields.disabled = true;
}
void loadConfig().catch(showConnectionError);
