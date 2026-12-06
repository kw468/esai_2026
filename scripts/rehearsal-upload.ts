import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import type { Receipt } from "../src/shared/types";
import { sha256 } from "../src/worker/hash";

const input = process.argv[2];
if (!input)
  throw new Error(
    "Usage: bun scripts/rehearsal-upload.ts PRIVATE_REHEARSAL_DIRECTORY",
  );
const directory = resolve(input);
const manifest = JSON.parse(
  await readFile(resolve(directory, "manifest.json"), "utf8"),
) as {
  competitionId: string;
  entries: { participantId: string; filename: string }[];
};
if (!manifest.competitionId.startsWith("esai-rehearsal-ord-"))
  throw new Error("Expected the separate rehearsal competition.");
const codes = JSON.parse(
  await readFile(
    resolve(
      import.meta.dir,
      "../../Submission_Admin/participant-codes.secret.json",
    ),
    "utf8",
  ),
) as Record<string, string>;
const receiptsPath = resolve(directory, "upload-receipts.json");
if (await Bun.file(receiptsPath).exists())
  throw new Error(
    "Upload receipts already exist. Inspect them before repeating uploads.",
  );
const receipts: Receipt[] = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 950 } });
let activeId = "";
try {
  await page.goto("https://kw468.github.io/esai_2026/");
  const config = await page.evaluate(async () =>
    (
      await fetch(
        "https://esai-uploader.esai-submission-portal.workers.dev/api/config",
        { cache: "no-store" },
      )
    ).json(),
  );
  assert.equal(config.id, manifest.competitionId);
  assert.equal(config.mode, "live");
  await page
    .getByText("ORD upload rehearsal — test submissions", { exact: true })
    .waitFor();
  assert.match(
    (await page.locator("#csv").getAttribute("accept")) ?? "",
    /\.txt/,
  );
  for (const entry of manifest.entries) {
    activeId = entry.participantId;
    await page.locator("#team").fill(entry.participantId);
    await page.locator("#round").fill("1");
    await page
      .locator("#submitter")
      .fill(`Rehearsal Participant ${entry.participantId}`);
    await page.locator("#access-code").fill(codes[entry.participantId] ?? "");
    const contents = await readFile(
      resolve(directory, "files", entry.filename),
    );
    await page
      .locator("#csv")
      .setInputFiles({
        name: entry.filename,
        mimeType: entry.filename.endsWith(".csv") ? "text/csv" : "text/plain",
        buffer: contents,
      });
    await page.getByText(/Check the preview before sending/).waitFor();
    const received = page.waitForResponse((response) =>
      response.url().endsWith("/api/submit"),
    );
    await page.locator("#submit").click();
    const response = await received;
    if (response.status() !== 201)
      throw new Error(`Upload HTTP ${response.status()}`);
    const { receipt } = (await response.json()) as { receipt: Receipt };
    assert.equal(receipt.competitionId, manifest.competitionId);
    assert.equal(receipt.teamId, entry.participantId);
    assert.equal(
      receipt.sourceSha256,
      await sha256(
        contents.buffer.slice(
          contents.byteOffset,
          contents.byteOffset + contents.byteLength,
        ) as ArrayBuffer,
      ),
    );
    receipts.push(receipt);
    await writeFile(receiptsPath, `${JSON.stringify(receipts, null, 2)}\n`, {
      mode: 0o600,
    });
    await page
      .getByRole("heading", { name: "Submission received", exact: true })
      .waitFor();
    if (
      receipts.length % 5 === 0 ||
      receipts.length === manifest.entries.length
    )
      console.log(
        `${receipts.length}/${manifest.entries.length} files saved with confirmed Dropbox receipts.`,
      );
    await page
      .getByRole("button", { name: "Prepare another submission" })
      .click();
    await page.getByText("Select your prediction file to check it.").waitFor();
  }
  console.log(
    "All 31 IDs submitted; ID 1 also submitted a later TXT revision. No access codes printed.",
  );
} catch {
  console.error(
    `Rehearsal stopped at ID ${activeId}. ${receipts.length} confirmed receipts saved privately. Inspect before retrying; a failed response may still have stored a file.`,
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
