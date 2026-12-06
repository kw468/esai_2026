import configuration from "../../config/competition.json";
import type { Competition } from "../shared/types";
import { createApp } from "./app";
import { dropboxStore } from "./dropbox";
import type { Env } from "./types";

const config = configuration as Competition;
if (config.mode !== "draft" && config.mode !== "live") {
  throw new Error("The deployed Worker requires draft/live configuration.");
}
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const app = createApp({
      config,
      services: {
        now: () => new Date(),
        id: () => crypto.randomUUID(),
        save: dropboxStore(env),
        limit: async (key) =>
          env.UPLOAD_RATE_LIMITER
            ? (await env.UPLOAD_RATE_LIMITER.limit({ key })).success
            : false,
        codeLimit: async (key) =>
          env.CODE_RATE_LIMITER
            ? (await env.CODE_RATE_LIMITER.limit({ key })).success
            : false,
      },
    });
    return app(request, env);
  },
};
