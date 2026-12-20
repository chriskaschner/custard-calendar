# Site repair plan

Opened 2026-12-19. Revision 6, final (after adversarial round 5; log at the bottom).

## Goal

Every advertised action on custard.chriskaschner.com does what it says, no surface presents an
old flavor as today's, and a dead data job alerts someone within days rather than months.

Out of scope: Leon's, redesigns, reading Gille's image calendar, and the
Cloudflare route that keeps `/store/...` and `/sitemap.xml` 404ing on the real domain (already a P0
in TODO.md, needs the dashboard).

## How things ship

- **Site (`docs/`)**: GitHub Pages serves `main:/docs`. Merging is deploying. Every merge that edits
  a precached file bumps `CACHE_VERSION` in `docs/sw.js` and its pin in `png-asset-count.test.js`.
- **Worker (`worker/`)**: `cd worker && npm run deploy`, by hand. Merging does not deploy. Success
  means the output lists the three `schedule:` lines.
- **Merge gate**: `npm test` green before any merge (CLAUDE.md). It is red on `main` today, so
  Step 1 goes first.

## Needs Chris

- A. Done 2026-12-19. `cd worker && npx wrangler login` (logged out; blocks every Worker deploy). By 2026-12-30.
- B. Create UptimeRobot heartbeats and set the `UPTIMEROBOT_HEARTBEAT_*` secrets. None exist. Any
  time; blocks no step. UptimeRobot does not list heartbeats in its Free plan (pricing page, 2026-12-19),
  so choose: pay, or use a free heartbeat service. The workflows only need a URL. The
  "alerts someone" goal stays open until each monitor has received a ping.
- C. Say yes to each merge, deploy and workflow re-enable.

## Problems (verified 2026-12-19)

