# Script reference

What each script in `script/` does in detail: behaviour, flags, files written, design notes. For the
overview (what needs installing, the full inventory, the daily schedule, cron and launchd lines,
Healthchecks) read `automation.md` first; this file is the depth behind it.

Conventions shared by all of them: one runnable file per script, `--dry-run` wherever a script
writes, secrets from `.env` at the repo root (each script loads it itself), logs under
`script/*.log` (gitignored). Ruby scripts are stdlib only; TypeScript scripts run under bun and may
share a helper in `script/lib/`.

## `add-event.rb`

The one command that turns an Eventfrog link into a live-ready show. Everything else in this directory *maintains* shows that already exist; this is the only script that *creates* one.

```bash
ruby script/add-event.rb https://eventfrog.ch/de/p/.../my-show-1234567890.html \
  --host martinadoescomedy --host harryf.cks \
  --feature-img ~/Desktop/flyer-wide.png \
  --image       ~/Desktop/flyer-1200x630.png \
  --thumbnail   ~/Desktop/flyer-square.png

ruby script/add-event.rb URL --dry-run --verbose    # preview the whole post, write nothing
ruby script/add-event.rb --help
```

### The three images are three different jobs

Same split as the Decap CMS fields in `admin/config.yml`. Pass any subset; each flag is optional.

| Flag | Front matter | Where it shows up | Size |
|---|---|---|---|
| `--feature-img` | `feature-img` | Hero banner across the top of the show page, and the Event JSON-LD `image[]` Google uses for rich results | ~1920x1005 |
| `--image` | `image` | `og:image` / `twitter:image`: the picture in the Twitter/X, Slack and Facebook link card | 1200x630 min |
| `--thumbnail` | `thumbnail` | Square share image (WhatsApp and friends) | ~1080x1080 |

Files are copied into `assets/img/uploads/` (thumbnails into `assets/img/thumbs/`) under lowercase, permalink-derived names, because the live Linux build is case-sensitive and macOS is not. Pass no `--feature-img` and the script downloads Eventfrog's own flyer instead, so a page is never bannerless; `--image` then falls back to the hero rather than silently inheriting the site-wide default card.

### What it changes

1. **`_posts/<date>-<slug>.md`**: the only non-derived artifact. A show *is* a post with a `ticket_url`; the homepage, sitemap, `/comedians/` chips and health check all build themselves from that fact.
2. **`assets/img/…`**: the images above.
3. **`_data/calendar.yml`, `_data/calendar_past.yml`, `_data/venues.yml`**: by running `refresh-calendar-data.rb`. The post already exists by then, so the extractor treats the new show like any other and appends an unseen venue on its own. That is why this script has no venue logic of its own.
4. **The new post again**: `next_event_date`, `next_event_end_date`, `venue_slug`, `venue` and `price_chf` are back-filled *from* `_data/calendar.yml`, using the same precedence as `refresh-next-event-dates.rb`. The new show is therefore correct for exactly the same reason every existing show is correct.
5. **`pages/1_calendar.md`**: by running `refresh-calendar-page.rb --no-refresh --no-push`. That page is materialized markdown, not a live query over `calendar.yml`, so it has to be regenerated.
6. **`index.html` `last_modified_at`**: so the sitemap `<lastmod>` for `/` advances. The homepage *listing* needs no edit: `_layouts/home.liquid` recomputes it from `site.posts` on every build.

### What it deliberately does not do

- **No git.** No add, no commit, no push. You rewrite the description in the house voice (`writing-guide.md`) and commit yourself. The script prints the exact `git add` line for the files it touched.
- **No IndexNow, no Healthchecks.io ping.** Those belong to cron. The child `refresh-calendar-page.rb` is spawned with `HEALTHCHECKS_URL` cleared so an interactive run can never report a fake green to the monitor.
- **No writes to `_comedians/*.md`.** That collection comes from Grist via `sync-comedians.rb`. A `--host` slug that doesn't match a `slug:` under `_comedians/` is reported with near-miss suggestions and left out of the post: an unresolvable slug renders nothing in the host grid and silently drops a `Person` from the Event JSON-LD, which is worse than a loud warning.
- **No Google Business Profile post.** `post-events-to-google.rb` owns that, and only for ROBIN's shows.

### After it runs

Two things are worth doing by hand:

- **Rewrite the body.** It is Eventfrog's copy dropped in verbatim, which is why nothing is pushed. Check `description:` too (that is the SEO meta description, ~160 characters).
- **Fill the calendar copy pool**, or the show gets the generic fallback teaser on `/calendar/`:
  ```bash
  ruby script/refresh-calendar-page.rb --init --only <permalink> --no-push
  ```

Optionally give the show its own palette with a `.show-banner[data-show="<permalink>"]` block in `_sass/components/_show-override.scss`.

### Notes

- Group/series URLs and single-event URLs both work. A group page's own JSON-LD is one Event spanning the whole series, so the script walks it to the individual event pages the same way `refresh-calendar-data.rb` does. More than one upcoming instance sets `event_type: series` and lists the next six dates in the body.
- Existing permalink → refuses, so you can never clobber a live show. `--force` overrides, `--permalink` picks a different URL.
- Every input is validated before the first write, so a failed run leaves no half-made show behind.
- Helpers borrowed from the sibling scripts are copied with a comment naming the source, matching this directory's deliberate one-runnable-file-per-script convention rather than introducing a shared lib.

## `check-site.rb`

One command that asserts the invariants keeping the site working as it grows. Sources of truth are **derived** (shows = `_posts/*.md` with a `ticket_url`; comedians = `_comedians/*.md`), so adding a show or comedian needs no edit here.

```bash
ruby script/check-site.rb              # build the site, then run all checks
ruby script/check-site.rb --no-build   # check the existing _site/ as-is (fast)
ruby script/check-site.rb --no-proofer # skip the html-proofer link/image pass
```

Exit `0` = all checks passed; exit `1` = at least one failure (each is printed with a reason). It wires up `html-proofer` (already in the Gemfile) for internal-link + image integrity, ignoring third-party analytics/tracking endpoints. Wired into `.github/workflows/jekyll-build.yml` so every push/PR fails fast on a regression.

**Covers:** build is clean · every show + comedian + core page built · sitemap lists the right URLs and excludes `noindex` pages · GA/GTM/Clarity/Pixel tags present · Event JSON-LD valid with `startDate`/`offers`/`location` · `/comedians/` promo + Lineup Maker 2000 catalogs are valid JSON · scripts pass `ruby -c` · no past-dated active show · canonical/OG present · no money page accidentally `noindex` · no site-wide `Disallow: /`.

## `refresh-next-event-dates.rb`

The 09:00 job. It no longer scrapes Eventfrog itself: `refresh-calendar-data.rb` is the one
extractor, and this script derives each show's next date from what that wrote, so the home page,
the show pages and `/calendar/` can never disagree.

1. Spawns `refresh-calendar-data.rb` (with `RbConfig.ruby`, the same interpreter) to regenerate
   `_data/calendar.yml`, `calendar_past.yml` and `venues.yml`.
2. For each post with an Eventfrog `ticket_url`, takes the earliest upcoming event for that
   permalink from `calendar.yml` and writes `next_event_date`, `next_event_end_date`,
   `venue_slug` and `price_chf` into the front matter, leaving everything else byte for
   byte. The venue is per event, so a show that moves around (La Tarima, Random Facts) gets the
   right one. `last_modified_at` only moves when something else did.
3. Bumps `last_modified_at` on `index.html` when any show rolled, so the sitemap's `<lastmod>`
   for `/` advances.
4. Discards a `calendar.yml` or `calendar_past.yml` whose only change is the `generated_at` stamp
   (no daily no-op deploys), stages `_posts`, `index.html` and the three data files, commits,
   pushes (one `pull --rebase` retry on a rejected push), then pings IndexNow for the changed pages.

Skips, each logged with its reason: no front matter, no `ticket_url`, not an Eventfrog URL, no
upcoming event in `calendar.yml`, unchanged.

```
ruby script/refresh-next-event-dates.rb
ruby script/refresh-next-event-dates.rb --dry-run --verbose    # [would-write] lines, nothing written or pushed
```

Exit 0 with or without updates; exit 1 when the extractor or git failed. Because step 4 stages
`_posts` wholesale, a half-edited post left in the tree is committed and deployed by the next run:
never leave uncommitted edits there.

### Failure notification and schedule

Pings the shared `HEALTHCHECKS_URL` check: success at the end, `/fail` with the reason on a parse
error, a git failure or a crash. Runs daily at 09:00 from cron. Setup of the check, the alert
routing and the cron line: `automation.md`.

## `refresh-calendar-data.rb`

