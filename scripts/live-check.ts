import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import type { Receipt } from "../src/shared/types";
import { sha256 } from "../src/worker/hash";

const site = "https://kw468.github.io/esai_2026/";
const api = "https://esai-uploader.esai-submission-portal.workers.dev";
const configuration = (await (await fetch(`${api}/api/config`)).json()) as {
  id: string;
  mode: string;
};
if (
  configuration.id !== "esai-uploader-check-20261206" ||
  configuration.mode !== "live"
)
  throw new Error(
    "Live check requires the separate test competition to be open.",
  );
const codes = (await Bun.file(
  resolve(
    import.meta.dir,
    "../../Submission_Admin/participant-codes.secret.json",
  ),
).json()) as Record<string, string>;
const output = resolve(import.meta.dir, "../.local");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 950 } });
const receipts: Receipt[] = [];
const files = [
  "total_delays\n450.5\n",
  "airport,predicted_delay\nBOS,12.5\nJFK,17\n",
];
try {
  await page.goto(site);
  await page.getByText("Uploader connection test", { exact: true }).waitFor();
  await page.locator("#team").fill("1");
  await page.locator("#round").fill("1");
  await page.locator("#submitter").fill("Uploader Test");
  for (const [index, text] of files.entries()) {
    await page.locator("#csv").setInputFiles({
      name: `connection-test-${index + 1}.csv`,
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
    await page.getByText(/data rows? read/).waitFor();
    if (index === 0) {
      await page.locator("#access-code").fill("0000");
      await page.locator("#submit").click();
      await page.getByText("The ID or four-digit code is incorrect.").waitFor();
    }
    await page.locator("#access-code").fill(codes["1"] ?? "");
    const request = page.waitForResponse(
      (r) => r.url() === `${api}/api/submit`,
    );
    await page.locator("#submit").click();
    const response = await request;
    const result = (await response.json()) as {
      receipt?: Receipt;
      error?: string;
    };
    if (response.status() !== 201 || !result.receipt)
      throw new Error(`Submission failed with HTTP ${response.status()}.`);
    const receipt = result.receipt;
    assert.equal(receipt.storedSha256, await sha256(text));
    assert.equal(receipt.competitionId, configuration.id);
    receipts.push(receipt);
    await page
      .getByRole("heading", { name: "Submission received", exact: true })
      .waitFor();
    await page.screenshot({
      path: resolve(output, `live-receipt-${index + 1}.png`),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Prepare another submission" })
      .click();
    await page.getByText("Select your prediction file to check it.").waitFor();
  }
  assert.notEqual(receipts[0]?.submissionId, receipts[1]?.submissionId);
  await page.locator("#round").fill("2");
  await page.getByText("This round is not accepting submissions.").waitFor();
  assert.equal(await page.locator("#submit").isDisabled(), true);
  for (const path of ["/api/files", "/api/submissions", "/api/download"])
    assert.equal((await fetch(`${api}${path}`)).status, 404);
  const form = new FormData();
  form.set("teamId", "1");
  form.set("submitter", "Uploader Test");
  form.set("roundId", "R02");
  form.set("file", new File([files[0] ?? ""], "closed.csv"));
  const denied = await fetch(`${api}/api/submit`, {
    method: "POST",
    headers: {
      Origin: "https://kw468.github.io",
      "X-Participant-ID": "1",
      "X-Participant-Code": codes["1"] ?? "",
    },
    body: form,
  });
  assert.equal(denied.status, 409);
  await writeFile(
    resolve(output, "live-acceptance.json"),
    JSON.stringify(
      { site, api, checkedAt: new Date().toISOString(), receipts },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  console.log(
    "Live browser check passed: wrong code rejected; two different CSV formats saved with receipts; closed round rejected; no file-browsing endpoints.",
  );
} catch {
  console.error(
    "Live browser check did not complete. No credentials were printed; inspect the service or saved private evidence.",
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
