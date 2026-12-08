# Validation record

## Current workflow — 7 December 2026

The instructor requested no per-round opening/closing. All seven real rounds now
accept uploads. On “process round N”, `capture-cutoff.ts` creates a private fixed
UTC cutoff; retries preserve it. `collect-latest.ts` accepts that record separately
from the uploader configuration and excludes server arrivals at or after it.

Checks passed: 56 tests / 194 assertions, strict TypeScript, targeted Biome,
production build, Worker dry-run and Chrome localhost checks. New tests exercise
immutable cutoff retries, cross-round/game validation, and real collector execution
with earlier, latest-before, exactly-at-cutoff and late submissions. A participant
with only late submissions remains missing. Original receipt/file hashes are checked.
The Worker deployment succeeded and its live API reports all seven rounds enabled,
no schedule and live mode. Credentials, saved submissions and the empty scoreboard
were unchanged. Older closed-state checks below describe the earlier workflow.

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
and verify the uploader is available before student use. The dashboard displays
separately calculated scores: targets remain the instructor's round-by-round
choice. Four-digit codes are not institutional login.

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

## ORD rehearsal — live uploads and retrieval

The expanded suite passes 54 tests / 184 assertions. The actual Chrome form
accepted 32 uploads for all 31 IDs, using CSV, TSV and TXT in 11 layouts. This
includes reordered and differently named headers, a BOM/CRLF file, additional
metadata, headerless records, semicolon separation and plain text. Ambiguous ORD
answers are rejected by the scorer for review; transport acceptance is separate.

Every upload returned a confirmed Dropbox receipt. The 64 source/receipt files
were downloaded from the actual synced App Folder using macOS file coordination,
then the collector verified hashes and selected 31 latest files at a fixed cutoff.
ID 1's later TXT revision replaced its earlier CSV. No participant was missing.

The scorer read the collected files, computed each error, then independently
checked results against the generation manifest. Actual ORD cancelled departures
on historical September 23 were 2. One-forecast RMSE is absolute error. ID 18's
test prediction of 2 ranked first with zero error. Only IDs, scores and historical
airport outcomes were staged in the conspicuously labeled rehearsal feed.

The actual competition configuration was restored in draft with all rounds
closed. Real participant codes were reused privately and were not changed or
printed. Rehearsal submissions have a separate competition ID and cannot enter
the real game's selection. See REHEARSAL.md for operation and reset.

Live dashboard Chrome checks verified all 31 rows against calculated ranks and
scores, including ties, historical ORD truth, map controls and mobile overflow.
The reset was then published and checked live: no standings or released outcomes,
real competition still closed. All 64 Dropbox files remained. The saved rehearsal
feed can be republished for inspection without opening any submission round.