Builds `_data/calendar.yml` (every upcoming instance of every show), `_data/calendar_past.yml` and
appends unseen venues to `_data/venues.yml`. For each post with an Eventfrog `ticket_url` it
resolves the URL, collects the individual event pages behind a group page, and parses each page's
Event JSON-LD (start, end, status, location, first CHF price). The walk goes through the individual
pages because a group page's own JSON-LD is one Event spanning the whole series (`startDate` the next
date, `endDate` the last), never a night. A group page is recognised by content, not by URL: Eventfrog
redirects `/p/groups/{id}` to `/p/{category}/{series-slug}-{id}`, and only a group page carries an
event-group ICS link (`/stream/{lang}/eventgroup/{id}.ics`). That matters because the series title
need not share a slug stem with the dates' titles (since 2026-10-14 `eventfrog-content.ts` titles the
Comedy Brew series and its dates differently; on 2026-10-15 the old stem filter dropped every date and
the series became one ten-week "night" on the calendar and in the staff calendar). As a second guard
an Event longer than a day is skipped with a `[series]` line in the log. Cancelled and past events are
dropped; ticket URLs that no longer resolve are listed under `unresolved:` instead of vanishing.
Non-Eventfrog ticket URLs are skipped on purpose.

Two opt-in filters on a post keep foreign nights out. `event_city_filter: Zürich` keeps only events
in that city (La Tarima also plays Basel). `event_venue_filter: robins` (a `venues.yml` slug) keeps
only events at that venue, for a show that is ours in one room only (Gratis Comedy Zum Mitnehmen); a
slug that is not in `venues.yml` drops every event and says so in the log. Both run before venue
resolution, so a dropped event never adds a venue to `venues.yml`.

Eventfrog answers a deleted event or series with a redirect to `/error404.html` and HTTP 200, and
that page links to unrelated events. The script lists such a show under `unresolved:` and never reads
the page (from 3 to 5 Dec 2026 it did, and eleven strangers' events went on the calendar as Gratis
Comedy Zum Mitnehmen).

A post's `ticket_variants:` (alternative Eventfrog listings of the same show, a different flyer and
description, nothing on the site) go through the same walk afterwards, into `_data/ticket_variants.yml`
(show, variant id, label, date, start, end, that date's ticket link). Only the `/go/` catalogs, the
link builder and the traffic report read that file; the calendar never does. A variant that fails to
resolve is logged as `[variant]` and skipped without touching the show. The file is written once any
post declares variants and emptied, not deleted, after the last one is removed. `campaign-links.md`,
"Ticket variants".

Every real run also writes the time to the gitignored `script/refresh-out/calendar-checked-at`. The
09:00 job reverts a `calendar.yml` whose only difference is `generated_at`, so on a day without
changes that stamp stays where it was; the email scripts read the heartbeat to tell "nothing
changed" from "the job did not run" (`emails.md`, `--allow-stale`).

```
ruby script/refresh-calendar-data.rb [--dry-run] [--verbose | --quiet]
```

No git, no ping of its own: the 09:00 job (`refresh-next-event-dates.rb`) spawns it and commits the
result.

## `refresh-calendar-page.rb`

Regenerates the month blocks of `pages/1_calendar.md` from `_data/calendar.yml`. The markup is a
contract (`calendar-structure.md`), and the run validates its own output with
`validate-calendar.rb` before it commits. The Info line per show date and the flavour sentence per
month come from pre-generated pools in `_data/calendar-copy.json`: each date gets a line assigned
once and keeps it, so a weekly show reads differently every week without an LLM call per run.

```
ruby script/refresh-calendar-page.rb --no-refresh            # the cron form: reuse today's calendar.yml
ruby script/refresh-calendar-page.rb --dry-run --verbose
ruby script/refresh-calendar-page.rb --no-push               # write, do not commit
ruby script/refresh-calendar-page.rb --init [--only <permalink>] --no-push   # grow the copy pools
```

`--init` calls the `claude` CLI (`CLAUDE_BIN`, `CALENDAR_CLAUDE_MODEL`, `CALENDAR_POOL_SIZE`,
`CALENDAR_MONTH_VARIANTS` override the defaults), so it cannot run inside a Claude Code session.
The weekend cron run never calls an LLM. Commits and pushes only when the page changed; pings
`HEALTHCHECKS_URL`.

## `validate-calendar.rb`

Structural validator for `pages/1_calendar.md` against the rules in `calendar-structure.md`
section 11: rules 1 to 11 are errors, rule 12 is a warning. Stdlib only.

```
ruby script/validate-calendar.rb [path/to/file.md] [--no-color] [--quiet]
```

Exit 0 means no errors. `check-site.rb` and `refresh-calendar-page.rb` both run it.

## `sync-comedians.rb`

Grist to `_comedians/`. A row that is Live, has a Slug and has a photo becomes
`_comedians/<slug>.md` plus a photo resized with `sips` until it is under 95 KB; only whitelisted
public fields are written (phone and email never are). A comedian who is no longer Live, is gone
from the table or lost their photo has the page and the photo deleted. Incremental: a fingerprint
per slug in `script/comedians-state.json` means a quiet run is one API call. Commits, pushes and
pings IndexNow for changed pages; pings `HEALTHCHECKS_URL`.

```
ruby script/sync-comedians.rb [--dry-run] [--no-commit] [--verbose]
```

Needs `GRIST_API_KEY` (environment or `.env`). Never hand-edit `_comedians/`: change Grist, run
the sync. The full SEO story is in `comedian-seo.md`.

## `post-events-to-google.rb` and `probe-gbp-v4.rb`

Keeps the Google Business Profile listing in step: one EVENT post per ROBIN's show in the next seven
days (`GBP_WINDOW_DAYS`), built from the post plus the description in `gbp/<slug>.txt`. Google
shows the newest-posted first, so the listing is managed as a stack: when anything is off, the whole
stack is created first (furthest show first, next show last), then the old posts are retired. A
listing that is already right is a no-op. Only EVENT posts with a call-to-action link on our domain
and a slug we manage are ever deleted. A post Google rejects is quarantined and alerted once;
editing its txt releases it on the next run. Rules for the descriptions: `CLAUDE.md`, "Google
Business Profile". API, OAuth and moderation background: `google-business-profile-api-setup.md`.

```
ruby script/post-events-to-google.rb [--dry-run] [--verbose]
ruby script/post-events-to-google.rb --authorize      # one-time OAuth consent, writes gbp-token.json
ruby script/probe-gbp-v4.rb                           # read-only: is the v4 API alive for this project?
```

Needs `client_secret_*.json` and `gbp-token.json` at the repo root (gitignored). A brand-new
ROBIN's show has no txt yet: the job drafts one through the local llama-server (`GBP_LLM_URL`,
default `http://127.0.0.1:8080`, the `com.pmai.llama-server` LaunchAgent) and does not commit it;
read it, then commit it yourself. State lives in gitignored `gbp/gbp-state.json`; never hand-edit
it. Pings `GBP_HEALTHCHECKS_URL` when set, else `HEALTHCHECKS_URL`. No git.

## `hours-to-google.rb`

Keeps the opening hours on the Google listing in step with the ROBIN's shows in
`_data/calendar.yml` (the listing's address is ROBIN's, so shows elsewhere never count). Every
period runs from 30 minutes before the show starts to 30 minutes after it ends (`GBP_HOURS_PAD`),
in Zurich wall clock (times go through the zone, never the digits; the calendar has carried the
real Zürich offset per date since 2026-10-05, before that a fixed +02:00). Two things are written through the Business Information API,
`PATCH locations/{id}?updateMask=regularHours,specialHours`:

- Regular hours, the weekly pattern: a weekday is regular when it has a show in at least three
  quarters of the weeks the data covers, up to eight weeks ahead (six of eight; Tuesday and
  Thursday at the time of writing). Its period is the envelope of that weekday's shows, so
  alternating Tuesday shows with different start times share one period.
- Special hours, per-date exceptions for the next 42 days: a one-off Friday or a monthly Sunday
  is an open date, a regular weekday with no show is closed. Both look-aheads stop at the last
  ROBIN's date on record, because a Thursday past the published Eventfrog dates is unknown, not
  closed. No pattern at all (the data ends too soon) keeps the live hours untouched and says so.

The run reads the live hours first and compares (past dates ignored on both sides); equal means
no write. Different means a `validateOnly` PATCH, the real PATCH, then a read-back that must
equal the plan. So a normal day is one GET. A 502, 503 or 504 from Google, or a dropped
connection, is retried twice after 30 seconds (`GBP_RETRY_WAIT`); the PATCH replaces both hour
fields whole, so a repeat is harmless. First live run 2026-09-28 by hand; a one-off 503 on the
validateOnly PATCH on 2026-10-12 is what the retry is for.

```
ruby script/hours-to-google.rb --dry-run [-v]          # read-only: the plan and the diff (-v lists the shows)
ruby script/hours-to-google.rb --from 2026-12-14 --dry-run   # the plan as if today were that date
ruby script/hours-to-google.rb                          # live (what cron runs)
```

Needs `client_secret_*.json` and `gbp-token.json` at the repo root, shared with
`post-events-to-google.rb` (its `--authorize` consent covers this script too). Pings
`GBP_HEALTHCHECKS_URL` when set, else `HEALTHCHECKS_URL`. No state file, no git.

## `reviews-from-google.rb`

