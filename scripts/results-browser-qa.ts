import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import type {
  AirportOutcome,
  ResultsFeed,
  RoundScore,
} from "../src/results/types";
import { parseResults } from "../src/results/validation";

const origin = process.env.PREVIEW_URL ?? "http://127.0.0.1:8787";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw new Error("Results QA runs on localhost only.");
const directory = resolve(import.meta.dir, "../qa/results");
await mkdir(directory, { recursive: true });
const readOutcomes = async (day: number): Promise<AirportOutcome[]> => {
  const source = JSON.parse(
    await readFile(
      resolve(
        import.meta.dir,
        `../.local/airport-outcomes-2026-09-${day}.json`,
      ),
      "utf8",
    ),
  ) as { airports: AirportOutcome[] };
  return source.airports;
};
const scores = (round: number): RoundScore[] =>
  Array.from({ length: 31 }, (_, index) => ({
    participantId: String(index + 1),
    value:
      index === 30
        ? null
        : index === 6 || index === 21
          ? 1 + round
          : 5 + ((index * 7) % 31) / 3 + round,
    status: index === 30 ? "missing" : "scored",
  }));
const firstScores = scores(1);
const secondScores = scores(2);
const feed: ResultsFeed = {
  version: 1,
  mode: "competition",
  updatedAt: "2026-12-06T18:00:00Z",
  overallLabel: "Cumulative error",
  overallDescription:
    "LOCAL PREVIEW · Example participant scores; real airport outcomes. This preview is not published.",
  standings: firstScores.map((s) => ({
    participantId: s.participantId,
    value: s.value,
    roundsScored: s.value === null ? 0 : 1,
    status: s.value === null ? "incomplete" : "ranked",
  })),
  rounds: [
    {
      id: "R01",
      label: "Round 1",
      forecastDate: "2026-09-24",
      releasedAt: "2026-12-06T18:00:00Z",
      task: "Predict cancelled departures by airport",
      metricLabel: "Total absolute error",
      metricDescription:
        "Add the absolute prediction errors across the requested airports.",
      unit: "flights",
      scores: firstScores,
      airports: await readOutcomes(24),
    },
  ],
};
parseResults(feed);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto(`${origin}/results/`);
  await page
    .getByText("Standings will appear after the first round.")
    .waitFor();
  await page.locator(".airport-pin").first().waitFor();
  assert.equal(await page.locator(".airport-pin").count(), 30);
  assert.equal(await page.locator("#round-select").isDisabled(), true);
  assert.equal(await page.locator("#airport-cancellations").textContent(), "—");
  await page.screenshot({
    path: resolve(directory, "empty-desktop.png"),
    fullPage: true,
  });
  await page.route("**/results/results.json?*", (route) =>
    route.fulfill({ json: feed }),
  );
  await page.getByRole("button", { name: "Refresh results" }).click();
  await page.locator("#standings-body tr").first().waitFor();
  assert.equal(
    await page
      .locator("#standings-body tr")
      .first()
      .getAttribute("data-participant-id"),
    "7",
  );
  assert.equal(await page.locator("#standings-body tr.leader").count(), 2);
  assert.equal(await page.locator("#standings-body tr.unranked").count(), 1);
  assert.equal(await page.locator("#round-select").inputValue(), "R01");
  assert.match(
    await page.locator("#round-metric").innerText(),
    /Total absolute error \(flights\)/,
  );
  const atl = feed.rounds[0]?.airports.find((a) => a.code === "ATL");
  assert.equal(
    await page.locator("#airport-cancellations").innerText(),
    String(atl?.cancellations),
  );
  await page
    .getByRole("button", { name: "Departure delay", exact: true })
    .click();
  assert.equal(
    await page
      .locator('[data-metric="departureDelay"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  await page.locator('[data-airport="JFK"] text').click();
  assert.equal(await page.locator("#airport-select").inputValue(), "JFK");
  assert.equal(
    await page.locator("#airport-heading").innerText(),
    "New York JFK",
  );
  await page.locator('[data-airport="BOS"]').focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#airport-select").inputValue(), "BOS");
  const before = await page.locator("#standings-body").innerText();
  feed.rounds.push({
    id: "R02",
    label: "Round 2",
    forecastDate: "2026-09-25",
    releasedAt: "2026-12-06T18:00:00Z",
    task: "Predict average arrival and departure delay by airport",
    metricLabel: "Arrival RMSE + departure RMSE",
    metricDescription:
      "Calculate each RMSE across the requested airports, then add the two.",
    unit: "minutes",
    scores: secondScores,
    airports: await readOutcomes(25),
  });
  feed.standings = feed.standings.map((s, index) => ({
    ...s,
    value:
      s.value === null ? null : s.value + (secondScores[index]?.value ?? 0),
    roundsScored: s.value === null ? 0 : 2,
  }));
  parseResults(feed);
  await page.getByRole("button", { name: "Refresh results" }).click();
  await page.waitForFunction(
    () =>
      (document.getElementById("round-select") as HTMLSelectElement).value ===
      "R02",
  );
  assert.notEqual(await page.locator("#standings-body").innerText(), before);
  assert.match(
    await page.locator("#round-metric").innerText(),
    /Arrival RMSE \+ departure RMSE \(minutes\)/,
  );
  await page.locator("#airport-select").selectOption("ATL");
  await page
    .getByRole("button", { name: "Cancellations", exact: true })
    .click();
  await page.screenshot({
    path: resolve(directory, "preview-desktop.png"),
    fullPage: true,
  });
  await page.locator("#round-select").selectOption("R01");
  assert.match(await page.locator("#map-date").innerText(), /September 24/);
  await page.getByRole("button", { name: "Refresh results" }).click();
  assert.equal(await page.locator("#round-select").inputValue(), "R01");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.screenshot({
    path: resolve(directory, "preview-mobile.png"),
    fullPage: true,
  });
  await page
    .locator(".map-panel")
    .screenshot({ path: resolve(directory, "mobile-map.png") });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.getByText("Airport outcomes as a table", { exact: true }).click();
  assert.equal(await page.locator("#airport-table-body tr").count(), 30);
  const count = await page.locator("#standings-body tr").count();
  await page.unroute("**/results/results.json?*");
  await page.route("**/results/results.json?*", (route) =>
    route.fulfill({ json: { ...feed, names: { "1": "Must not display" } } }),
  );
  await page.getByRole("button", { name: "Refresh results" }).click();
  await page.locator("#load-error").waitFor({ state: "visible" });
  assert.equal(await page.locator("#standings-body tr").count(), count);
  assert.equal(
    await page.getByText("Must not display", { exact: true }).count(),
    0,
  );
  assert.deepEqual(errors, []);
  const publicFeed = JSON.parse(
    await readFile(
      resolve(import.meta.dir, "../public/results/results.json"),
      "utf8",
    ),
  ) as ResultsFeed;
  assert.equal(publicFeed.rounds.length, 0);
  console.log(
    "Results Chrome QA passed: empty public page; private real-data preview; score order/ties; missing scores; round updates; map controls; keyboard selection; mobile; invalid-feed retention. Preview outcomes were never written to the public build.",
  );
} finally {
  await browser.close();
}