| # | Problem | Evidence |
|---|---|---|
| 1 | Calendar Subscribe 404s; one store only; new visitors cannot pick a store; Subscribe on the home, map and quiz pages hands out a one-time copy without the backup stores | Fixed in working tree |
| 2 | Three scheduled workflows disabled for inactivity since 2026-10-04, no heartbeat secrets | `gh workflow list --all`, `gh secret list` |
| 3 | Data Quality Gate failed 8 weeks running before it was disabled, because Gille's has no data | run 37205944836 |
| 4 | Gille's now publishes only an image calendar; the daily text our parser read is gone | live page, 2026-12-19 |
| 5 | Kraverz, Oscar's and Kopp's put December rows in the wrong year once January starts | `kraverz-fetcher.js:46`, `oscars-fetcher.js`, `kopp-fetcher.js:24` |
| 6 | `/today`, `/store/...` and `/plan` fall back to any flavor on file as "today"; `/plan` also stamps today's date on it | `route-today.js:53`, `route-store-page.js:86`, `planner.js:459` |
| 7 | Those three plus `/drive` compute today in UTC | `drive.js:215` |
| 8 | CI red: 9 clock-dependent fetcher tests, 2 seed-age tests | same on untouched HEAD |
| 9 | "Search more flavors" and the Siri button loop back to the same page; "Set Alert" ignores its store; alert choices often match nothing the chosen store serves (3 of 19 at Kopp's) | `updates.html`, `siri.html`, `planner-ui.js`, `flavor-matcher.js` |
| 10 | When a new visitor's location is found, the header shows no way to pick a store (the prompt is hidden on purpose: it does not fit the 56px bar) | `style.css:3462`, `shared-nav.js` |
| 11 | The widget people install is a third copy of the script, embedded in the Worker: UTC dates, and lost regex backslashes that break names and cone images. CI compares only the other two copies | `widget-routes.js`, live `/api/v1/widget/script` |
| 12 | Kopp's calendars have two events a day sharing one UID, so a calendar app may keep only one flavor. Titles also show raw codes ("Kahlua &#038; Cream") | live feed, `ics-generator.js`, `kopp-fetcher.js` |
| 13 | The service worker answers `/today` and `/flavors` from cache with no age check, so the first load of a day can show yesterday's | `sw.js` |
| 14 | Group Vote prints `/drive` results without saying when a flavor is tomorrow's or an estimate | `group.html:456` |
| 15 | The widget ignores the store picked on the page: the script overwrites `slug`, so single-store installs show Mt. Horeb | `custard-today.js:21`, `widget.html:704` |
| 16 | 21 browser tests fail on `main`; 19 are outdated or unexplained tests, 2 are problem 10. CI ignores the result, so real failures go unseen | `ci.yml` `continue-on-error` |

## Step 1: Year rollover and green CI. Deployed by 2026-12-31 12:00 Central

Status 2026-12-20: merged (PR 19, `1b8fd35`). Oscar's Ingest re-enabled and run once, green. An
Oscar's parser fix followed (PR 20, `ca565f4`) with a second green run. Worker
deployed 2026-12-20 (`29347306`). Step 1 is done except the 2027-01-02 D1 check.

- Move `resolveYear` (closest year to Central today) from `gilles-fetcher.js` to `date-util.js`.
  Use it in Gille's, Kraverz, Oscar's and Kopp's. Each parser takes an injectable `today`.
- Tests pin `today`: 2026-02-20 for the existing fixtures, plus Dec 31 and Jan 1 cases per parser.
- Decode `&#038;` (and other numeric codes) in Kopp's and `&reg;` in Hefner's names and descriptions.
- Remove the real-clock seed-age assertions from the two unit suites. The weekly gate already
  reports seed age; CI should not go red because time passed.
- Merge, then deploy the Worker. **Done when** deployed with the `schedule:` lines shown. That
  unblocks Step 2.
- Right after the merge, re-enable and dispatch **Oscar's Ingest** alone. It runs the parser from the
  checkout, so it needs no Worker deploy. Its last rows (Nov 7) leave the Worker's 45-day lookback
  on Dec 23, after which every Oscar's page returns an error until the job runs.
- Follow-up on 2027-01-02, blocking nothing: query D1 for rows dated more than 90 days ahead. If
  any exist, delete them by exact slug and date after Chris confirms.

## Step 2: Ship the calendar fix

- Already in the working tree: the Get Updates calendar, and every other Subscribe button opening it
  for the store that was tapped (`updates.html?store=<slug>#calendar-section`) without changing
  saved stores.
- If Gille's is the calendar's main store, the page says "Gille's doesn't post flavors we can read" in
  place of the links, since its feed is empty, and offers another store. Gille's is left out of the
  backup picker. Built 2026-12-20.
- Branch `fix/calendar-flow`: the calendar files plus TODO.md and this plan. PR, merge (Chris says
  yes first; merging puts it live). `WORKLOG.md` is gitignored and stays local. No Worker deploy.
- `updates.html` loads its scripts as `?v=<CACHE_VERSION number>`, and the service worker precaches past
  the browser cache. Live scripts are cached for 4 hours and the page for 10 minutes, so without this
  a returning visitor gets the new page with old scripts and a dead calendar. Every later
  `CACHE_VERSION` bump changes those six tags and the matching `sw.js` lines; a test checks it.
- Release, in this order. GitHub's own CDN ignores `?v=`, so it can fill `?v=29` with an old script for
  up to about 20 minutes after a deploy (not confirmed whether a deploy clears it).
  1. Nobody opens `updates.html` or any `?v=29` address until step 3.
  2. Once Pages finishes, fetch the four changed scripts (`updates-page`, `planner-domain`,
     `planner-ui`, `shared-nav`) with a fresh `?probe=` each time until every body matches `main`.
  3. Fetch the six `?v=29` addresses and compare them too. If any is old, ship v30.
  4. Load the live page twice in a browser that had the old version, and follow each link.
- Rollback: `git revert -m 1` the merge, restore this plan and TODO.md, keep the `cache: 'reload'` lines
  in `sw.js`, and set `CACHE_VERSION` and its pin in `png-asset-count.test.js` past 29.
- **Done when**, on production, the event for a named date with a main store plus three stores with
  data names all four flavors, and Chris has added the feed once in Apple Calendar and once in
  Google.

## Step 3: Honest "today" in the Worker

- One helper in `date-util.js`, `flavorsOn(flavors, centralDate)`, used by `/today`, `/store/...` and
  `/plan`. No fallback to another date.
- `/drive` keeps its labelled `confirmed_tomorrow` fallback (`drive.test.js:299`), but derives both
  today and tomorrow from the Central date. `group.html` labels cards "Tomorrow" or "Estimated".
- Calendar feed: one event per date for the main store, flavors joined with " & " as backup stores
  already are. Descriptions are joined too, each prefixed with its flavor name. UID unchanged. Test
  that UIDs are unique.
- `/today` with no entry: the existing `flavor: null` and "couldn't find today's flavor" response.
- `/store/...` with no entry: "No flavor posted today", no cone image, and "This Week" still lists
  everything after Central today.
- `/plan` skips stores with no flavor today.
- Widget script, both copies: `var slug = (args.widgetParameter || slug || "mt-horeb").trim();` so the
  picked store is used. Test runs the install snippet plus script and asserts the requested slug.
- Widget delivery: delete the embedded script. `/api/v1/widget/script` redirects (302) to
  `https://custard.chriskaschner.com/assets/custard-today.js?v=<WIDGET_VERSION>`, which avoids the
  4-hour edge cache. Bump the version in both copies and the endpoint, with a test that all three
  agree, and replace the old script assertions in `widget-routes.test.js`. People who already
  installed may have to reinstall; the update prompt is unproven from a home screen.
- `sw.js`: network-first for flavor API reads, cache only when offline. `today-page.js` and
  `compare-page.js` ignore `/today` data whose date is not Central today.
- Pin the clock in `route-today-rarity`, `hierarchical-rarity-fallback`, `route-store-page`, `drive`,
  `planner`, and the `/api/today` and `/api/v1/drive` tests in `integration.test.js`. Run `npm test`
  once with the clock at 8pm Central before merging.
- Exempt Gille's from both the "gone dark" and the parse-failure alert in `operator-alerts.js`, with
  the reason. Switch the test that uses Gille's as its failing example to another brand.
- Merge, wait for Pages, then deploy the Worker. **Done when** `oscars-muskego` returns a flavor
  dated today, checked once before and once after 6pm Central. The no-flavor answer is proven by the
  pinned unit test, not live.

## Step 4: Restart the jobs and make silence loud

- `check_brand_freshness.py` gets an explicit exemption list with a reason, holding Gille's, and
  prints exempted brands each run.
- Add a `keepalive` job to `oscars-ingest.yml`: its own job, no `needs`, `permissions: actions:
  write`, calling the enable endpoint for all three scheduled workflows. Assumption: this resets the
  60-day timer. The heartbeats are the backstop if it does not.
- Merge, re-enable the other two workflows, then dispatch the Data Quality Gate and the Tidbyt push.
- **Done when** both dispatched runs are green, Oscar's daily runs since Step 1 are green, and
  Oscar's returns a flavor for today.

## Step 5: Alerts and first visit

- The alert form uses `?store=` too (the calendar already does), only if it is in `stores.json`, in
  its own variable. `sharednav:storechange` also fires on page load, so it must not clear it. The form names that store.
  Browser test: saved main store plus a different `?store=`, assert the slug in the POST body.
- `alertPageUrl` points at `updates.html?store=<slug>#alerts-section`.
- Replace the chips and dead link with a search over the alert store's own titles from
  `/api/v1/flavors` (no premiere placeholders) first, then the catalog. Cap at 10, the API limit.
  **Done when** every title in the live Kopp's feed can be picked.
- Restore the real `siri.html` from before `6e77772`, adding the three planner scripts it now needs
  (`planner-data`, `planner-domain`, `planner-ui`), and drop it from `test_redirects.py`.
- Browser test: no link on `updates.html` leads to a page that redirects back to it.
- When a new visitor's location is found, show the compact "Find your store" button, as already
  happens when it is not. Leave the prompt card hidden. Update the STOR specs to the button and
  current class names. Shorten it to "Find store" below 400px, and assert at 360px that the button
  is inside the header and the last nav link is not clipped.

## Step 6: Refresh the trivia seed

Run `generate_intelligence_metrics.py`, commit, deploy. Trivia accuracy only; nothing waits on it.

## Step 7: Make the browser tests mean something

Found 2026-12-19: CI had stopped running these at all, because Playwright 1.58 cannot install a
browser on `ubuntu-latest` (26.04). The Step 1 PR pins the job to 24.04.

- Delete the 12 tests for features no longer on any page (11 Today's Drive, 1 home page store row).
- Pin the clock in the 2 week-ahead tests, whose data is dated March 2026.
- Find out why the 2 quiz tests get "Failed to fetch"; both quiz modes work on the live site.
- **Done when** the browser suite is green, then remove `continue-on-error` from that CI job.

## Order

A -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7, with B in parallel. If A is late, 1 can merge undeployed and 2 can ship; 1's deploy
deadline still stands.

## Rollback

Site: revert the merge commit. Worker: `npx wrangler rollback` from `worker/`.

## Review log

- **Round 1: broken** (2 blockers, 6 majors). Added Kopp's rollover, `/plan`, `/drive`, the widget,
  Gille's, the red quality gate, keepalive permissions, the deploy deadline, clock pinning and the
  merge-gate order. Declined: whole-word alert matching
  (wrongly, see round 2).
- **Round 2: broken** (5 majors). Added the embedded widget script, Kopp's duplicate UIDs, the Siri
  loop, the service worker cache, Group Vote labels and store-specific alert search. Split Step 1's
  January check from its deploy so it cannot hold up the calendar fix.
- **Round 3: broken** (1 major, 7 minors). Added the widget's ignored store, the versioned redirect,
  Kopp's character codes and joined descriptions, the missing Siri scripts and the UptimeRobot tier
  check; moved the Gille's alert exemption into a step that deploys. Step 3's coupling, Step 1's
  deadline and the store list were attacked and held.
- **Round 4: broken** (1 major, 2 minors). Dropped the first-visit card, which overflows the header,
  for the existing compact button. Added the remaining clock-dependent tests and the second Gille's
  alert. Steps 1, 2 and 4 were attacked and held.
- **Round 5, last: broken** (2 majors, 3 minors). Fixed the one-time Subscribe links on the other
  pages. Moved Oscar's Ingest ahead of everything that checks Oscar's. Unhooked the heartbeats from
  the order, and added the empty Gille's calendar and the 360px header check. Step 7 was added
  afterward, from the browser test triage. These last edits have not been through a review round.
- Calendar round 1 (2026-12-20, plan and code): broken. New page with old cached scripts after a release.
  Also fixed: double tap froze the picker; picking your own store did not replace a linked one; linked
  backups vanished on reload; saved Gille's backup; blocked storage; silent empty picker; untested
  click tracking; no word on replacing an old calendar. Keyboard use of the picker went to TODO.md.
- Calendar round 2 (2026-12-20): broken on the plan only. Rewrote the release check and rollback. Fixed
  two small pick bugs and five test gaps. Declined: a full browser storage that already holds a main
  store cannot save a backup (too rare), and backups in a hand-copied address give way to your own
  saved ones. No round 3: round 2 asked for no code fix before merging. The fixes made after it have
  tests but no review round.