Copies Google reviews of the listing into `_data/reviews.yml` for the "What people are saying"
quote and the `/reviews/` page. Only five-star reviews with text are kept. Reviews by performers
are left out: the author's first and last name match a comedian profile, or the text says they
perform. A review id in `script/reviews-exclude.txt` is left out too. Each entry keeps the first
name and last initial, the month, the text as paragraphs, a card excerpt (whole sentences up to
170 characters) and show tags (`comedybrew` for reviews about the open mic or Thursdays; the
patterns are `SHOW_TAGS` in the script). The file also holds the true average and count over all
reviews and the Google links. No surname, no photo, no reply.

Where it shows:

- `_includes/review-quote.liquid` renders one review. The home page shows it between the
  upcoming shows and "All Our Shows", the calendar after the first month (written by
  `refresh-calendar-page.rb`, see `calendar-structure.md`), and a show page under its ticket
  button when a review is tagged with that show's slug. The pick rotates with the build day;
  the calendar uses the other half of the pool, so home and calendar differ.
- `pages/reviews.md` (`/reviews/`) lists every kept review under "4.8 out of 5 from 24 reviews
  on Google". Off the nav (`hide: true`), in the sitemap, indexable. Every quote links to its
  card there.
- Never add Review or AggregateRating structured data: Google calls a business's own reviews
  self-serving and asks sites not to aggregate reviews from elsewhere. `check-site.rb` fails on it.

The file is rewritten only when the reviews change; then the job commits that one file, pushes,
and pings IndexNow for `/reviews/`. Reads only, GET only, on the v4 host the posts job uses.

```
ruby script/reviews-from-google.rb --dry-run      # kept and dropped reviews with reasons, no write
ruby script/reviews-from-google.rb --no-git       # write the file, no commit, no push
ruby script/reviews-from-google.rb                # live (what cron runs)
```

Needs `client_secret_*.json` and `gbp-token.json`, shared with `post-events-to-google.rb`.
Pings `GBP_HEALTHCHECKS_URL` when set, else `HEALTHCHECKS_URL`.

## `ga-report.ts`

Daily per-show ticket-click reports from Google Analytics 4 into `/reports/<slug>/` (design:
`campaign-links.md`, "Show reports"; property: `analytics.md`). Writes `_data/reports/<slug>.json`,
`assets/reports/<slug>.csv` and the stub `pages/reports/<slug>.md`, stages exactly those paths,
commits and pushes. Shared logic and its tests: `script/lib/ga-report-lib.ts`.

```
bun script/ga-report.ts [--dry-run] [--no-push] [--show comedybrew] [--quiet]
```

Reads GA with the service-account key named by `GA_REPORTS_CREDENTIALS` (the cron path, never
expires; Viewer role is enough) or, by hand, gcloud Application Default Credentials. Pings
`GA_REPORTS_HEALTHCHECKS_URL`; a new broken `/go/` link seen in GA is sent as `/fail` so it alerts.

## `gsc-report.ts`

The weekly Search Console learning loop (access and policy: `search-console.md`; the reading guide: `seo/README.md`).
Each run stores a 28-day snapshot of query and page data in `seo/snapshots/`, scores every
page's opportunities over a 90-day discovery window against the site's own click curve
(page-two queries, bottom-of-page-one queries, well-ranked queries with few clicks, two pages
sharing one query), reads `seo/experiments.yml` to judge the page changes already made (28-day
hold, then improved, worse, flat or no data against the pre-change 28 days), writes
`seo/reports/<date>.md` plus `seo/latest.md`, and commits and pushes `seo/`. Pages under
`/comedians/` are meta-only: their bios are never proposed for change and they are aggregated
into one template-level section. Pure logic and its tests: `script/lib/gsc-report-lib.ts` (API
rows, sources) and `script/lib/gsc-loop-lib.ts` (scoring, ledger, report).

```
bun script/gsc-report.ts [--dry-run] [--no-push]
bun script/gsc-report.ts --backfill                                   # weekly snapshots back 16 months, no report, no git
bun script/gsc-report.ts --log-change /comedybrew/ "open mic zürich, open mic zurich" "Title now opens with Open Mic Zürich"
```

`--log-change` appends an experiment to `seo/experiments.yml` with today's date; commit it with
the page change. Auth is the `ga-report.ts` service account (`GA_REPORTS_CREDENTIALS`), a
Restricted user on the domain property `sc-domain:inyourfacecomedy.ch` (added 2026-09-18) with
the Search Console API enabled on its project (`inyourface-ga-mcp`). `GSC_SITE` overrides the
property; `GSC_HEALTHCHECKS_URL`, if set, gets the summary or `/fail`.

## `reindex.ts`

After a page changes: make the sitemap tell the truth, tell IndexNow, read back what Google
knows (the reasoning and the Google caveats: `search-console.md`, "Re-indexing after a change").

```
bun script/reindex.ts [--dry-run] [--no-push] [--no-inspect]        # pages changed since the last run
bun script/reindex.ts --since HEAD~5                                 # explicit git range (the first run needs it)
bun script/reindex.ts --urls /comedybrew/,/calendar/                 # these pages, no git diff
bun script/reindex.ts --all                                          # every sitemap URL to IndexNow, after a layout or include change
```

In order: finds page sources changed since the commit remembered in gitignored
`script/reindex-out/state.json` (`index.html`, `_posts`, `_comedians`, `pages`) and keeps the URLs
the live sitemap lists; bumps `last_modified_at` where the stamp is more than ten minutes older
than the file's last commit (hand edits; the generated pages stamp themselves), commits and
pushes that; waits until the live sitemap shows the new stamps (the deploy landed, up to six
minutes); POSTs the URLs to IndexNow with the key file at the repo root; reads Google's URL
Inspection for up to 30 of them (verdict, coverage, last crawl; read-only). A failed ping is
printed and ignored; only a git failure exits non-zero. Pure logic and tests:
`script/lib/reindex-lib.ts`.

## `build-gallery-data.rb` and `build-gallery-card.rb`

macOS-only authoring tools for the `/moments/` gallery; the Linux build only reads what they commit.

```
ruby script/build-gallery-data.rb import <dir> [--dry-run]         # a folder of photos (HEIC, JPEG, PNG) through the web pipeline, then build
ruby script/build-gallery-data.rb build [--rebuild] [--no-ping]   # scan assets/img/gallery/, analyse NEW images, rewrite _data/gallery.yml
ruby script/build-gallery-data.rb tag                              # prompt for a comedian slug per untagged performer photo
ruby script/build-gallery-card.rb                                  # the 1080x1080 share card, assets/img/thumbs/gallery_card.png
```

`import <dir>` is the way photos get in. Export them from Photos (or drop the WhatsApp files) into
a folder and point the script at it; `--dry-run` first shows what each frame would get. Every photo
goes through the same web pipeline (ImageMagick, `magick`): orientation baked into the pixels,
measured on a small proxy and fixed only where a number says so (blacks lifted so the 0.5th
percentile sits at or above 24/255, as in a hazy frame: black point set there; mean under 0.20:
gamma lift capped at 1.3, so a comic against a black backdrop at 0.20 to 0.25 stays as shot),
converted from the iPhone's Display P3 to sRGB, resized to 1600 px on the long edge, all metadata
stripped (iPhone files carry GPS), written as a progressive JPEG at quality 80 named
`<name>_<YYYYMMDD>.jpg` from the EXIF capture date (then a date in the file name, then Spotlight,
then the file time, and the log says which when it was not EXIF). About 140 to 260 KB per frame.
A name already in the gallery is skipped, so re-running on the same folder adds nothing; if the
skipped file is really a different photo with the same name and day (two phones at one show),
rename the source and run again. The source folder is never written to. A JPEG source is
re-encoded like everything else (one generation at quality 80), and a PNG loses its transparency
to white. The constants sit at the top of the script (`HAZE_P05`, `DARK_MEAN`, `GAMMA_MAX`,
`WEB_MAX_EDGE`, `JPEG_QUALITY`). No white balance, saturation or crop: the warm light is the look
of the wall. A HEIC dropped straight into `assets/img/gallery/` goes through the same pipeline on
the next `build` and the HEIC is then deleted (that path owns its files; `import` never deletes).

`build` needs `auge` (Apple Vision on the command line, `/opt/homebrew/bin/auge`); it types each
photo as performer, audience or moment, picks the featured ones, dates them (EXIF or filename date
when it predates the git add, else the git add) and pings IndexNow. A slug set with `tag` lives in
`gallery.yml` and survives rebuilds; the comedian's page then shows the photo. `build` (and so
`import`) commits the data plus the new images and pushes unless `--no-git`; `tag`, `reclassify`,
`delete` and `enrich` commit their data change the same way. The card script renders through
headless Google Chrome and downscales with `sips`; it does not commit.

## `ga-setup.ts` and `ga-annotations.ts`

Google Analytics configuration as code (full picture: `analytics.md`). Both read the
service-account key from `GA_REPORTS_CREDENTIALS` in `.env`, like `ga-report.ts`, but they
write, so the service account needs the **Editor** role on the GA property (Admin > Property
access management), where `ga-report.ts` only needs Viewer.

