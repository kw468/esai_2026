import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import competition from "../config/competition.json";
import { parseResults, rankedStandings } from "../src/results/validation";

const expected = parseResults(
  JSON.parse(
    await readFile(
      resolve(import.meta.dir, "../public/results/results.json"),
      "utf8",
    ),
  ),
);
const directory = resolve(import.meta.dir, "../qa/results-live", expected.mode);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors: string[] = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  const response = await page.goto(
    "https://kw468.github.io/esai_2026/results/?airport=ORD",
  );
  assert.equal(response?.status(), 200);
  await page.locator(".airport-pin").first().waitFor();
  const live = await page.evaluate(async () =>
    (
      await fetch(`./results.json?t=${Date.now()}`, { cache: "no-store" })
    ).json(),
  );
  assert.deepEqual(parseResults(live), expected);
  await page.waitForFunction(
    (count) => document.querySelectorAll("#standings-body tr").length === count,
    expected.standings.length,
  );
  assert.equal(await page.locator("#load-error").isVisible(), false);
  assert.equal(
    await page.locator("#rehearsal-notice").isVisible(),
    expected.mode === "rehearsal",
  );
  assert.equal(await page.locator(".airport-pin").count(), 30);
  const ranks = rankedStandings(expected.standings);
  for (const [index, entry] of ranks.entries()) {
    const row = page.locator("#standings-body tr").nth(index);
    assert.equal(
      await row.getAttribute("data-participant-id"),
      entry.participantId,
    );
    assert.equal(
      await row.locator("td").nth(0).textContent(),
      entry.rank === null ? "—" : String(entry.rank),
    );
    if (entry.value !== null)
      assert.equal(
        await row.locator("td").nth(2).getAttribute("title"),
        String(entry.value),
      );
  }
  assert.equal(await page.locator("#airport-select").inputValue(), "ORD");
  const round = expected.rounds.at(-1);
  const ord = round?.airports.find((airport) => airport.code === "ORD");
  assert.equal(
    await page.locator("#airport-cancellations").textContent(),
    ord ? String(ord.cancellations) : "—",
  );
  if (round) {
    await page
      .getByRole("button", { name: "Departure delay", exact: true })
      .click();
    assert.equal(
      await page
        .locator('[data-metric="departureDelay"]')
        .getAttribute("aria-pressed"),
      "true",
    );
    await page
      .getByRole("button", { name: "Cancellations", exact: true })
      .click();
  } else {
    assert.equal(await page.locator("#standings-empty").isVisible(), true);
    assert.equal(await page.locator("#round-select").isDisabled(), true);
  }
  await page.screenshot({
    path: resolve(directory, "desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: resolve(directory, "mobile.png"),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const config = await page.evaluate(async () =>
    (
      await fetch(
        "https://esai-uploader.esai-submission-portal.workers.dev/api/config",
        { cache: "no-store" },
      )
    ).json(),
  );
  assert.equal(config.id, competition.id);
  assert.equal(config.mode, competition.mode);
  assert.deepEqual(
    config.rounds.map(
      (r: {
        id: string;
        enabled: boolean;
        opensAt: string | null;
        closesAt: string | null;
      }) => ({
        id: r.id,
        enabled: r.enabled,
        opensAt: r.opensAt,
        closesAt: r.closesAt,
      }),
    ),
    competition.rounds.map((r) => ({
      id: r.id,
      enabled: r.enabled,
      opensAt: r.opensAt,
      closesAt: r.closesAt,
    })),
  );
  assert.deepEqual(errors, []);
  console.log(
    `Live Chrome checks passed: ${expected.mode}, ${ranks.length} ranked rows checked, map and mobile layout, uploader matches configured ${competition.mode} state.`,
  );
} finally {
  await browser.close();
}
