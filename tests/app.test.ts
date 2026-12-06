import { describe, expect, test } from "bun:test";
import { demoConfig } from "../scripts/demo-config";
import type { Competition, Receipt } from "../src/shared/types";
import { createApp } from "../src/worker/app";
import { sha256 } from "../src/worker/hash";
import { HttpError } from "../src/worker/types";

const now = new Date("2026-12-06T17:00:00Z");
const csv =
  "airport,predicted_delayed_flights,predicted_cancellations\nATL,1.5,0\nBOS,2,0\nJFK,3,1\nLAX,4,0\n";
const env = {
  ALLOWED_ORIGINS: "https://example.github.io",
  PARTICIPANT_CODES: JSON.stringify({ "1": "1234", "2": "5678" }),
};
function setup(
  options: {
    config?: Competition;
    limited?: boolean;
    storageFailure?: boolean;
    metadataFailure?: boolean;
    now?: Date;
  } = {},
) {
  const saved: { filename: string; csv: string }[] = [];
  const app = createApp({
    config: options.config ?? demoConfig(now),
    services: {
      now: () => options.now ?? now,
      id: () => crypto.randomUUID(),
      limit: async () => !options.limited,
      codeLimit: async () => !options.limited,
      save: async (filename, content) => {
        if (options.storageFailure)
          throw new HttpError(503, "File storage unavailable.");
        if (options.metadataFailure && filename.endsWith(".receipt.json"))
          throw new HttpError(503, "Submission record unavailable.");
        saved.push({ filename, csv: content });
        return {
          savedAt: now.toISOString(),
          bytes: new TextEncoder().encode(content).byteLength,
        };
      },
    },
  });
  return { app, saved };
}
function request(
  options: {
    code?: string;
    origin?: string;
    text?: string;
    name?: string;
    team?: string;
    round?: string;
    filename?: string;
  } = {},
): Request {
  const form = new FormData();
  form.set("teamId", options.team ?? "1");
  form.set("submitter", options.name ?? "Test Student");
  form.set("roundId", options.round ?? "R01");
  form.set(
    "file",
    new File(
      [options.text ?? csv],
      options.filename ?? "../../spoofed-team.csv",
      {
        type: "text/csv",
      },
    ),
  );
  return new Request("https://worker.example/api/submit", {
    method: "POST",
    body: form,
    headers: {
      Origin: options.origin ?? env.ALLOWED_ORIGINS,
      "X-Participant-ID": options.team ?? "1",
      "X-Participant-Code": options.code ?? "1234",
    },
  });
}
describe("submission service", () => {
  test("accepts, records authoritative metadata, generates filename, returns receipt", async () => {
    const { app, saved } = setup();
    const response = await app(request(), env);
    expect(response.status).toBe(201);
    const { receipt } = (await response.json()) as { receipt: Receipt };
    expect(receipt.rowCount).toBe(4);
    expect(receipt.receivedAt).toBe(now.toISOString());
    expect(receipt.teamId).toBe("1");
    expect(receipt.filename).not.toContain("spoofed");
    expect(receipt.filename).not.toContain("/");
    expect(receipt.sourceSha256).toHaveLength(64);
    expect(saved[0]?.csv).toBe(csv);
    expect(JSON.parse(saved[1]?.csv ?? "{}").submitter).toBe("Test Student");
    expect(saved[0]?.csv).toContain("ATL,1.5,0");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      env.ALLOWED_ORIGINS,
    );
  });
  test("receipt hashes original bytes, including a UTF-8 BOM", async () => {
    const { app, saved } = setup();
    const original = `\uFEFF${csv}`;
    const response = await app(request({ text: original }), env);
    expect(response.status).toBe(201);
    const { receipt } = (await response.json()) as { receipt: Receipt };
    expect(receipt.sourceSha256).toBe(await sha256(original));
    expect(receipt.sourceSha256).not.toBe(await sha256(csv));
    expect(receipt.storedSha256).toBe(await sha256(saved[0]?.csv ?? ""));
  });
  test("repeat uploads are retained separately; no overwrite", async () => {
    const { app, saved } = setup();
    await app(request(), env);
    await app(request(), env);
    expect(saved).toHaveLength(4);
    expect(saved[0]?.filename).not.toBe(saved[2]?.filename);
  });
  test("another participant's code cannot authenticate this ID", async () => {
    const { app, saved } = setup();
    expect((await app(request({ team: "1", code: "5678" }), env)).status).toBe(
      401,
    );
    expect((await app(request({ team: "2", code: "5678" }), env)).status).toBe(
      201,
    );
    expect(saved).toHaveLength(2);
  });
  test("authenticated header ID must match the multipart ID", async () => {
    const { app, saved } = setup();
    const req = request();
    req.headers.set("X-Participant-ID", "2");
    req.headers.set("X-Participant-Code", "5678");
    expect((await app(req, env)).status).toBe(400);
    expect(saved).toHaveLength(0);
  });
  test("open format accepts a single total without inventing airport requirements", async () => {
    const { app, saved } = setup();
    const total = "total_delays\n450.5\n";
    expect((await app(request({ text: total }), env)).status).toBe(201);
    expect(saved[0]?.csv).toBe(total);
  });
  test("text and tabular layouts preserve original bytes and file extensions", async () => {
    for (const [filename, text] of [
      ["forecast.txt", "\uFEFFORD: 12\r\n"],
      ["forecast.tsv", "airport\tforecast\nORD\t12\n"],
      ["forecast.csv", "ORD,12\n"],
    ]) {
      const { app, saved } = setup();
      const response = await app(request({ filename, text }), env);
      expect(response.status).toBe(201);
      const { receipt } = (await response.json()) as { receipt: Receipt };
      expect(saved[0]?.csv).toBe(text);
      expect(receipt.filename.endsWith(`.${filename?.split(".").at(-1)}`)).toBe(
        true,
      );
      expect(receipt.storedSha256).toBe(await sha256(text ?? ""));
      expect(receipt.metadataFilename.endsWith(".receipt.json")).toBe(true);
    }
    const { app } = setup();
    expect(
      (await app(request({ filename: "forecast.xlsx", text: "ORD,12" }), env))
        .status,
    ).toBe(400);
    const strict = setup({
      config: { ...demoConfig(now), fileMode: "predictions" },
    });
    expect(
      (
        await strict.app(
          request({ filename: "forecast.txt", text: "ORD: 12" }),
          env,
        )
      ).status,
    ).toBe(422);
  });
  test("no success if raw file is saved but metadata commit fails", async () => {
    const { app, saved } = setup({ metadataFailure: true });
    const response = await app(request(), env);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('"receipt":');
    expect(saved).toHaveLength(1);
  });
  test("incorrect code, untrusted origin and unknown team write nothing", async () => {
    const { app, saved } = setup();
    expect((await app(request({ code: "wrong" }), env)).status).toBe(401);
    expect(
      (await app(request({ origin: "https://evil.example" }), env)).status,
    ).toBe(403);
    expect((await app(request({ origin: "null" }), env)).status).toBe(403);
    expect((await app(request({ team: "../TEAM99" }), env)).status).toBe(401);
    expect(saved).toHaveLength(0);
  });
  test("name does not permit HTML or spreadsheet formula injection", async () => {
    const { app } = setup();
    expect((await app(request({ name: "=HYPERLINK()" }), env)).status).toBe(
      400,
    );
    expect((await app(request({ name: "<script>" }), env)).status).toBe(400);
  });
  test("round deadlines are enforced by server, not browser clock", async () => {
    const initial = demoConfig(now);
    const config = {
      ...initial,
      rounds: initial.rounds.map((r, i) =>
        i === 0 ? { ...r, closesAt: now.toISOString() } : r,
      ),
    };
    const round = config.rounds[0];
    const { app, saved } = setup({
      config,
      now: new Date(round?.closesAt ?? ""),
    });
    expect((await app(request(), env)).status).toBe(409);
    expect(saved).toHaveLength(0);
    expect((await setup().app(request({ round: "R02" }), env)).status).toBe(
      409,
    );
  });
  test("draft mode and missing secrets fail closed", async () => {
    const config = { ...demoConfig(now), mode: "draft" as const };
    expect((await setup({ config }).app(request(), env)).status).toBe(503);
    expect(
      (await setup().app(request(), { ALLOWED_ORIGINS: env.ALLOWED_ORIGINS }))
        .status,
    ).toBe(503);
  });
  test("rejects empty, invalid, oversized files including streaming bodies", async () => {
    const { app, saved } = setup();
    expect((await app(request({ text: "" }), env)).status).toBe(400);
    expect((await app(request({ text: "a,b\n1,2,3\n" }), env)).status).toBe(
      422,
    );
    expect(
      (await app(request({ text: "a".repeat(1100000) }), env)).status,
    ).toBe(413);
    expect(saved).toHaveLength(0);
  });
  test("storage failure never returns a success receipt", async () => {
    const { app, saved } = setup({ storageFailure: true });
    const response = await app(request(), env);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("receipt");
    expect(saved).toHaveLength(0);
  });
  test("rate limit includes Retry-After", async () => {
    const response = await setup({ limited: true }).app(request(), env);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
  });
  test("config is public but never contains credentials; no browse/download endpoint", async () => {
    const { app } = setup();
    const response = await app(
      new Request("https://worker.example/api/config"),
      env,
    );
    const body = await response.text();
    expect(body).not.toContain(env.PARTICIPANT_CODES);
    expect(body).not.toContain("DROPBOX");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    for (const path of [
      "/api/files",
      "/api/submissions",
      "/api/download",
      "/.env",
    ]) {
      expect(
        (await app(new Request(`https://worker.example${path}`), env)).status,
      ).toBe(404);
    }
  });
  test("preflight allows only the configured origin", async () => {
    const { app } = setup();
    const response = await app(
      new Request("https://worker.example/api/submit", {
        method: "OPTIONS",
        headers: { Origin: env.ALLOWED_ORIGINS },
      }),
      env,
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain(
      "X-Participant-Code",
    );
    expect(response.headers.get("Access-Control-Allow-Credentials")).toBeNull();
  });
});