- `bun script/ga-setup.ts [--dry-run]` makes the property match the desired state declared
  in the file: 14-month event retention, `ticket_click` and `ticket_redirect` as key events,
  the custom dimensions `show`, `link`, `venue`, `show_date`, `days_to_show`, the custom
  metric `price_chf`, and the custom channel group "IN YOUR FACE channels". Idempotent;
  creates and patches, never deletes or archives. Run it after editing the desired state.
- `bun script/ga-annotations.ts [--dry-run]` turns every upcoming show date in
  `_data/calendar.yml` into a GA report annotation ("Comedy Brew @ ROBIN's" on that date),
  so every chart in GA marks show nights. Idempotent on title + date; past annotations are
  left alone. Not scheduled yet; the proposed cron line is in `automation.md`.

Neither script touches git.

## `email-monthly.ts`, `email-thankyou.ts`, `email-promo.ts`

The three Mailchimp emails, one script each (playbook, flags and the builder story: `emails.md`).
Each reads the site's own data, asks Claude for the words via the editable prompt in
`script/email-prompts/<type>.md`, renders table-based HTML plus plain text, checks it, creates a
draft campaign from harry@inyourfacecomedy.ch, reads it back and opens it in the browser. They never
send; Mailchimp's own confirm screen is the send gate.

```
bun script/email-monthly.ts [--month 2026-10 | --weeks 5] [--no-hero | --hero-title "…" | --no-hero-text]
bun script/email-thankyou.ts "<thank-you link from Lineup Maker 2000>" [--segment "<tag>"]
bun script/email-promo.ts --show <slug[,slug]> (--csv <file> | --segment <name> | --all) --brief "..." [--lang it]
   ... all: --dry-run | --copy <file> --update <web id> | --no-ai | --no-open | --yes
```

