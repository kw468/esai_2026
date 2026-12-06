import type { Env, StoredFile } from "./types";
import { HttpError } from "./types";

type Fetcher = (input: string, init: RequestInit) => Promise<Response>;
export function dropboxStore(
  env: Env,
  fetcher: Fetcher = fetch,
): (name: string, csv: string) => Promise<StoredFile> {
  let cached: { token: string; until: number } | undefined;
  const token = async (): Promise<string> => {
    if (cached && Date.now() < cached.until) return cached.token;
    if (!env.DROPBOX_APP_KEY || !env.DROPBOX_REFRESH_TOKEN) {
      throw new HttpError(
        503,
        "The instructor has not connected file storage yet.",
      );
    }
    const response = await fetcher("https://api.dropboxapi.com/oauth2/token", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: env.DROPBOX_REFRESH_TOKEN,
        client_id: env.DROPBOX_APP_KEY,
        ...(env.DROPBOX_APP_SECRET
          ? { client_secret: env.DROPBOX_APP_SECRET }
          : {}),
      }),
    });
    if (!response.ok)
      throw new HttpError(
        503,
        "File storage is unavailable. Contact the instructor.",
      );
    const data = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token || !Number.isFinite(data.expires_in))
      throw new HttpError(503, "File storage is unavailable.");
    cached = {
      token: data.access_token,
      until: Date.now() + Math.max(0, (data.expires_in ?? 0) - 60) * 1000,
    };
    return cached.token;
  };
  return async (name: string, csv: string): Promise<StoredFile> => {
    const destination = env.DROPBOX_DESTINATION ?? "/submissions";
    if (
      !/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(destination) ||
      !/^[A-Za-z0-9_.-]+\.(?:csv|tsv|txt|receipt\.json)$/.test(name)
    ) {
      throw new HttpError(
        503,
        "The instructor must check the storage folder setting.",
      );
    }
    const accessToken = await token();
    const response = await fetcher(
      "https://content.dropboxapi.com/2/files/upload",
      {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/octet-stream",
          "Dropbox-API-Arg": JSON.stringify({
            path: `${destination}/${name}`,
            mode: "add",
            autorename: false,
            strict_conflict: true,
            mute: true,
          }),
        },
        body: csv,
      },
    );
    if (!response.ok) {
      if (response.status === 401) cached = undefined;
      throw new HttpError(
        503,
        "Dropbox has not confirmed this upload. Contact the instructor before resubmitting.",
      );
    }
    const data = (await response.json()) as {
      size?: number;
      server_modified?: string;
    };
    const bytes = new TextEncoder().encode(csv).byteLength;
    if (
      data.size !== bytes ||
      !data.server_modified ||
      !Number.isFinite(Date.parse(data.server_modified))
    ) {
      throw new HttpError(
        503,
        "The storage response could not be verified. Contact the instructor.",
      );
    }
    return { savedAt: data.server_modified, bytes };
  };
}
