import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import type { Receipt } from "../src/shared/types";
import { sha256 } from "../src/worker/hash";

const origin = process.env.PREVIEW_URL ?? "http://127.0.0.1:8787";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw new Error("QA must run against the local demo.");
const qa = resolve(import.meta.dir, "../qa");
await mkdir(qa, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 1000 } });
const browserErrors: string[] = [];
page.on("pageerror", (error) => browserErrors.push(error.message));
try {
  await page.goto(origin);
  await page.getByText("Local demonstration.", { exact: false }).waitFor();
  await page.locator("#team").fill("1");
  await page.locator("#round").fill("1");
  await page.locator("#submitter").fill("Browser Test");
  await page.locator("#access-code").fill("9999");
  await page
    .locator("#csv")
    .setInputFiles(resolve(import.meta.dir, "../examples/demo-invalid.csv"));
  await page.getByText("The file needs corrections.").waitFor();
  assert.equal(await page.locator("#submit").isDisabled(), true);
  assert.match(
    (await page.locator("#errors").textContent()) ?? "",
    /column count/,
  );
  await page
    .locator("#csv")
    .setInputFiles(
      resolve(import.meta.dir, "../examples/demo-predictions.csv"),
    );
  await page.getByText("4 data rows read.", { exact: false }).waitFor();
  await page.screenshot({
    path: resolve(qa, "desktop-ready.png"),
    fullPage: true,
  });
  await page.locator("#submit").click();
  await page.getByText("The ID or four-digit code is incorrect.").waitFor();
  await page.locator("#access-code").fill("1234");
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/submit") && response.status() === 201,
  );
  await page.locator("#submit").click();
  const { receipt } = (await (await responsePromise).json()) as {
    receipt: Receipt;
  };
  await page
    .getByRole("heading", { name: "Demo submission saved locally" })
    .waitFor();
  assert.equal(receipt.rowCount, 4);
  const saved = await readFile(
    resolve(import.meta.dir, "../.local/submissions", receipt.filename),
    "utf8",
  );
  assert.equal(await sha256(saved), receipt.storedSha256);
  assert.match(saved, /ATL,42.5,2/);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download receipt" }).click();
  const download = await downloadPromise;
  await download.saveAs(resolve(qa, "browser-test-receipt.json"));
  assert.equal(
    JSON.parse(await readFile(resolve(qa, "browser-test-receipt.json"), "utf8"))
      .submissionId,
    receipt.submissionId,
  );
  await page.screenshot({
    path: resolve(qa, "desktop-receipt.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Prepare another submission" })
    .click();
  await page.locator("#round").fill("2");
  await page.getByText("This round is not accepting submissions.").waitFor();
  assert.equal(await page.locator("#submit").isDisabled(), true);
  await page.locator("#round").fill("1");
  assert.equal(await page.locator("#template").isVisible(), false);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(qa, "mobile.png"), fullPage: true });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.route("**/api/submit", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"Storage temporarily unavailable."}',
    }),
  );
  await page.locator("#access-code").fill("1234");
  await page
    .locator("#csv")
    .setInputFiles(
      resolve(import.meta.dir, "../examples/demo-predictions.csv"),
    );
  await page.getByText("4 data rows read.", { exact: false }).waitFor();
  await page.locator("#submit").click();
  await page.getByText("Storage temporarily unavailable.").waitFor();
  assert.equal(await page.locator("#receipt").isVisible(), false);
  assert.deepEqual(browserErrors, []);
  console.log(
    "Browser QA passed: invalid file, incorrect code, receipt and exact stored hash, download, closed round, mobile layout, storage failure.",
  );
} finally {
  await browser.close();
}