- `MC_API_KEY` comes from `.env` (or, as a fallback, the old exporter's `.env`); never tracked.
- Output lands in `script/email-out/` (gitignored): `.html`, `.txt`, `.copy.json`, `.preview.html` and an image cache.
- Shared code: `script/lib/email/` (renderer, Mailchimp client, copy, site data, images, campaign flow). Tests: `script/__tests__/email-lib.test.ts`.
- `claude` cannot be called from inside a Claude Code session; use `--copy` or `--no-ai` there.
- The monthly hero title is rendered onto the photo by a local headless Brave or Chrome (`sips` cannot draw text).
- The draft opens in Brave when installed (`EMAIL_BROWSER` overrides).
- No cron: these run by hand when there is something to say.

## `meta-lists.ts`

Builds the Meta customer-list upload files for meta-ads.md phase 0 step 4: the ticket sales
sheet, kept to people who are subscribed in Mailchimp, split into buyers whose last show was
within 12 months and older ones. Meta's own column headers (`email, fn, ln, ct, zip, country,
value`), so the upload wizard maps them without clicking.

```
bun script/meta-lists.ts [--dry-run] [--date YYYY-MM-DD] [--months 12] [--tickets <file>] [--mailchimp <file>] [--out <dir>]
```

- Inputs and outputs live in `meta-ads/lists/` (gitignored): newest `tickets-*.csv` and
  `mailchimp-*.csv` in, `buyers-recent-<date>.csv` and `buyers-lapsed-<date>.csv` out.
- Prints the counts (matched, recent, lapsed, subscribers who never bought, buyers not
  subscribed) and warns when a file is under Meta's floor of 100.
- Tests: `script/__tests__/meta-lists.test.ts`. No cron; run it before each audience refresh.

## `meta-lineup-ad.ts`

Parked since 2026-09-18: the Buyers ad set never delivered an impression (the matched buyer
lists are too small) and is paused, so nobody runs this script for now. It stays for the day
the lists are big enough. The rest of this section describes it as built.

The Buyers lineup ad (meta-ads.md phase 7). Reads the next Comedy Brew row from the Grist
`Lineups` table (Comedians Directory document: date, show, link, style), takes time, venue and
price from `_data/calendar.yml` and the names from `_comedians/`, opens the lineup link in
headless Brave and calls the page's own `window.__iyfDrawFlyer` for the post (1080x1350) and
story (1080x1920) images into `script/meta-out/` (gitignored), stamps "THIS THURSDAY" on them,
uploads the post image and creates the creative: five primary texts, five headlines and five
descriptions from `meta-ads/lineup-copy.yml` (Meta's multiple text options, one image, Book Now
to the tracked /go/ link with `utm_content=lineup-<yyyymmdd>`). The Buyers ad set holds one
`lineup-*` ad; the script gives it the new creative and this date's name each week (created
the first time). A re-run on the same date changes nothing unless `--replace`. Unless
`--skip-adset`, the Buyers ad set is checked and, if needed, set to the two buyer lists,
Advantage+ audience off, link clicks, the ramp budget from `meta-ads/config.yml` (printed
before writing).

```
bun script/meta-lineup-ad.ts --dry-run [--date YYYY-MM-DD]    # render, print the 15 texts with counts, no Meta writes
bun script/meta-lineup-ad.ts --activate [--date ...] [--skip-adset] [--replace]
```

The Buyers ad set is written by this script only (goal LINK_CLICKS, destination WEBSITE, the two buyer lists, Advantage+ off, the ramp budget). Destination WEBSITE matters: the set was created by hand as a profile-visit shell, and until 2026-09-14 the script left that in place, so Ads Manager reported "Instagram Profile Visit" as the result and optimised for it. Every run now checks it.

- Needs `META_ACCESS_TOKEN` and `GRIST_API_KEY` in `.env`; the Meta app must be Live (Development
  mode refuses creatives, error 1885183). `META_ADS_HEALTHCHECKS_URL` optional.
- Shared helper: `script/lib/meta-api.ts` (token, version, get and post, paging, errors).
- Copy: `meta-ads/lineup-copy.yml`, placeholders `{show} {weekday} {date} {time} {venue} {price}`
  filled from the calendar. Bodies over 125 characters stop the run; titles over 40 and
  descriptions over 30 get a `!` in the dry-run listing. Written for people who have been
  before: no name list, the flyer shows the faces. Edit the file, then `--replace --activate`.
- One ad per ad set is Meta's rule once a creative carries multiple texts (the ad set becomes
  "dynamic creative"; a second ad, even paused, is refused with error 1885553). Hence the
  update-in-place.
- The flyer carries a random case number, so each render is a new image and a new upload.
- Run window: the script sets the Buyers ad set's end time to show day at `lineup.ends_at`
  (config, default 18:00 Zürich), so the ad stops before doors and the ad set shows
  "Completed" until the next run moves the end time to the next show and re-activates it.
  The start of the window is simply when you run `--activate` (Monday, once the lineup is in
  Grist). No budget schedule needed on Buyers.
- Ads Manager and drafts: opening an ad's edit view saves a draft of what the view loaded; the
  view then shows that draft, not what the API changed later ("Unpublished edits" chip). Never
  publish those drafts over a script-managed ad; discard them. Read the truth with
  `bun script/meta-lineup-ad.ts --dry-run` or the API, not the edit view.
- Not scheduled yet: the first weeks run by hand on Monday. The proposed cron lines (Monday 13:00
  create paused, Tuesday 09:00 activate) are in `automation.md`.

## `meta-adsets.ts`

Writes the Cold, Warm and Intent ad sets from the `targeting:` block in `meta-ads/config.yml`
(plan: `meta-ads/creative-bank-plan.md`). Never touches Buyers (the lineup script owns it) or
the old ad set (`old_adset_id`).

```
bun script/meta-adsets.ts                 # diff per field, writes nothing
bun script/meta-adsets.ts --validate      # Meta checks the write (execution_options validate_only), nothing written
bun script/meta-adsets.ts --apply         # write the differing fields, asks per ad set
bun script/meta-adsets.ts --adset cold    # one ad set
```

Run the diff, then `--validate`, then `--apply`: the diff cannot tell you what Meta will refuse
on an edit, validate_only can. Known from 2026-09-13: changing `destination_type` from the
profile-visit value to WEBSITE and the goal to landing page views is accepted on an ad set
without ads; a `promoted_object` with the pixel is rejected on a traffic ad set (error
1885014), so the script does not send one.

Per ad set it sets: location (a city key with a radius in km, or countries), location types,
ages, locales (Meta ids), included and excluded custom audiences (by the keys in
`config.audiences`), Advantage+ audience off, the optimisation goal, billing on impressions,
destination WEBSITE, 1-day click attribution, and the base daily budget from `budgets`. An
included audience under 1,000 people is warned about before the write (Meta accepts it and
under-delivers rather than refusing). Targeting is written as one object when any of its fields moved;
the write is read back and any field that still differs is printed.

The cap: the script projects the month (every running ad set's daily budget times 30.4, plus
the ramps for the Comedy Brew dates in the next 30 days at three days each) before and after
the write. A write that would raise the projection above `monthly_cap_chf` is refused with
the arithmetic; a write that lowers it always goes through. The account spending limit in
Business settings is the hard stop; Meta does not read the config file.

If Meta rejects an include list because an audience is too small (Show clickers was under
1,000 on 2026-09-13), the script retries once without `show_clickers` and says so.

## `meta-insights.ts`

The Friday readout: Meta's numbers per ad beside the site's `/go/` counts for the same
`utm_content`, floors and verdicts (plan: `meta-ads/creative-bank-plan.md`, "The loop").

```
bun script/meta-insights.ts                  # last 14 days, every ad set in the campaign plus the old one
bun script/meta-insights.ts --days 28
bun script/meta-insights.ts --adset cold          # one config ad set
bun script/meta-insights.ts --adset cold-tonight  # one moment phase: every dated set of it in the window
bun script/meta-insights.ts --apply          # pause the "retire" ads, asks per ad
```

Since 14 November 2026 the readout covers every ad set in the campaign, not only the five in
the config: the moment ad sets `meta-moments.ts` makes (`cold-planner` and `warm-planner`,
which persist, and one `cold-tomorrow 2026-11-19`, `cold-tonight 2026-11-19`, `warm-tomorrow
...`, `warm-tonight ...` per show week) are found by name on the campaign and listed when they
spent in the window or their window is still open. The readout opens with an overview table,
one row per group (the five config keys plus the six moment phases): ad sets, ads, spend,
impressions, link clicks, CTR, landing page views, Meta ticket clicks, the site's `/go/`
clicks tagged with the group's `utm_campaign`, cost per view and per ticket click. Then the
per-ad sections: config ad sets first, the planner sets, the dated sets newest first. Moment
sections carry a line saying so: their verdicts are advice for the bank, `--apply` never pauses
an ad in them (the scheduler owns their status), and the per-ad site column is blank because
one concept runs in every dated set of a phase, so only the group count in the overview is
honest. A dated set's header shows its lifetime budget and window instead of a daily budget.

Meta recommendations, two surfaces, printed as their own section after the flags (and in the JSON): the account edge `act_<id>/recommendations` returns what Ads Manager shows as "N recommendations" (type, the ad set or ad it points at, when it appeared, Meta's lift estimate, the text, a deep link into Ads Manager), and the `recommendations` field on each ad set and ad returns per-object checks (for example a language mismatch between copy and targeting). Not every pill is exposed: on 2026-09-14 Ads Manager showed two per ad set, the API one (the Reels video nudge) plus one per-ad item. The script reads them and never applies any: there is no API call that applies a recommendation, and each one is an Advantage+ toggle, a creative asset or a targeting change that the Saturday review decides on. If the edge fails the readout warns and still writes.

Writes `script/meta-out/insights-<date>.md` and `.json` (gitignored). Columns per ad: spend,
impressions, frequency, link clicks, landing page views, Meta ticket clicks (the custom
conversion `offsite_conversion.custom.<id>`, 1-day click), the site's `/go/` clicks for the
ad's `utm_content` (matched by ad name, then ad id; the report's own window is printed in the
header), cost per ticket click and per landing page view, verdict, note. Per ad set the header
carries status, budget, goal, 7-day frequency and the sizes of its audiences; the window is
tagged with the number of Comedy Brew dates inside it.

Verdict rules (`insights:` in config, defaults in `lib/meta-api.ts`): an ad set ranks on cost
per ticket click when at least two of its live ads have `ticket_floor` (10) ticket clicks,
else on cost per landing page view for ads with `lpv_floor` (30) views; an ad under both
floors is `untested`, or `starved` when it has been under for `starved_after_days` (28) while
a sibling passed; a ranked ad worse than `retire_factor` (1.5) times the ad set's median is
`retire`, at most `max_retire_per_adset` (2) per run, never below two live ads; an ACTIVE ad
with `ctr_floor_impressions` (500) impressions and under `ctr_floor` (1.0) link clicks per
hundred is `change` (redo the card, `meta-bank.ts --refresh`; never paused by `--apply`, and an
ad refreshed inside the window is counted from its refresh date). Buyers and the
old ad set are `protected`: reported, never paused. Flags: 7-day frequency over
`frequency_flag` (3.5), or an ad set over CHF 3 per ticket click. Ranking is inside one ad set
only; never compare Cold with Intent, because Cold sends the visitors Intent later converts.

Tests: `script/__tests__/meta-insights.test.ts` covers both scripts' pure parts (verdicts,
floors, median, retire cap, starved rule, the site join, the calendar count, the desired
targeting, the diff, the post body, the month projection, the cap rule).

## `meta-bank.ts`

The creative bank for the Cold, Warm and Intent ad sets (plan: `meta-ads/creative-bank-plan.md`).
The concepts live in `meta-ads/bank/{cold,warm,intent}.yml` (tracked): one body, one headline,
one description, one image spec and a status per concept. Images are rendered through the
site's own pages in headless Brave (`script/lib/headless.ts`, shared with the lineup script):
`/adcard/` paints a headline over a photo or on a brand field in six looks (photo, swiss, type,
chalk, station, logo), `/week/` paints the week list for the calendar concepts, and a `clip`
concept is a phone video Harry supplies. The photo look takes a season tint (`image.season:
winter` in the bank, `season=winter` on the page): an ember scrim and a gold rule above the
headline, the photo untouched. `season: xmas` (the Christmas Special of 17 December 2026) keeps
that scrim and adds the Sinned flyer's fairy lights along the top, its red CHRISTMAS SPECIAL
ribbon in place of the gold rule and a little seeded snow that stays off the face and the words.
`image.postit` (`postit=` on the page, photo look only, 60 characters at most) sticks a yellow
post-it with that line in marker ink on the upper part of the photo, on the side away from the
`focus` face and clear of the logo and the headline. A render of a tinted concept also writes its plain twin
(`<id>-plain-<format>.png`) and `meta-ads/creative/bank/season-compare.html`, the tinted card
beside the plain one, so the tint is judged on the same photo and words (`meta-ads/winter-plan.md`).

```
bundle exec jekyll build --future                       # the local render reads _site/
bun script/meta-bank.ts --render --local                # every group, post and story
bun script/meta-bank.ts --render --local --group cold --only C1,C3
bun script/meta-bank.ts --render --base https://inyourfacecomedy.ch   # from the live site
```

Output: `meta-ads/creative/bank/<group>/<id>-post.png` and `-story.png` (gitignored) and a
contact sheet at `meta-ads/creative/bank/index.html`. The loader refuses a body over 125
characters or a concept without an image style.

```
bun script/meta-bank.ts --push --dry-run          # what would be created for every status: live concept
bun script/meta-bank.ts --push --activate         # upload, creative, ad per concept, switched on
bun script/meta-bank.ts --push --only C5,C9       # named concepts whatever their status, left PAUSED
```

`--push` makes one ad per concept: the post and the story image uploaded to the account's
image library, one single-text creative with `url_tags` `utm_content={{ad.name}}` so the site
report lists clicks per ad, and one ad named `<group>-<id>` in the group's ad set, PAUSED
unless `--activate`. The creative is an `asset_feed_spec` with ONE body, ONE title and ONE
description (the concept's or the group's), Book Now, the `/go/` series link with the ad set
as the campaign, and two placement rules: the 9:16 story image on Facebook and Instagram
Stories and Reels (priority 1), the 4:5 post image on every other position of every platform
(priority 2, platforms only, so nothing is left uncovered). Every Advantage+ creative feature
is opted out explicitly (`CREATIVE_FEATURES_OFF`, the list Meta stored on the first push), so
Meta adds no text variations or image changes. A multi-text creative would turn the ad set
dynamic-creative (one ad allowed), so every bank ad is single-text; text variants are separate
concepts. It never creates a concept twice (the ad set is read by name, and
`meta-ads/creative/bank/state.json` remembers ids), refuses a concept missing either image,
refuses to add a seventh live ad to an ad set, skips clip concepts with a note, and waits out
Meta's per-account request limit (code 17, after about ten creations in a row). The bank
files' `status` is the human intent: `live` is pushed and on, `resting` is pushed and paused
for this round, `bench` waits for its first push, `retired` was paused by the readout. First push 2026-09-13: cold C1, C2, C3, C4, C7, C8; warm W1, W2, W6; intent I1,
I3, I5.

```
bun script/meta-bank.ts --sync                    # diff: pushed ads whose on/off state differs from their concept's status
bun script/meta-bank.ts --sync --apply            # pause the resting and retired ones, switch live ones back on (asks first)
```

`--sync` exists because Meta feeds one or two ads per ad set and starves the rest: in the
first week 75 percent of Cold's spend went to one ad of six, and four never came near the
readout's floor. So only two or three run per set at a time. To rotate, change `status` in the
bank files (`live` and `resting`) and run `--sync`; do it at a fortnight boundary together
with any budget change, since each batch of edits costs the ad set some learning.

```
bun script/meta-bank.ts --push-video --dry-run    # the video ads that would be made
bun script/meta-bank.ts --push-video --validate   # upload video and images, Meta checks the creative, nothing else is made
bun script/meta-bank.ts --push-video --activate   # creative and ad per concept, named <group>-<id>v, switched on
```

`--push-video` makes the video ads. A concept gets one by carrying a `video:` block, for
example `video: { composition: FifthLanguage }`: the composition is rendered beforehand in
`video/` (`bun scripts/Render.ts FifthLanguage`, see `video/README.md`) and read from
`video/out/<composition>.mp4`. The ad is named `<group>-<id>v` and carries the concept's own
words, the 4:5 image for feeds and the video for Stories and Reels, with the 9:16 still as the
video's thumbnail (so run `--render` for the concept first). By default the still ad
`<group>-<id>` runs beside it as its twin, for a like-for-like comparison; `twin: false` makes
the video ad only. The upload goes to `act_<id>/advideos` as a multipart form (`postForm` in
`lib/meta-api.ts`), is cached in state.json by the file's hash so a rerun never uploads the same
render twice, and the script waits until Meta reports the video ready before it makes the
creative. Image and video in one asset feed need `ad_formats: AUTOMATIC_FORMAT`; Meta accepted
that with a single text on 2026-09-18. `--sync` treats the video ad like the still: it follows
the concept's `status`.

```
bun script/meta-bank.ts --video-audience          # read only: the videos the audience must hold, and whether config knows it
```

`--video-audience` is the helper for the one audience made by hand, "IYF Video viewers 50%"
(watched at least half of a bank video, 365 days). Through the API Meta refuses a video that
was uploaded to the ad account (error 2654, "isn't associated with a Page"), so the audience is
created in Ads Manager; the helper prints the video ids to pick, finds the audience by its exact
name, and says what `meta-ads/config.yml` still needs. Run it after every new `--push-video` and
add the new video to the audience in Ads Manager.

```
bun script/meta-bank.ts --refresh --only C17 --dry-run   # what would move: the ad, its creative, the bank's current headline
bun script/meta-bank.ts --refresh --only C17 --validate  # uploads the images, Meta checks the creative, writes nothing
bun script/meta-bank.ts --refresh --only C17             # new creative from the bank, the SAME ad moves onto it
```

`--refresh` is for an ad whose text or picture changed in the bank after it was pushed (first
use: cold-C17's headline, 29 September). It re-uses the push creative spec with the current
bank entry and the rendered images (run `--render --only <id>` first), creates the creative,
changes the ad's creative in place (same id, name, url_tags and history; Meta reviews it
again and it re-enters learning) and writes `previous_creative_id` and `refreshed` to
state.json. Nothing is refreshed without `--only` or `--group`. `meta-insights.ts` reads the
`refreshed` date and counts that ad from there, so the old creative's numbers do not sit in its
verdict.

```
bun script/meta-bank.ts --restory --dry-run       # ads in state.json still on the first push's one-image creative
bun script/meta-bank.ts --restory --validate      # Meta checks each new creative (validate_only), writes nothing
bun script/meta-bank.ts --restory                 # new creative per ad, the ad moved onto it, old id kept in state.json
```

`--restory` exists because the first push sent one 4:5 image in a plain `link_data` creative
and Ads Manager then recommended a 9:16 asset for Reels on all three ad sets. It uploads the
story image, creates the two-image creative, and changes the ad's creative in place (same ad
id, name and url_tags; Meta reviews the ad again, and an ad that has been delivering re-enters
learning, so do it early). The new creative id is written to state.json before the ad update
and picked up on a rerun, so a crash never makes a second creative; `previous_creative_id`
keeps the old one. Ads with a `story_hash` in state.json are skipped. `--validate` uploads the
story image (a library image, free) and sends the creative with `execution_options`
`validate_only`; Meta checks the creative alone, not the ad update, so the go for real is
the only full proof.

Story cards paint inside the Reels safe zone (`drawAdCard` raises the story key-content area
to 270 px top and 690 px bottom, about 14 and 35 percent, where Reels draws its own controls);
post cards keep the flyer spec. The Swiss look puts its logo under the words when they reach
the floor.

The `/adcard/` page also works by hand: `headline`, `sub`, `style`, `photo` (a gallery path)
and `format` in the URL, a Download PNG button. The photo look also reads `focus`, `season`
(`winter` or `xmas`, a button each) and `postit` (a form field, the handwritten line on the post-it). The station look splits `sub` on ` | ` into
board rows and sits on a subtle backdrop, the Comedy Brew feature photo darkened most of the
way to ink (`bg=` in the URL or `image.bg` in the bank file overrides it; empty for none). The
contact sheet is rebuilt from every image on disk after each render, so a `--only` run never
shrinks it. Contrast pairs for the six looks sit in `newStylePairs()` and `bun test` holds them
at the WCAG floors like every other style.

### Moment ads and the board

A concept with a `moment: { phase, when }` block (planner, tomorrow or tonight; any, wet or long_weekend) says "tonight" or "tomorrow", so it may only run inside its window: `--push` skips it and refuses it with `--only`, and `meta-moments.ts --setup` puts it in its moment ad set instead. Its ads are recorded in `meta-ads/creative/bank/moments-state.json`, apart from `state.json`, so `--sync` never touches them.

The board (`meta-ads/creative/bank/index.html`) lists only live and bench concepts: resting and retired ones stay paused on Meta for their data but leave the board. Sections run evergreen first, then each moment by condition; every card names its ad set (`adset_cold`, `cold-tomorrow`, ...) and its state as Meta reports it: running now, in review, picked and waiting for its window, standby (a moment ad whose condition did not hold), off, or a problem. `--board` rebuilds it from Meta (read only); `--render` and every real `meta-moments.ts` run rebuild it too.

## `meta-moments.ts`

The moment scheduler (plan and reasons: `meta-ads/moments-plan.md`). Moment ad sets in the Comedy Brew campaign copy the targeting and goal of `adset_cold` and `adset_warm` and hold the bank's moment ads (concepts with a `moment:` block; `meta-bank.ts --push` refuses them). Two kinds: the persistent planner sets `cold-planner` and `warm-planner` (daily budget, switched by status), and a fresh pair per show for tomorrow and tonight, named `cold-tonight 2026-10-15` and so on, with a lifetime budget and the window's start and end written on Meta. Each run puts Meta in the state this moment needs and changes nothing that is already right:

| Today (Zürich) | Moment ad sets |
|---|---|
| Friday, six days before a Comedy Brew (or the first run after) | the show's four tomorrow and tonight sets are created, ACTIVE, with their start, end and lifetime budget; their twelve ads go into review at once |
| Saturday to Monday before the show | planner on, ends Monday 23:59 |
| Wednesday | Meta runs the tomorrow sets 00:00 to 23:59 by itself |
| Thursday, show day | Meta runs the tonight sets 00:00 to 18:00 by itself |
| otherwise, or no Brew within six days | planner paused; the week's sets wait for their start or are over |

`--ahead 2026-12-03,2026-12-10` makes the tomorrow and tonight sets of shows weeks away now, so Meta
reviews their ads early (the winter lines, `meta-ads/winter-plan.md`): the same bodies the Friday run
would write (lifetime budget from the plan with the holiday read and no weather, start and end on
Meta), the ads created, the pick made (season, long weekend or any). From six days before the show the
daily run owns the sets as if it had made them: it fills a missing ad, sets the budget to the forecast
plan and picks again with the weather. `--dry-run` lists what it would make, `--dry-run --validate` has
Meta check the bodies. Each date must be a Comedy Brew in `_data/calendar.yml` and after today.

Inside every ad set of the coming show it switches on the ad for the condition and pauses the others, on every run from the Friday on (so a sleeping Mac leaves the last pick, never a wrong line): `long_weekend` when the Friday after the show is a Zürich public holiday (OpenHolidays API, a computed list if it is down), else `wet` on tomorrow and tonight when the MeteoSwiss local forecast for show day has 3 mm of rain or more at postcode 8001, a 60% evening chance of rain, or a high 5 °C below the two days before (station Zürich Fluntern), else `any`. The weather is read fresh on every run. Budgets come from `moments:` in `meta-ads/config.yml`: the weekly envelope, 70% Cold, split planner 20, evergreen 20, tomorrow 20, tonight 40, wet and long weekend boosts of 1.5 capped at 1.75, dropped when the month would pass `monthly_cap_chf`, then the city-event factor from `meta-ads/city-events.yml` on the three moments (the Lucy lights night, a quarter of the money; `meta-ads/moments-plan.md` section 4). It also writes the evergreen `adset_cold` and `adset_warm` daily budgets. Never touches the old carousel.

Why a fresh pair per show (9 October 2026): on 7 and 8 October the daily-budget tomorrow and tonight sets were unpaused by cron at 11:15 and 07:30, Meta's delivery ramp took three hours, and a daily budget is paced over the calendar day, so each window spent 42 to 52 percent of its money. Meta refuses to move `start_time` on an ad set that has run (error 1487057) and refuses a daily-budget ad set scheduled under 24 hours (1487793), but accepts a lifetime-budget ad set with a Thursday 00:00 to 18:00 window. So the week's sets are made days ahead with start and end on Meta; Meta starts them at midnight and paces the whole lifetime budget into the window. The lifetime budget follows the forecast on every run (the wet boost), and so does the end. Creatives are made once and reused every week (`creatives` in the state file; `utm_campaign` stays the bare key, so reports keep grouping by moment); the ads are new each week and reviewed days before they run. The 4 October `cold-tomorrow`, `cold-tonight`, `warm-tomorrow` and `warm-tonight` sets are retired in the state file (`retired_adsets`), paused on Meta, never deleted. A show that leaves the calendar while its window is ahead has its sets paused by the next run. Old week sets stay on Meta for their data.

```
bun script/meta-moments.ts --setup --validate     # Meta checks the planner ad sets, writes nothing
bun script/meta-moments.ts --setup                # once: the planner ad sets (paused) and their ads (reviewed at once)
bun script/meta-moments.ts --dry-run              # what now needs, nothing written
bun script/meta-moments.ts --dry-run --validate   # the same, and Meta checks the week's ad set bodies (validate_only)
bun script/meta-moments.ts --dry-run --at 2026-10-08T08:00:00+02:00   # pretend it is then
bun script/meta-moments.ts                        # the cron run
bun script/meta-moments.ts --refresh --only W18 --dry-run    # a moment line whose text or picture changed: what would move
bun script/meta-moments.ts --refresh --only W18 --validate   # Meta checks the new creative, writes nothing
bun script/meta-moments.ts --refresh --only W18              # new creative; the ads that can still run move onto it
```

Ids live in `meta-ads/creative/bank/moments-state.json` (gitignored); each run appends to `script/meta-out/moments-<date>.md` and rebuilds the local board. A new moment concept: add it to the bank, render it, run `--setup` again (it only makes what is missing). A changed moment concept: edit the bank, render it, then `--refresh --only <id>`: the cached creative is replaced (so later weeks use the new one) and the planner ad, or the ads in tomorrow and tonight sets whose window has not ended, move onto it, keeping their ids; ended sets keep the old creative. Pure logic in `script/lib/moments-lib.ts`, tests in `script/__tests__/moments-lib.test.ts`.

## `eventfrog-sales.ts`

Comedy Brew ticket sales from the Eventfrog Organizer API beside the Meta spend: snapshots, the
sales curve, the capacity guard, the profit line and the Saturday review. The design and every
threshold: `~/Documents/2026-09-13-comedy-brew-sales-tracking-strategy.md`. Config: the
`comedybrew:` block in `meta-ads/config.yml`. Key: `EVENTFROG_ORGANIZER` in `.env`.

```
bun script/eventfrog-sales.ts --poll --slot daily      # cron 10:30 daily: next two shows, snapshot and order rows, readout; a past show within 7 days gets its final record
bun script/eventfrog-sales.ts --poll --slot midday     # Tue and Wed 13, 17, 20: the next show only
bun script/eventfrog-sales.ts --poll --slot showday    # Thu 10 to 20 hourly: the next show; no-op when today is not a show
bun script/eventfrog-sales.ts --backfill [--limit 6]   # past Comedy Brews: order rows, check-ins, payouts, spend, final records
bun script/eventfrog-sales.ts --final [--date D]       # the final record for a past show
bun script/eventfrog-sales.ts --guard [--apply]        # capacity guard for the next show; dry-run prints, --apply writes to Meta
bun script/eventfrog-sales.ts --review                 # Saturday: review-<date>.md and the ramp verdict for the coming week
bun script/eventfrog-sales.ts --curve 2026-09-10       # a past show's curve from the order rows
```

Read-only by construction: `lib/eventfrog-api.ts` has one method, `get`, a whitelist of the six
read paths, the key in the Authorization header only, `X-RateLimit-Remaining` read on every
call (waits for the minute under 5), one wait on a 429, a hard cap of 40 calls per run, and
401 or 403 raise `EventfrogAuthError` (the Healthchecks fail ping says "key rejected"). The
key Harry created has write and delete rights; nothing here can use them, and the plan is to
swap it for Eventfrog's read-only Organiser key type.

Files, all under `script/eventfrog-out/` (gitignored): `sales.jsonl` (append-only, one
snapshot per poll per show: tickets, students, cancelled, orders, gross, capacity, remaining,
last order), `orders.jsonl` (one row per order keyed by order id: dates, counts, money,
payment; no name, no email, no ticket ids), `shows/<date>.json` (the final record: check-ins,
payout, Meta spend per ad set in the Friday-to-Thursday window, site clicks from
`_data/reports/comedybrew.json`, blended net price, ads per ticket, whether the ramp ran,
profit), `guard.json` (every guard action with its reason, and the ramp state), `events.json`
(the day's Comedy Brew list from the API, so hourly slots make one call), `sales-<date>.md`
and `review-<date>.md`.

The capacity guard reads a projection inside 72 hours of the show (sold divided by the share
of a night usually sold by then, from the order rows, the export baseline under three shows):
at capacity minus `door_reserve` the ramp is put back to base on Warm, Intent and Buyers; at
`seats_left_ramp_stop` seats left the same; at sold out the dated `lineup-<date>` ad is
paused. No ad set is ever paused and Cold and the old ad set are never touched. The profit
guard is the review's ramp verdict: full, half or off from the four-show median of ramp francs
per extra ticket (ads per ticket over all tickets until base-only weeks exist) against
`ramp_warn_share`, `ramp_stop_share` and `ramp_restore_share` of the blended net price,
with a two-clean-week restore. It is advisory: Harry sets the ramp on Saturday.

Healthchecks: create a check "IYF Eventfrog sales" (grace 26 hours), put its URL in `.env` as
`EVENTFROG_HEALTHCHECKS_URL`. Every run pings success; readout lines go to `/log`; a guard
action, a sold-out show or a rejected key goes to `/fail` (Telegram).

The daily slot runs from cron at 10:30 since 2026-11-14 (`automation.md`), after the GA report
it reads site clicks from. The other three lines (Tuesday and Wednesday polls, the hourly
show-day poll, the Saturday review) are documented there and not installed. The organizer
listing drops past events within days (on 2026-11-14 it started at the show two days before),
so the final record must come from the daily run the morning after a show; a show it missed
needs a read by event id.

Tests: `script/__tests__/eventfrog-sales.test.ts` (the client's refusals and headers, redaction,
capacity with the student sub-category, Zürich time across the October change, the window,
slots, the curve, the projection, the pace, the guard table, blended net, profit, the ramp
verdict with hysteresis, the site click join).

## `eventfrog-content.ts`

Keeps the Comedy Brew pages on Eventfrog in one state: the series page (the event group) and
every upcoming date get a title, a short description and a description built from one
template, a hook line per date from `_data/eventfrog-copy.json`, and the show's history read
from the organiser account (first night February 2022, nights so far, rounded down to tens).
Built 2026-10-14 after the group page turned out to have no price and no buy button and the
per-date pages carried the old copy (694 clicks, 13 orders on 8 October).

```
bun script/eventfrog-content.ts                           # dry run: what would change, per page
bun script/eventfrog-content.ts --apply                   # write the differences, read each back
bun script/eventfrog-content.ts --apply --only 2026-10-22 # one date
bun script/eventfrog-content.ts --group-only | --events-only | --verbose
```

The title is a fixed prefix, `Comedy Brew, English Stand-Up`, a colon (Eventfrog strips a pipe), then the
hook of at most 29 characters: Eventfrog caps a title at 60 (the spec says 255, the API says 60), on groups too, which is why the series title is short. Three things depend on the prefix: the Eventfrog page title is our title plus
"in Zürich | Comedy & Cabaret" (so no city in ours), the thank-you email finds the Mailchimp
tag by the words "Comedy Brew", and Google weighs the front of a title. The hook is the pool
walked one line per week from the first night, so a date keeps its line, consecutive
Thursdays never repeat, and editing the pool shifts future dates once. The description
leads with the hook, then the night, then the buy-now line (seats, sell-outs, door sales), then one five-star Google review for the date (two newest on the series page) from `_data/reviews.yml` with the all-reviews Google link,
then the calendar, FAQ and Comedy Brew page links with UTM tags (`utm_source=eventfrog`,
`utm_medium=referral`, `utm_campaign=comedybrew`, `utm_content=event-<date>` or `series`),
and harry@inyourfacecomedy.ch as the contact. No price in the text: the ticket block above
it shows the price. The series page says how long and how many Thursdays.

Writes go through `lib/eventfrog-write.ts`, the one write path in the repo. For copy it is one verb, PATCH,
two paths (an event, an event group), and a body built from the three copy fields only
(title, shortDescription, description) under the object's existing locale key (events carry
`de_CH`, the group `en_CH`; the API supports one entry per object). Ticketing, visibility,
dates and tracking cannot be reached from it. It needs its own key, `EVENTFROG_ORGANIZER_WRITE`
in `.env` (an Organiser key of the read/write type; the read-only `EVENTFROG_ORGANIZER` answers
403 on a PATCH), a cap of 20 writes per run, and a read-back after every write that compares
what the page says (entities decoded, tags dropped, hrefs kept) so Eventfrog's editor
re-encoding the HTML does not count as a change. A run with nothing to do writes nothing.
Healthchecks: `EVENTFROG_CONTENT_HEALTHCHECKS_URL`, optional.

Tests: `script/__tests__/eventfrog-content.test.ts` (the writer's refusals, body shape, cap
and headers; the hook walk; the title rules; the history matcher over the four historical
names; the copy's contents; the comparison; the plan).

The pool file has two more keys. `dates` pins a hook to one day (`"2027-05-06": "Day off?
Make a night of it"`): a pinned line beats the walk for that date only, follows the same
rules (29 characters, no closing punctuation, no city) and may name the season or a long
weekend, never a forecast. `horizon` is the last Thursday `eventfrog-dates.ts` creates.

`specials` is for a one-off night (first use: the Christmas special "Santa, I Have Sinned" on
17 December 2026). An entry under a date gives that page its own short description (`short`,
at most 255 characters) and its own opening paragraphs (`lead`: pairs of a bold lead and its
text), in place of the open mic opening. The title is still the date's pinned hook, so the
date must be pinned under `dates` too, and the night, ticket, review and link paragraphs
still come from the template (`seats` changes the seat count in the ticket paragraph when the
night is in another room). Comedian names are fine here (it is one night with a fixed
bill); change the entry when the bill changes and the next run rewrites the page.

### `eventfrog-emblem.ts`

Puts a flyer on one Comedy Brew date for a one-off night. Every date carries the standing
Comedy Brew flyer it was copied with; this replaces the image of one date and nothing else
(`PUT /organizer/v1/events/{id}/localizedinfos/{locale}/emblem`, a multipart form with the
file and the credits line, through `putEmblem` in `lib/eventfrog-write.ts`: events only,
never the group, no delete). The file is a PNG in the 784 x 479 ratio; Eventfrog resizes a
larger one and stores a webp. Dry run by default; the run reads the page back and fails when
it still names the old image. To go back, run it again with the standing flyer.

```
bun script/eventfrog-emblem.ts --date 2026-12-17 --file <flyer.png>           # dry run
bun script/eventfrog-emblem.ts --date 2026-12-17 --file <flyer.png> --apply   # upload, read back
```

## `eventfrog-dates.ts`

Creates the Comedy Brew Thursdays that do not exist yet on Eventfrog, up to the `horizon` in
`_data/eventfrog-copy.json`. Each one is a copy of the latest published date through the
Organizer API's copy endpoint (`POST /organizer/v1/events/{id}/copy`: begin and end in
local time, the time zone, the locale and the title), read back and compared with the source
on the group, the times, the ticket categories (Normal CHF 10 with 60 seats, Students CHF 5
as the sub-category), the emblem, the location and the online payment setup. Group and times
are patched when off; anything else that differs stops the run before the next date. The copy
then gets its own title, short description and description from the content template at once.
Built 2026-10-30 for the 30 Thursdays of January to July 2027.

