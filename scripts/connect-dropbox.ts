import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const appKey = process.argv[2];
if (!appKey || !/^[a-z0-9]{10,40}$/i.test(appKey))
  throw new Error("Usage: bun scripts/connect-dropbox.ts APP_KEY");
const origin = "http://127.0.0.1:8766";
const nonce = randomBytes(32).toString("hex");
const verifier = randomBytes(48).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const authorize = new URL("https://www.dropbox.com/oauth2/authorize");
authorize.search = new URLSearchParams({
  client_id: appKey,
  response_type: "code",
  token_access_type: "offline",
  code_challenge_method: "S256",
  code_challenge: challenge,
  scope: "files.content.write",
}).toString();
const headers = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
};
const html = (body: string): Response =>
  new Response(
    `<!doctype html><meta charset="utf-8"><title>Connect Dropbox</title><style>body{font:18px Arial;max-width:680px;margin:50px auto;padding:20px;color:#00356b}input{width:95%;padding:10px;font-size:18px}button,a{display:inline-block;margin:16px 0;padding:12px}p{line-height:1.5}</style>${body}`,
    { headers },
  );
let completed = false;
let exchanging = false;
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 8766,
  async fetch(request) {
    const url = new URL(request.url);
    if (
      url.origin !== origin ||
      request.headers.get("host") !== "127.0.0.1:8766"
    )
      return new Response("Not allowed", { status: 403 });
    if (completed)
      return html(
        "<h1>Dropbox connected</h1><p>The authorization was saved privately. You can close this tab.</p>",
      );
    if (request.method === "GET" && url.pathname === "/")
      return html(
        `<h1>Connect the uploader to Dropbox</h1><p>1. Open Dropbox and allow your app to write in its app folder.</p><a target="_blank" rel="noopener noreferrer" href="${authorize.toString().replaceAll("&", "&amp;")}">Authorize on Dropbox</a><p>2. Dropbox will show an authorization code. Paste it here, on this computer, and connect. Do not paste it into chat.</p><form method="post" action="/connect"><input type="hidden" name="nonce" value="${nonce}"><label>Dropbox authorization code<input name="code" type="password" autocomplete="off" required maxlength="1024"></label><button>Connect Dropbox</button></form>`,
      );
    if (
      request.method !== "POST" ||
      url.pathname !== "/connect" ||
      (request.headers.get("origin") !== origin &&
        !(
          request.headers.get("origin") === "null" &&
          request.headers.get("sec-fetch-site") === "same-origin"
        ))
    )
      return new Response("Not allowed", { status: 403 });
    if (Number(request.headers.get("content-length") ?? Infinity) > 4096)
      return new Response("Too large", { status: 413 });
    const form = await request.formData();
    if (form.get("nonce") !== nonce || exchanging)
      return new Response("Not allowed", { status: 403 });
    const code = String(form.get("code") ?? "").trim();
    if (!code || code.length > 1024)
      return html("<p>A code is required. Return to the previous page.</p>");
    exchanging = true;
    try {
      const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: appKey,
          code_verifier: verifier,
          code,
        }),
      });
      if (!response.ok)
        throw new Error(`Dropbox returned HTTP ${response.status}.`);
      const data = (await response.json()) as {
        refresh_token?: string;
        scope?: string;
      };
      if (
        !data.refresh_token ||
        !data.scope?.split(" ").includes("files.content.write")
      )
        throw new Error("The app needs files.content.write permission.");
      const directory = resolve(import.meta.dir, "../../Submission_Admin");
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(
        resolve(directory, "dropbox.secret.json"),
        JSON.stringify({
          DROPBOX_APP_KEY: appKey,
          DROPBOX_REFRESH_TOKEN: data.refresh_token,
        }),
        { flag: "wx", mode: 0o600 },
      );
      completed = true;
      console.log(
        "Dropbox offline authorization saved privately. No credential values printed.",
      );
      setTimeout(() => server.stop(), 1000);
      return html(
        "<h1>Dropbox connected</h1><p>The authorization was saved privately. You can close this tab.</p>",
      );
    } catch (error) {
      console.log(
        error instanceof Error ? error.message : "Connection failed.",
      );
      return html(
        "<h1>Connection not completed</h1><p>Return to the previous page and try again, or tell the instructor the connection did not complete. No secret was displayed.</p>",
      );
    } finally {
      exchanging = false;
    }
  },
});
console.log(
  `Open ${origin} to authorize Dropbox. The helper listens only on this computer.`,
);
