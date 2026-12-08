# Deployment and reuse

Target repository: `kw468/esai_2026`. Publish source only. The private
`Submission_Admin` directory is a sibling of this repository and must never be
copied into it. All real codes/credentials are excluded from builds and Git.

## Accounts and authorization

GitHub Pages serves the static site. Cloudflare Workers Free is the intended
backend plan; this setup does not upgrade billing. Cloudflare authentication was
requested with only account/user read and Worker write permissions. A CLI warning
about missing unrelated scopes is expected; do not reauthorize broad default
permissions just to remove it.

Dropbox app: **App folder** scope, `files.content.write` permission. App-folder
access cannot reach the old top-level uploads folder or other Dropbox contents.
The proposed API-relative destination is `/submissions`, inside the app folder.
Create that subfolder in Dropbox before the live upload test.

The existing manual File Request is a separate fallback. Its password is not an
API credential or a participant PIN. Private fallback details remain in the course
brief outside this source directory.

## Connect Dropbox without putting credentials in chat

1. Create the scoped app in the Dropbox App Console; choose **App folder**.
2. On Permissions, check `files.content.write` and click **Submit** to save.
3. Use the local setup helper with the public app key:

```sh
bun scripts/connect-dropbox.ts APP_KEY
```

4. Open its localhost page, click Authorize on Dropbox, approve, then paste the
   authorization code into that localhost page. Do not paste it into chat.
5. The helper uses PKCE plus offline access and stores the refresh token in
   `../Submission_Admin/dropbox.secret.json` with restrictive file permissions.
   The helper shuts down after success. No app secret or redirect URI is needed.
   If Dropbox rejects PKCE, check the app's **Allow public clients** setting.

“No scope requested can be granted” normally means the requested permission has
not been checked and saved. Update Permissions, then authorize again; existing
tokens do not gain scopes when the app settings change.

The Worker also supports an optional app secret for a conventional code-flow
refresh token. The PKCE setup above does not require one.

## Participant codes

`bun scripts/create-codes.ts` creates 31 unique random four-digit codes outside
this source directory. The private CSV has ID, blank name and code. Give each
student only their own code; fill names privately if needed. The secret JSON is
for the Worker. Do not rerun after distribution: the script refuses to overwrite.

Store `PARTICIPANT_CODES`, `DROPBOX_APP_KEY` and `DROPBOX_REFRESH_TOKEN` as Worker
secrets using interactive secret entry or stdin from the private files. Never
include their values in CLI arguments, public variables, source or logs.

After authorizing Dropbox and deploying the closed Worker, the supplied helpers
perform those operations without printing credential values:

```sh
bun scripts/create-dropbox-folder.ts
bun scripts/install-secrets.ts
```

The first creates `/submissions` within the authorized App Folder; the second
passes the private values to Wrangler through stdin. Neither publishes the private
roster. Run only for the account and Worker you intend to configure.

The Worker limits requests per IP and code attempts per participant ID. The shared
classroom IP allowance is generous; each ID has five attempts per minute per
Cloudflare location. Limits are approximate, not a global strict lockout. These
short classroom codes reduce accidental/ordinary cross-ID submissions; they do
not provide high-assurance authentication.

## Deploy Worker and Pages

Keep `mode: "draft"` while connecting services. Configure `wrangler.jsonc` with:

- Worker name `esai-uploader`.
- `ALLOWED_ORIGINS=https://kw468.github.io` (origin only; no repo path).
- `DROPBOX_DESTINATION=/submissions` inside the App Folder.
- Unique numeric namespaces for the two rate-limit bindings.

Deploy the Worker, install secrets, and note its HTTPS origin. In the GitHub
repository set Actions variable `UPLOADER_API_URL` to that origin, without a
trailing slash. Configure Pages to deploy through GitHub Actions. Run the
**Publish uploader page** workflow manually. No Dropbox secret belongs in GitHub.

The default page address is `https://kw468.github.io/esai_2026/`, unless GitHub
redirects through an existing custom domain. If it does, add the actual origin
to the Worker's exact allowlist and verify the deployed site.

Without the endpoint variable a local static build remains unconnected. The
localhost demo overrides that setting but is never deployed. `scripts/dev.ts`
and its demo codes are not part of the deployed Worker.

## Round workflow

The instructor chooses the prediction task verbally/in slides. There is no fixed
airport or target-column contract and no preset submission duration.

1. All seven rounds accept uploads with no scheduled opening or closure.
2. Students enter ID, name, personal code, round and CSV/TSV/TXT.
3. On “process round N”, immediately run `bun scripts/capture-cutoff.ts N`.
   The private cutoff record is created once; retries preserve it.
4. Wait for pending saves/sync, then pass that cutoff JSON as the fourth argument
   to `scripts/collect-latest.ts`, collecting into a new private snapshot folder.
5. Check missing IDs and any incomplete upload pairs, then grade the requested
   quantity and update the scoreboard separately.

“Latest” means latest server receipt timestamp before the cutoff, within ID and
round. Ties use UUID ordering deterministically. Later submissions are preserved
but excluded even though the uploader stays available. No per-round Worker
deployment is needed. A different name with the same valid ID/code does not create a new
contestant. Scoring rules and truth are never guessed by the uploader.

## Live acceptance test before students use it

Use a dedicated, documented test opening. Test the actual published page signed
out of Dropbox: accepted CSV, wrong ID/code combination, invalid CSV, closed
round and a second submission. Verify original file hash and receipt in Dropbox;
confirm no browse/list/download route. Keep test attempts out of scored rounds
using a separate test competition ID or private explicit exclusion list.

Set the actual Dropbox submissions folder to **Make available offline** before
local collection. Online-only files may appear as zero-byte placeholders.
A CSV saved without a receipt JSON is incomplete; do not silently grade it.

## Reuse

Copy source without node_modules, dist, .local, qa, .wrangler, credentials, private
rosters or submissions. Change competition ID, participant IDs, round dates,
labels, origin and storage app. Generate fresh codes, connect accounts and repeat
the live test. Never carry a previous class's codes into another activity.

References:
[Worker pricing](https://developers.cloudflare.com/workers/platform/pricing/),
[Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/),
[rate limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/),
[Dropbox OAuth](https://docs.dropboxapi.com/dropbox-api/docs/oauth),
[Dropbox PKCE token requests](https://docs.dropboxapi.com/dropbox-api/docs/get-started/authorization).
