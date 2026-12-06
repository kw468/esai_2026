import type { PublicConfig } from "../shared/types";
import { assertCompetition, roundStatus } from "../shared/validation";
import { authenticate } from "./auth";
import { acceptSubmission } from "./submission";
import type { Dependencies, Env } from "./types";
import { HttpError } from "./types";

export function createApp({
  config,
  services,
}: Dependencies): (request: Request, env: Env) => Promise<Response> {
  assertCompetition(config);
  return async (request, env) => {
    const origin = request.headers.get("Origin") ?? "";
    const origins = (env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    const allowed = origin !== "null" && origins.includes(origin);
    const headers: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    };
    if (allowed) headers["Access-Control-Allow-Origin"] = origin;
    const json = (value: unknown, status = 200): Response =>
      new Response(JSON.stringify(value), { status, headers });
    const path = new URL(request.url).pathname;
    try {
      if (request.method === "OPTIONS") {
        if (!allowed)
          return json({ error: "This site is not allowed to submit." }, 403);
        return new Response(null, {
          status: 204,
          headers: {
            ...headers,
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers":
              "Content-Type, X-Participant-ID, X-Participant-Code",
            "Access-Control-Max-Age": "600",
          },
        });
      }
      if (request.method === "GET" && path === "/api/config") {
        const now = services.now();
        const published: PublicConfig = {
          ...config,
          serverTime: now.toISOString(),
          rounds: config.rounds.map((round) => ({
            ...round,
            status: roundStatus(round, config.mode, now),
          })),
        };
        return json(published);
      }
      if (path !== "/api/submit" || request.method !== "POST")
        return json({ error: "Not found." }, 404);
      if (!allowed)
        return json(
          { error: "Open the uploader from the course website." },
          403,
        );
      if (
        !(await services.limit(
          request.headers.get("CF-Connecting-IP") ?? "local",
        ))
      ) {
        return new Response(
          JSON.stringify({
            error: "Too many upload attempts. Please wait a minute.",
          }),
          { status: 429, headers: { ...headers, "Retry-After": "60" } },
        );
      }
      if (config.mode === "draft")
        throw new HttpError(503, "The instructor has not opened submissions.");
      const participantId = await authenticate(request, env, config, services);
      return json(
        await acceptSubmission(request, config, services, participantId),
        201,
      );
    } catch (error) {
      if (error instanceof HttpError)
        return json(
          { error: error.message, details: error.details },
          error.status,
        );
      console.error(
        "Submission processing failed",
        error instanceof Error ? error.name : "UnknownError",
      );
      return json(
        {
          error:
            "We could not confirm this submission. Contact the instructor before trying again.",
        },
        503,
      );
    }
  };
}
