import { describe, expect, test } from "bun:test";
import { dropboxStore } from "../src/worker/dropbox";

const env = {
  DROPBOX_APP_KEY: "test-key",
  DROPBOX_APP_SECRET: "test-secret",
  DROPBOX_REFRESH_TOKEN: "test-refresh",
  DROPBOX_DESTINATION: "/submissions",
};
describe("Dropbox adapter (mocked HTTP; no real account)", () => {
  test("refreshes token; writes only a generated file; validates returned byte count", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const save = dropboxStore(env, async (url, init) => {
      calls.push({ url, init });
      if (url.includes("oauth2"))
        return Response.json({
          access_token: "secret-token",
          expires_in: 14400,
        });
      return Response.json({
        size: 4,
        server_modified: "2026-12-06T17:00:01Z",
      });
    });
    expect((await save("test.csv", "x\n1\n")).bytes).toBe(4);
    expect((await save("test2.csv", "x\n2\n")).bytes).toBe(4);
    expect(calls).toHaveLength(3);
    const upload = calls[1];
    const args = JSON.parse(
      new Headers(upload?.init.headers).get("Dropbox-API-Arg") ?? "{}",
    );
    expect(args).toEqual({
      path: "/submissions/test.csv",
      mode: "add",
      autorename: false,
      strict_conflict: true,
      mute: true,
    });
    expect(upload?.init.body).toBe("x\n1\n");
  });
  test("rejects unsafe destinations and source filenames before any request", async () => {
    const fetcher = async (): Promise<Response> => {
      throw new Error("Must not call Dropbox");
    };
    await expect(
      dropboxStore({ ...env, DROPBOX_DESTINATION: "/../other" }, fetcher)(
        "test.csv",
        "x",
      ),
    ).rejects.toThrow("storage folder");
    await expect(
      dropboxStore(env, fetcher)("../test.csv", "x"),
    ).rejects.toThrow("storage folder");
  });
  test("does not expose authentication response bodies", async () => {
    await expect(
      dropboxStore(
        env,
        async () => new Response("private token diagnostic", { status: 401 }),
      )("test.csv", "x"),
    ).rejects.toThrow("File storage is unavailable");
  });
  test("rejects failed upload, unexpected byte count, missing configuration", async () => {
    const make = (response: Response) =>
      dropboxStore(env, async (url) =>
        url.includes("oauth2")
          ? Response.json({ access_token: "test", expires_in: 14400 })
          : response,
      );
    await expect(
      make(new Response("error", { status: 409 }))("test.csv", "x"),
    ).rejects.toThrow("has not confirmed");
    await expect(
      make(Response.json({ size: 0, server_modified: "2026-12-06T17:00:01Z" }))(
        "test.csv",
        "x",
      ),
    ).rejects.toThrow("could not be verified");
    await expect(dropboxStore({})("test.csv", "x")).rejects.toThrow(
      "not connected",
    );
  });
});
