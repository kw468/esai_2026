import type { CsvContents } from "../shared/open-csv";
import type {
  Competition,
  Prediction,
  PublicRound,
  Receipt,
} from "../shared/types";

export function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing interface element ${id}`);
  return found as T;
}
export function node<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
): HTMLElementTagNameMap[K] {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  return item;
}
export function download(name: string, contents: string, type: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = node("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function dateLabel(iso: string, includeTime = false): string {
  return new Intl.DateTimeFormat(
    "en-US",
    includeTime
      ? { dateStyle: "medium", timeStyle: "short" }
      : { dateStyle: "long", timeZone: "UTC" },
  ).format(new Date(iso));
}
export function errors(messages: readonly string[]): void {
  const box = element("errors");
  box.replaceChildren();
  box.hidden = !messages.length;
  const list = node("ul");
  for (const message of messages) list.append(node("li", message));
  box.append(list);
}
export function showRound(round: PublicRound, config: Competition): void {
  const box = element("round-details");
  box.replaceChildren();
  const badge = node(
    "span",
    {
      open: "Uploader available",
      closed: "Closed",
      upcoming: "Not open yet",
      draft: "Not yet configured",
    }[round.status],
  );
  badge.className = "status-label";
  box.append(badge);
  const dl = node("dl");
  dl.className = "round-meta";
  const pair = (label: string, value: string): void => {
    const group = node("div");
    group.append(node("dt", label), node("dd", value));
    dl.append(group);
  };
  pair("Forecast date", dateLabel(round.forecastDate));
  if (config.fileMode === "open") {
    box.append(dl);
    box.append(
      node(
        "p",
        "Submit for the round assigned by your instructor. The uploader stays available; the instructor announces when scoring begins.",
      ),
    );
    box.append(
      node(
        "p",
        "Only your latest accepted file received before that round’s scoring cutoff counts. Later uploads do not replace it. Keep all predictions for the round in one file.",
      ),
    );
    element("template").hidden = true;
    return;
  }
  pair(
    `${config.unitLabel}s required`,
    round.units.length ? String(round.units.length) : "To be announced",
  );
  if (round.closesAt) {
    pair("Submission deadline (your time)", dateLabel(round.closesAt, true));
    pair(
      "Deadline in UTC",
      new Date(round.closesAt).toISOString().slice(0, 16).replace("T", " ") +
        " UTC",
    );
  }
  box.append(dl);
  if (round.targets.length) {
    const columns = node("ul");
    columns.className = "columns";
    for (const [column, label] of [
      [config.unitColumn, config.unitLabel],
      ...round.targets.map((target) => [target.column, target.label]),
    ]) {
      const li = node("li");
      li.append(node("code", column), node("span", label));
      columns.append(li);
    }
    box.append(node("strong", "CSV columns"), columns);
  }
  if (round.units.length) {
    const detail = node("details");
    const list = node("p", round.units.join(", "));
    list.className = "unit-list";
    detail.append(
      node("summary", `View required ${config.unitLabel.toLowerCase()}s`),
      list,
    );
    box.append(detail);
  }
  element<HTMLButtonElement>("template").disabled =
    !round.units.length || !round.targets.length;
}
export function showPreview(
  predictions: readonly Prediction[],
  round: PublicRound,
  config: Competition,
): void {
  const box = element("preview");
  box.replaceChildren();
  box.hidden = !predictions.length;
  if (!predictions.length) return;
  box.append(
    node(
      "p",
      `Preview: ${Math.min(5, predictions.length)} of ${predictions.length} rows`,
    ),
  );
  const table = node("table");
  const head = node("thead");
  const row = node("tr");
  for (const name of [
    config.unitColumn,
    ...round.targets.map((target) => target.column),
  ]) {
    const cell = node("th");
    cell.scope = "col";
    cell.append(node("code", name));
    row.append(cell);
  }
  head.append(row);
  table.append(head);
  const body = node("tbody");
  for (const prediction of predictions.slice(0, 5)) {
    const tr = node("tr");
    tr.append(node("td", prediction.unit));
    for (const target of round.targets)
      tr.append(node("td", String(prediction.values[target.column])));
    body.append(tr);
  }
  table.append(body);
  box.append(table);
}
export function showReceipt(receipt: Receipt): void {
  element("submission-form").hidden = true;
  element("receipt").hidden = false;
  element("receipt-title").textContent =
    receipt.mode === "demo"
      ? "Demo submission saved locally"
      : "Submission received";
  const details = element("receipt-details");
  details.replaceChildren();
  const pairs = [
    ["Participant ID", receipt.teamId],
    ["Submitted by", receipt.submitter],
    ["Round", String(Number(receipt.roundId.slice(1)))],
    ["File", receipt.originalFilename],
    ["Forecast date", dateLabel(receipt.forecastDate)],
    ["Rows received", String(receipt.rowCount)],
    ["Received", dateLabel(receipt.receivedAt, true)],
    ["Receipt ID", receipt.submissionId],
  ];
  for (const [label, value] of pairs) {
    details.append(node("dt", label), node("dd", value));
  }
  element("receipt").focus();
}

export function showCsvPreview(contents: CsvContents): void {
  const box = element("preview");
  box.replaceChildren(
    node(
      "p",
      `Preview: ${Math.min(5, contents.rows.length)} of ${contents.rows.length} rows`,
    ),
  );
  box.hidden = false;
  const table = node("table");
  const head = node("thead");
  const heading = node("tr");
  for (const name of contents.headers) {
    const th = node("th", name);
    th.scope = "col";
    heading.append(th);
  }
  head.append(heading);
  table.append(head);
  const body = node("tbody");
  for (const row of contents.rows.slice(0, 5)) {
    const tr = node("tr");
    for (const value of row) tr.append(node("td", value));
    body.append(tr);
  }
  table.append(body);
  box.append(table);
}

export function showTextPreview(text: string): void {
  const box = element("preview");
  const pre = node("pre", text.slice(0, 4000));
  pre.style.whiteSpace = "pre-wrap";
  pre.style.overflowWrap = "anywhere";
  pre.style.fontFamily = '"Courier New", monospace';
  box.replaceChildren(
    node(
      "p",
      text.length > 4000 ? "Preview: first 4,000 characters" : "File preview",
    ),
    pre,
  );
  box.hidden = false;
}
