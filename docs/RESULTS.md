# Results dashboard

Public address: https://kw468.github.io/esai_2026/results/

The dashboard is a display, not a grader. Kevin chooses the outcome and comparison
units for each round. Calculate the appropriate error quantity privately, then
publish the resulting scores with a specific label and definition. This can be
RMSE across airports, arrival RMSE plus departure RMSE, absolute error for a
single national total, or another explicitly agreed rule. Never label a sum of
one-observation absolute errors as RMSE across airports.

No historical-benchmark normalization or rank-points system is built in. Cumulative
values are also supplied by the scorer. The browser sorts them ascending and gives
equal values equal ranks; it does not combine unlike metrics on its own.

**Competition rule approved on 8 December while processing Round 2:** the private
scorer adds the raw round RMSEs for overall standings. One minute in Round 1 and
one percentage point in Round 2 count equally. Label the total as the sum of round
RMSEs, not as a pooled RMSE or a quantity with a single physical unit. Retain each
round's own units and score definition. Missing required airport predictions use
zero, retaining any valid submitted values; extra rows outside the announced
comparison set do not enter the RMSE.

## Display

- Overall standings: ID, supplied cumulative error, rounds scored, selected round's error.
- Best first, with shared ranks for ties. The 8 December competition policy expects
  all 31 IDs each round: no eligible submission before the saved cutoff means zero
  predictions for every required unit/outcome. Calculate the normal RMSE privately
  and supply it as a numeric `scored` value; do not publish an automatic zero score
  or leave a non-submitter unranked. Unresolved incomplete files remain separate.
  Generic `missing`/`pending` entries remain unranked until a score is supplied.
- Only released rounds appear. On first load select the latest released round.
  Refresh follows a new latest round unless the viewer has selected an older one.
- Map: 30 fixed illustrative airports, with cancellations, departure and arrival
  delay controls. Click a marker/label, use keyboard Enter/Space, or select an airport.
  The detail panel always shows all three outcomes. The same data appear in a table.
- Bubble size uses a shared scale across the currently released rounds for the
  selected measure. A new release can expand that scale. Missing values use a dash;
  observed zero is displayed as zero.
- Refresh button and a 30-second visible-page refresh. A failed/invalid update
  retains the previous results and explicitly reports the failure.

The initial deployment has an empty feed. There are no fabricated competition
scores or unreleased flight outcomes in its public assets. Source, map geometry
and the public feed are accessible without a password. Names and access codes must
never enter any of them.

## Feed contract

`public/results/results.json` is the only changing public results file. Types are
in `src/results/types.ts`; strict validation is in `src/results/validation.ts`.
The build refuses unknown fields, duplicate IDs, invalid numbers, mismatched round
dates, inconsistent missing values and incomplete entrants presented as leaders.
It checks field structure, not whether a free-text description contains private
information: review the actual diff before release.

Top level:

- `version`: 1.
- `mode`: `competition` or `rehearsal`. Rehearsal shows a conspicuous test banner
  and only allows historical dates before September 24; it cannot reveal a game day.
- `updatedAt`: ISO timestamp, or null before the first release.
- `overallLabel`, `overallDescription`: explain the supplied cumulative quantity.
- `standings`: `{participantId, value, roundsScored, status}`. ID is a string 1–31.
  `status` is `ranked`, `incomplete` or `pending`. Only ranked entries have numeric
  values; other values are null. Ranked entries must have a score for every released
  round. Cumulative values must be finite and nonnegative.
- `rounds`: only explicitly released results. Do not include future rounds with
  a hidden flag; anything in this JSON is publicly downloadable.

Each round:

- `id` R01–R07, `label`, `forecastDate` September 24–30 for competition
  (September 23 or earlier for rehearsal), `releasedAt` ISO timestamp.
- `task`, `metricLabel`, `metricDescription`, `unit`: human-readable scoring definition.
- `scores`: `{participantId, value, status}`; status is `scored`, `missing`, or
  `pending`. Missing/pending values are null. The round score is supplied as one
  number, even when privately calculated from multiple components.
