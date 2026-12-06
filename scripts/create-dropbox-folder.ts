import { resolve } from "node:path";

const secrets = (await Bun.file(
  resolve(import.meta.dir, "../../Submission_Admin/dropbox.secret.json"),
).json()) as Record<string, string>;
const response = await fetch("https://api.dropboxapi.com/oauth2/token", {
  method: "POST",
  signal: AbortSignal.timeout(20000),
  body: new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: secrets.DROPBOX_REFRESH_TOKEN ?? "",
    client_id: secrets.DROPBOX_APP_KEY ?? "",
  }),
});
if (!response.ok)
  throw new Error(`Dropbox authorization failed (${response.status}).`);
const token = (await response.json()) as { access_token: string };
const created = await fetch(
  "https://api.dropboxapi.com/2/files/create_folder_v2",
  {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      Authorization: `Bearer ${token.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ path: "/submissions", autorename: false }),
  },
);
if (created.ok) console.log("Created /submissions inside the app folder.");
else {
  const body = (await created.json()) as { error_summary?: string };
  if (
    created.status === 409 &&
    body.error_summary?.startsWith("path/conflict/folder")
  )
    console.log("The app submissions folder already exists.");
  else
    throw new Error(
      `Folder creation failed (${created.status}). No private response body printed.`,
    );
}
