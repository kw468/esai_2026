# ESAI uploader

Student form: ID number 1–31, name, personal four-digit code, round number and prediction file.
The instructor decides what to predict and announces each round's scoring cutoff.
The latest accepted submission for an ID and round is used for scoring.

## Architecture

GitHub Pages hosts the form. A Cloudflare Worker validates identity/code, round
status and file structure, then writes the original file and a receipt JSON to a
private Dropbox App Folder. There are no file-list or download endpoints.
Students need no Dropbox or GitHub account.

The repository contains source code only. Participant codes, names, submissions,
Dropbox credentials and scoring data stay outside it. Never publish the course
root or `Submission_Admin`. Four-digit codes are classroom identifiers with rate
limits; they are not institutional login or strong identity verification.

## Flexible prediction format

Production uses `fileMode: "open"`: readable UTF-8 CSV, TSV or TXT, at most
5,000 rows/lines, 100 table columns and 1 MiB. Headerless numeric tables and plain
text are accepted. CSV can use comma, semicolon or tab separators. No airport list, target
names, nonnegativity rule or grading rubric is imposed. A single total and a table
of airport predictions both work. The preview is text-only and never executes
spreadsheet formulas. Scoring is separate and follows the round's instructions.

The optional `predictions` mode retains stricter column/unit/number checks for
future activities. It is not used for this open-ended competition.

## Local demonstration

Requires Bun (developed with 1.3.9). Browser QA uses installed Google Chrome.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the displayed address. Demo ID 1 has code `1234`; ID 2 has code `5678`.
Round 1 is open; others are closed. These public demo codes never authenticate
the production service. Use `examples/demo-predictions.csv` or your own CSV.
Uploads stay in ignored `.local/submissions`; no Dropbox calls are made.

```sh
bun run check
bun test tests
bun run lint
bun run qa
bun run worker:check
```

Run browser QA with the local server running. The Worker check is a bundle dry
run. For full setup, see [DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Storage and receipts

Each attempt has a unique generated basename containing competition, round,
participant ID, server receipt time and UUID. Two files are saved:

- `.csv`, `.tsv` or `.txt`: original UTF-8 bytes and extension, unchanged, including BOM if present.
- `.receipt.json`: submission ID, participant ID, name, round/date, original
  filename, saved filename, row count, timestamps and SHA-256 hashes.

For compatibility the JSON field `teamId` now means participant ID. It is not a
claim that 31 separate groups exist. `sourceSha256` and `storedSha256` match
because the file is unchanged. A receipt is returned only after both writes are
confirmed. A file without its receipt is an incomplete attempt and is not
selected automatically. Preserve it for investigation.

All attempts remain. No overwrite or automatic deletion. If a connection fails
after Dropbox saves a file, check the folder before resubmitting. Receipts are
records, not signed proofs. The server never returns private tokens.

## In-class scoring cutoff

All seven rounds accept uploads; there are no per-round opening/closing steps.
When Kevin says “process round N”, record the cutoff immediately, before reading
submissions or doing analysis:

```sh
bun scripts/capture-cutoff.ts 1
```

This writes a private record outside Git under `../Submission_Admin/Scoring_Cutoffs/`.
Rerunning retains the first timestamp. Do not delete or replace it when rerunning
scoring. The command does not deploy or change the uploader. Later uploads remain
saved but are excluded by their server receipt timestamps, not filenames or local
Dropbox sync times. Changes to an established cutoff need Kevin's explicit direction.

With the private Dropbox folder downloaded locally:

```sh
bun scripts/collect-latest.ts /PRIVATE/SUBMISSIONS 1 /NEW/ROUND1_SNAPSHOT ../Submission_Admin/Scoring_Cutoffs/esai-airports-2026__R01.json
```

The collector verifies file hashes and selects the newest committed live receipt
per ID received strictly before the saved cutoff. It writes the selected files and a selection
manifest, reporting missing IDs. It does not grade or silently replace a missing
latest file with an older attempt. Run it after capturing the cutoff, allowing pending
writes and Dropbox sync to finish; confirm missing IDs before scoring. Original
files are never changed. The output directory must be new. The optional legacy
`round.ts open|close` controls remain for emergency or other-course use; they are
not part of this game's workflow. Omitted cutoff-file arguments support historical
rehearsals only when a fixed `closesAt` already exists.

## Important files

- `config/competition.json`: participant IDs, seven dates and manual round states.
- `public/`, `src/client/`: the student page, without credentials.
- `src/worker/`: authentication, round/file checks and private Dropbox writes.
- `scripts/create-codes.ts`: creates a private roster outside the repository;
  refuses to overwrite existing codes.
- `scripts/connect-dropbox.ts`: local-only OAuth helper; no app secret in chat.
- `.github/workflows/pages.yml`: manual Pages build/deployment, `dist/site` only.
- `docs/VALIDATION.md`: test coverage and remaining live checks.

## Results dashboard

The ID-only results page is at **https://kw468.github.io/esai_2026/results/**.
It shows externally calculated cumulative standings, per-round errors and a US
airport map. Scoring remains separate: choose the outcome and error definition,
calculate privately, then feed the approved results to the page. The initial feed
contains no scores or flight outcomes. See [Results operation](docs/RESULTS.md).

For the isolated ORD rehearsal, format checks, scoring and reset procedure, see
[Rehearsal operation](docs/REHEARSAL.md). Accepting a file does not establish that
its answer is unambiguous: scoring must stop for review when it is not.