- `airports`: `{code, cancellations, departureDelay, arrivalDelay,
  departureObservations, arrivalObservations}`. These are descriptive truth
  summaries, independent of the scoring universe. A missing delay mean is null
  with observation count zero. Delay means are in minutes, without rounding before
  writing. The page displays one decimal.

Use `tests/results.test.ts` for a small, explicitly synthetic schema example.
Do not copy private submission receipt JSON into this public contract. It contains
names and other information that must not be published.

## Airport summaries

One map day means BTS `FlightDate`, the scheduled departure date at origin.
Cancellations and departure averages group by `Origin`; arrival averages group by
`Dest`. Early/on-time is zero. Cancelled flights are excluded from both means;
diverted flights are excluded from arrival means. Blank delay fields are excluded,
not filled with zero. Observed counts are reported separately for each mean.
These are summaries of the supplied BTS reporting-carrier data, not all US flights.

Prepare a private summary from one daily BTS file:

```sh
bun scripts/summarize-airports.ts /private/day.csv.gz /private/airport-outcomes.json
```

This checks for exactly one date and will not write under `public/` or `dist/`.
The output is a component for the release feed, not a public release by itself.
It has no submission or grading logic.

Map selection: ATL, DFW, DEN, ORD, LAX, JFK, LAS, MCO, CLT, SEA, MIA, PHX, EWR,
SFO, IAH, BOS, MSP, DTW, FLL, PHL, LGA, BWI, SLC, DCA, SAN, TPA, IAD, BDL, HNL, ANC.
This is an illustrative selection, not a claimed top-30 traffic ranking. The
selection does not constrain what students must predict.

Boundaries: US Atlas 3.0.1, derived from Census; projected with d3-geo 3.1.2.
Airport coordinates come from the existing course BTS/weather crosswalk.
`scripts/build-map.ts` reproduces the committed static geometry using that local
crosswalk. It is not needed in the public deployment build, and requires no web
map service, API key or browser tracking. Licenses ship with the map.

## Release a round

1. Immediately record the fixed cutoff with `scripts/capture-cutoff.ts` when Kevin
   says “process round N”; then collect using that private cutoff file. Uploads
   remain available, but arrivals at or after the cutoff are excluded.
2. Agree the target, comparison units and exact error definition; calculate the
   scores and the cumulative quantities privately. Check all IDs 1–31. Resolve
   pending storage/downloads first; then assign zero predictions to IDs without
   an eligible pre-cutoff submission and calculate their scores on the full
   required comparison set. Keep private provenance for this fallback. Do not
   fabricate an uploaded file or receipt. Resolve incomplete on-time files separately.
3. Prepare airport summaries privately. Assemble one complete feed containing
   only the rounds being released, participant IDs and approved public descriptions.
4. Stage the feed with validation and a private backup:

   ```sh
   bun scripts/update-results.ts /private/released-results.json
   bun run check
   bun test tests
   bun run build
   ```

5. Inspect the results-file diff and preview. Commit/push the public changes and
   run the existing manual GitHub Pages workflow. Verify its successful deployment.
   The uploader Worker needs no change or redeployment for a results update.

Keep backups, selected submissions, grading work and any name-to-ID mapping outside
Git. Staging a feed does not itself publish it. Published history is public, so do
not publish later-round outcomes early and then try to hide them in the interface.

## Verification

Automated tests cover ID privacy fields, ties, incomplete entrants, missing versus
zero outcomes, invalid dates/numbers and airport aggregation. `scripts/results-browser-qa.ts`
runs only against localhost. It expects private summaries for September 24 and 25
under ignored `.local/`, injects them into browser requests with synthetic scores,
and checks the empty public state, updates, map controls, keyboard interaction,
mobile overflow and invalid-feed retention. QA previews are never written to public
assets. Use Chrome; no Firefox requirement.
