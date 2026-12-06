# Validation record

6 December 2026. Revised for individual IDs/codes, manual round control and
open-format CSV submissions.

## Completed locally

- 40 automated tests across file parsing, optional prediction-contract checks,
  participant authentication, round controls, private storage and latest selection.
- Original bytes preserved, including UTF-8 BOM; hashes recorded in receipts.
- Wrong ID/code combinations and body/header ID mismatches rejected.
- No success receipt when the original file saves but its metadata commit fails.
- Latest selection excludes late uploads, other rounds, other competitions and demos.
- Strict TypeScript, Biome and static build checks.

Chrome localhost checks passed: incorrect code, malformed CSV, valid upload,
receipt/hash, closed round, mobile layout and storage failure without success.

The GitHub Pages site and Cloudflare Worker are deployed. A live browser test
used a separate test competition ID: incorrect code rejected; both a single-total
CSV and an airport-table CSV accepted; different receipts retained; a closed
round rejected; browse/download endpoints returned 404. Dropbox's synced files
matched the source hashes byte-for-byte after downloading online-only placeholders.
The collection command selected the second upload, as required. Actual competition
configuration was restored with every round closed after the check.

Further deployment details are recorded in the private course memory brief.
Local screenshots/receipts and demo files are ignored by Git. No real credentials
or student files are test fixtures.

## Acceptance still required before class

Distribute the individual codes, make the submissions folder available offline,
and verify the announced round is open before student use. No scoring method or
scoreboard is supplied by this uploader: targets remain the
instructor's round-by-round choice. Four-digit codes are not institutional login.
