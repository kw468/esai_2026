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
## Results page checks — 6 December 2026

The full suite now has 49 passing tests (129 assertions), including the original
uploader tests. TypeScript checking and the production build pass. Biome reports
no errors; its remaining dashboard warnings concern unrelated CSS selector
specificities and test-only rendered-text reads.

New checks cover approved public fields, duplicate/invalid IDs, score ordering and
ties, incomplete participants, zero versus missing outcomes, round/date matching,
and origin/destination aggregation with cancellation/diversion exclusions.

Chrome browser QA passed for the empty public feed and private previews using real
September 24/25 BTS summaries with synthetic ID scores. Verified changing rounds
and metrics, latest-round refresh, preserving an older selected round, click and
keyboard airport selection, mobile overflow, and retention of old results after an
invalid feed. Desktop and mobile screenshots were visually reviewed. The original
uploader browser tests passed again after adding the results link.

Public `results.json` remains empty. Private previews were injected into localhost
browser requests; no unreleased airport outcomes or participant scores were written
to public assets. The Worker and actual round settings were not changed.
