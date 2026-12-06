import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createApp } from "../src/worker/app";
import { build } from "./build";
import { demoConfig } from "./demo-config";

await build();
const port = Number(process.env.PORT ?? "8787");
const origin = `http://127.0.0.1:${port}`;
const output = resolve(import.meta.dir, "../.local/submissions");
await mkdir(output, { recursive: true });
const app = createApp({
  config: demoConfig(),
  services: {
    now: () => new Date(),
    id: () => crypto.randomUUID(),
    limit: async () => true,
    codeLimit: async () => true,
    save: async (filename, csv) => {
      await writeFile(resolve(output, filename), csv, {
        flag: "wx",
        mode: 0o600,
      });
      return {
        bytes: new TextEncoder().encode(csv).byteLength,
        savedAt: new Date().toISOString(),
      };
    },
  },
});
const staticFiles: Record<string, string> = {
  "index.html": "text/html; charset=utf-8",
  "app.js": "text/javascript; charset=utf-8",
  "styles.css": "text/css; charset=utf-8",
  "responsive.css": "text/css; charset=utf-8",
  "results/index.html": "text/html; charset=utf-8",
  "results/results.css": "text/css; charset=utf-8",
  "results/results.js": "text/javascript; charset=utf-8",
  "results/results.json": "application/json",
  "results/map.json": "application/json",
  "results/map-licenses.txt": "text/plain; charset=utf-8",
};
Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/"))
      return app(request, {
        ALLOWED_ORIGINS: origin,
        PARTICIPANT_CODES: JSON.stringify({ "1": "1234", "2": "5678" }),
      });
    if (url.pathname === "/site-config.json")
      return Response.json(
        { apiBaseUrl: origin },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (url.pathname === "/results")
      return Response.redirect(`${origin}/results/`, 302);
    const name =
      url.pathname === "/"
        ? "index.html"
        : url.pathname === "/results/"
          ? "results/index.html"
          : url.pathname.slice(1);
    if (!(name in staticFiles))
      return new Response("Not found", { status: 404 });
    return new Response(
      await readFile(resolve(import.meta.dir, "../dist/site", name)),
      {
        headers: {
          "Content-Type": staticFiles[name] ?? "",
          "Cache-Control": "no-store",
        },
      },
    );
  },
});
console.log(
  `Local preview: ${origin}\nDemo ID 1: 1234; ID 2: 5678\nUploads stay in ${output}. No Dropbox calls.`,
);
