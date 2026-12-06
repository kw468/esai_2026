# ORD submission rehearsal

Use a separate competition ID and historical September 23 outcomes. Generate
random test predictions for IDs 1–31, with a later TXT revision for ID 1.
Never put names, PINs, receipts or source submissions in public assets.

The uploader accepts CSV, TSV and TXT. This rehearsal tests reordered headers,
quoted CSV with BOM/CRLF, extra metadata columns, headerless records, semicolons,
and plain text. The narrow ORD scorer extracts one nonnegative cancellation
prediction. Competing rows/columns or an unclear answer stop scoring for review.
Future rounds need a scorer appropriate to their task; the uploader imposes none.

## Run

Run these from the repository, substituting a new private rehearsal directory.
Publish the current frontend before running live browser uploads.

```sh
bun scripts/rehearsal-prepare.ts /PRIVATE/ORD_REHEARSAL
bun scripts/rehearsal-control.ts activate /PRIVATE/ORD_REHEARSAL
bun run worker:deploy
bun scripts/rehearsal-upload.ts /PRIVATE/ORD_REHEARSAL
bun scripts/rehearsal-control.ts close /PRIVATE/ORD_REHEARSAL
bun run worker:deploy
bun scripts/collect-latest.ts /PRIVATE/DROPBOX_SUBMISSIONS 1 /PRIVATE/ORD_REHEARSAL/collected
bun scripts/rehearsal-score.ts /PRIVATE/ORD_REHEARSAL
bun scripts/rehearsal-control.ts restore-game /PRIVATE/ORD_REHEARSAL
bun run worker:deploy
bun scripts/update-results.ts /PRIVATE/ORD_REHEARSAL/released-results.json
```

The collector must read the actual synced Dropbox files while the local closed
rehearsal configuration remains active. It verifies hashes and chooses the latest
accepted file per ID before the fixed cutoff. It does not use generated input
files as a substitute for retrieval. Download any online-only placeholders first.
On macOS, this helper requests coordinated reads through the system; it downloads
matching files without opening document windows or broadening Dropbox API access:

```sh
swift scripts/download-submissions.swift /PRIVATE/DROPBOX_SUBMISSIONS COMPETITION_ID__R01__
```

Use the exact rehearsal competition ID from its manifest. This reads only that
competition/round prefix, prints counts rather than contents, and leaves files
unchanged. Collection still checks their SHA-256 hashes afterward.

For one ORD count, RMSE equals the absolute error. Scores are calculated from the
retrieved files, then checked independently against the generated manifest.
Publish the reviewed feed through the existing Pages workflow. The page shows
shared ranks, lower error first. `results/?airport=ORD` selects ORD on the map.

## Reset

```sh
bun scripts/rehearsal-control.ts reset /PRIVATE/ORD_REHEARSAL
bun run worker:deploy
```

Then publish the changed results feed through Pages. Reset restores the original
closed competition and an empty dashboard. It privately archives the previous
feed/configuration and preserves every upload, receipt and participant code.
It refuses to clear nonempty real competition results. To display the rehearsal
again, stage its saved `released-results.json` and publish Pages; this does not
open the uploader or affect real-game eligibility.

Opening/closing/resetting locally does not change the live services until the
corresponding Worker deployment and/or Pages publication succeeds.