```
bun script/eventfrog-dates.ts                             # dry run: the missing Thursdays and their titles
bun script/eventfrog-dates.ts --apply --only 2027-01-07   # one date
bun script/eventfrog-dates.ts --apply                     # all of them, ten seconds apart
```

Two things Eventfrog decides. A copy arrives unpublished and the API has no publish
operation, so after a run Harry publishes each new date in the Cockpit (the run lists them).
And the organiser listing does not return unpublished events at all, so the script keeps every
id it created in the gitignored `script/eventfrog-out/dates-state.json`, reads those events by
id on the next run, counts them as existing and repairs their copy if it drifted; a date
deleted in the Cockpit answers 404 and is created again. Once a date is published the listing
owns it and the daily `eventfrog-content.ts` run keeps its copy. Gaps before the latest
published date are never filled: a skipped week there was a decision. Nothing is deleted.

Writes go through `lib/eventfrog-write.ts`: `copyEvent` (the copy path only, five fields) and
`patchPlacement` (an event's group id and times, nothing else) beside the content job's
`patchCopy`. Needs `EVENTFROG_ORGANIZER_WRITE`. A created date costs about six API calls, so
the pacing keeps a batch under the account's 30 calls a minute. Hand-run; nothing schedules it.

Tests: `script/__tests__/eventfrog-dates.test.ts` (the missing-Thursday list, the copy
request and its body, the copy verb and the Location header, the placement patch and its
whitelist, the read-back comparison in Zürich time, the ticket category comparison, the state
file, pinned lines in the pool and in the content job).

## `robins-calendar.ts`

Mirrors the website calendar (`_data/calendar.yml`, venue `robins` only) into the Apple calendar
shared with the ROBIN's bar staff. It writes to the local Calendar store through
`script/lib/ekcal.swift` (EventKit, compiled on first run into the gitignored `script/robins-out/`);
iCloud carries the events to the staff. Whatever runs it needs the Calendars permission
(System Settings, Privacy & Security, Calendars). The calendar is `ROBINS_CALENDAR` in `.env`, its
exact title in Calendar.app; there is no password or id to store.

```
bun script/robins-calendar.ts --dry-run                       # the plan, nothing written
bun script/robins-calendar.ts                                 # writes to the calendar named in .env
bun script/robins-calendar.ts --calendar "Test Calendar"      # a one-off run against another calendar
```

One event per show date: title `🎤 Comedy Brew [Back]` (microphone, show name, room tag; the room is
in the title only), notes with the host line (the post's `hosts:` and `hosts_label:`) and, in the
last three days before a show, a `Tickets: 12` line from the read-only Eventfrog client. The
organiser key sees our own events only (Comedy Brew today); every other show gets no Tickets line.
The url is the show page plus `#<date>`, which is also the key that finds the event again.

Room: `room: front` or `room: back` in a post's front matter wins; otherwise Front (the small room,
30) in July and August and Back (the bar room, 120) the rest of the year.

Humans win. `script/robins-out/state.json` remembers what the script last wrote, per field. A field
that no longer holds that value was edited by a person and is never written again; in edited notes
only the line that starts `Tickets:` is kept fresh. An event a person deleted is not recreated. A
hand-made event within two hours of a show's start (no `#<date>` key in its url) is left alone and
no twin is made. A show that leaves the website is reported, never deleted: the helper has no
delete at all. `--force` is the way back: every field of the script's own events counts as ours
again and is reset to the website's version (hand-made events stay untouched).

Placeholders. A date ROBIN's has confirmed before the show has a ticket link goes into the calendar by
hand: `[Placeholder]` somewhere in the title (`🎤 Chadmax [Back] [Placeholder]`), no url. The website
only knows shows with a ticket link, so the day a show turns up in `_data/calendar.yml` on a
placeholder's date, the script takes the placeholder over: the full title without the marker, the
real times, notes, location, and the key as url. A room tag in the placeholder's title and note
lines a person added (lines without the marker) carry over and count as human edits, so they stick.
The calendar is read 400 days ahead for this, well past `--days`, and a show taken over that far out
stays in the sync. A placeholder with no show yet is reported as `waiting` and never touched. Only
the date is matched: move the placeholder if the date moves, and delete it by hand if the show is off.

`--first-load` (with `--dry-run` first) is the one-time takeover of a calendar people filled by hand:
every repeating series is ended from its next occurrence on (history stays), a hand-made one-off in
the slot of a website show is replaced by ours, "front" in its title or notes carries over as
`[Front]` and is recorded as a human edit so it sticks, and hand-made events that match no website
show stay untouched. `--keep-dates 2026-12-31` keeps a plain copy of a series occurrence. It refuses
to run on a calendar the script has already written to. The helper's `remove` op exists only for
this: it needs the event id, exact start and exact title. "Comedy @ ROBINs" was taken over on
2026-09-18 (backups in `script/robins-out/`); the daily run for it is plain
`bun script/robins-calendar.ts` with `ROBINS_CALENDAR="Comedy @ ROBINs"` in `.env`.

Schedule: a launchd agent, daily 11:05 (after the 09:00 refresh, clear of the hourly Thursday sales
poll). Not cron: cron runs outside the login session, so macOS refuses it the Calendars permission
without ever showing a prompt. The agent starts the helper, which asks for access and then runs the
script: `script/robins-out/ekcal run /Users/harry/.bun/bin/bun script/robins-calendar.ts`. The
permission is pinned on the process launchd starts, and only `ekcal` carries the usage description
(an Info.plist the script links into it) that lets macOS prompt. Started as plain `bun ...` the
request is pinned on bun and refused silently (tried 2026-09-18).

```
cp script/launchd/ch.inyourfacecomedy.robins-calendar.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/ch.inyourfacecomedy.robins-calendar.plist
launchctl kickstart gui/$(id -u)/ch.inyourfacecomedy.robins-calendar     # run now; click Allow on the first run
launchctl print gui/$(id -u)/ch.inyourfacecomedy.robins-calendar | grep -E "runs|last exit"
launchctl bootout gui/$(id -u)/ch.inyourfacecomedy.robins-calendar       # uninstall
```

Log: `script/robins-calendar.log` (each run appends). The helper is rebuilt
only when the text of `ekcal.swift` changes (a sha256 beside the binary); a rebuilt binary loses its
grant, so kickstart the agent once afterwards and answer the prompt. "calendar access denied" in
the log means exactly that. A Mac asleep at 11:05 runs the job when it wakes.

Tests: `script/__tests__/robins-calendar.test.ts` (room rule, title, key, notes, the human-edit rules, `--force`, placeholders and their takeover).
