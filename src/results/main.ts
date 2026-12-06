import { date, element, numeric, put } from "./dom";
import { AirportMap } from "./map";
import type { MapGeometry, ReleasedRound, ResultsFeed } from "./types";
import { parseResults, rankedStandings } from "./validation";

let feed: ResultsFeed | undefined;
let map: AirportMap | undefined;
let loading = false;
let selected = "";

function renderStandings(round: ReleasedRound | undefined): void {
  if (!feed) return;
  put("overall-label", feed.overallLabel);
  put("overall-description", feed.overallDescription);
  put("selected-score-label", round ? `${round.label} error` : "Round error");
  element("standings-empty").hidden = feed.standings.length > 0;
  element("standings-scroll").hidden = feed.standings.length === 0;
  const body = element<HTMLTableSectionElement>("standings-body");
  body.replaceChildren();
  for (const entry of rankedStandings(feed.standings)) {
    const tr = document.createElement("tr");
    tr.dataset.participantId = entry.participantId;
    tr.classList.toggle("leader", entry.rank === 1);
    tr.classList.toggle("unranked", entry.rank === null);
    const score = round?.scores.find(
      (s) => s.participantId === entry.participantId,
    );
    const overall =
      entry.value === null
        ? entry.status === "incomplete"
          ? "Incomplete"
          : "Pending"
        : numeric(entry.value, 3);
    const roundValue =
      score?.value != null
        ? numeric(score.value, 3)
        : score?.status === "missing"
          ? "Not submitted"
          : "Pending";
    for (const [index, content] of [
      entry.rank === null ? "—" : String(entry.rank),
      entry.participantId,
      overall,
      `${entry.roundsScored} / ${feed.rounds.length}`,
      roundValue,
    ].entries()) {
      const cell = document.createElement("td");
      cell.textContent = content;
      if (index >= 2) cell.className = "numeric";
      if (index === 2 && entry.value !== null) cell.title = String(entry.value);
      if (index === 4 && score?.value != null)
        cell.title = `${score.value} ${round?.unit}`;
      tr.append(cell);
    }
    body.append(tr);
  }
}

function renderRound(): void {
  if (!feed) return;
  const round = feed.rounds.find((r) => r.id === selected);
  element("round-description").hidden = !round;
  if (round) {
    put("round-task", round.task);
    put(
      "round-metric",
      `${round.metricLabel} (${round.unit}). ${round.metricDescription}`,
    );
  }
  renderStandings(round);
  map?.update(round, feed.rounds);
}

function render(): void {
  if (!feed) return;
  element("rehearsal-notice").hidden = feed.mode !== "rehearsal";
  const select = element<HTMLSelectElement>("round-select");
  select.replaceChildren();
  const rounds = [...feed.rounds].sort((a, b) => b.id.localeCompare(a.id));
  if (!rounds.some((r) => r.id === selected)) selected = rounds[0]?.id ?? "";
  for (const round of rounds)
    select.add(
      new Option(`${round.label} · ${date(round.forecastDate)}`, round.id),
    );
  if (!rounds.length) select.add(new Option("No rounds released", ""));
  select.value = selected;
  select.disabled = rounds.length === 0;
  put(
    "updated-at",
    feed.updatedAt
      ? `Updated ${new Date(feed.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}`
      : "No results released",
  );
  renderRound();
}

async function refresh(): Promise<void> {
  if (loading) return;
  loading = true;
  const button = element<HTMLButtonElement>("refresh");
  button.disabled = true;
  try {
    const response = await fetch(`./results.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Results request failed.");
    const next = parseResults(await response.json());
    const oldLatest = feed?.rounds
      .map((r) => r.id)
      .sort()
      .at(-1);
    const followedLatest = !selected || selected === oldLatest;
    feed = next;
    if (followedLatest)
      selected =
        next.rounds
          .map((r) => r.id)
          .sort()
          .at(-1) ?? "";
    element("load-error").hidden = true;
    render();
  } catch {
    put(
      "load-error",
      feed
        ? "Could not refresh. The last loaded results are still displayed; their update time is shown above."
        : "Results could not be loaded. Please try Refresh results.",
    );
    element("load-error").hidden = false;
  } finally {
    loading = false;
    button.disabled = false;
  }
}

async function start(): Promise<void> {
  element("refresh").addEventListener("click", () => void refresh());
  element<HTMLSelectElement>("round-select").addEventListener(
    "change",
    (event) => {
      selected = (event.target as HTMLSelectElement).value;
      renderRound();
    },
  );
  try {
    const response = await fetch("./map.json");
    if (!response.ok) throw new Error("Map request failed.");
    map = new AirportMap((await response.json()) as MapGeometry);
  } catch {
    put(
      "airport-map",
      "The airport map could not be loaded. Refresh this page to retry.",
    );
  }
  await refresh();
  window.setInterval(() => {
    if (!document.hidden) void refresh();
  }, 30_000);
}
void start();
