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

Browser and deployment checks are recorded in the private course memory brief.
Local screenshots/receipts and demo files are ignored by Git. No real credentials
or student files are test fixtures.

## Acceptance still required before class

Actual Dropbox OAuth authorization, live storage/receipt verification, deployed
Pages-to-Worker requests, repeated uploads, wrong codes and closed-round rejection.
No scoring method or scoreboard is supplied by this uploader: targets remain the
instructor's round-by-round choice. Four-digit codes are not institutional login.
