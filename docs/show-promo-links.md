# Show Promo Links — the `/comedians/` URL scheme

Share `https://inyourfacecomedy.ch/comedians/` with query parameters to turn the comedians
page into a **show lineup**, a **show promo**, or an **after-show thank-you** — all client-side,
all from one static page. Nothing is server-rendered: `assets/js/comedian-lineup.js` reads the
query string in the browser and reshapes the page.

Use it to:

- **Promote an upcoming show** — one link shows the show's hero (image, date, tickets) plus its bill.
- **Recap a lineup** — email attendees / post a link that lists exactly who was on.
- **Thank people after a show** — same hero, but the buttons switch to "follow us / leave a review".

---

## TL;DR

```
# Just a lineup (no show chrome):
/comedians/?lineup=woocash,joana,nik

# Structured bill:
/comedians/?host=harryf.cks&first=joana,nik&second=omar,zeina

# Promote a show (hero with image + date + tickets) and feature a headliner:
/comedians/?show=brexiles&headliner=woocash&first=joana,nik&second=omar

# After the show — thank attendees, send them to follow/review + more shows:
/comedians/?show=brexiles&thankyou&headliner=woocash&first=joana,nik&second=omar
```

---

## How it works (and why it's spam-safe)

The page embeds a small JSON catalog of **existing IYF shows** at build time (every post that
has a `ticket_url`). The script can only ever resolve `?show=` against that catalog — title,
description, next date, ticket link, show page and feature image all come from our own curated
site data. **A crafted link can never point the hero at an arbitrary external site.** An unknown
`?show=` slug simply shows no hero change.

Slug matching is **case- and separator-insensitive**: `pulp-non-fiction`, `pulpnonfiction` and
`PulpNonFiction` all resolve to the same show; `harryf-cks` matches `harryf.cks`.

With **no parameters**, the page is left exactly as it is: the full roster in the usual random
priority order, normal "Comedians" hero, no banner.

---

## Parameters

| Param | Example | What it does |
|-------|---------|--------------|
| `show` | `show=brexiles` | Turns the page's top hero into that show's hero — feature image, dim scrim, `Wed · 17 Jun` date, split title, **Get Tickets** + **About this show**. Sourced only from the show catalog. |
| `headliner` | `headliner=woocash` (or `=woocash,joana`) | Features the comedian(s) first, in a larger centred grid. One or more (co-headliners). |
| `lineup` | `lineup=woocash,joana,nik` | A flat, ordered subset of comedians. No section label on its own. |
| `host` | `host=harryf.cks` | Labelled section "Host" (or "Hosts"). |
| `first` | `first=joana,nik` | Labelled section "First Half", in appearance order. |
| `second` | `second=omar,zeina` | Labelled section "Second Half", in appearance order. |
| `thankyou` | `thankyou` (or `thankyou=1`) | **After-show mode** (pair with `show=`). Same hero styling; swaps the lead-in copy and the two buttons (see below). On when present unless the value is `0`/`false`/`no`/`off`. |

You can combine `headliner` with either the flat `lineup` or the structured `host`/`first`/`second`.
You can also combine `host` with a flat `lineup` (`host=…&lineup=…`) for a **hosted, single-set**
show — it renders a "Host" section followed by a "Line-up" section. A comedian listed in two places
is placed once (first mention wins). Comedians whose slugs don't match any card are skipped (logged
to the console). When any lineup param is present, comedians **not** named are dropped from the page;
with `show=` alone (no lineup), the full roster stays.

> **Don't hand-build these by hand — use Lineup Maker 2000.** The `/lineup/` tool (see the last
> section) generates every link below, plus a WhatsApp-ready running order, from a tap-through UI.

---

## Finding slugs

**Show slugs** are the show's page path. Open the show on the site — the slug is the bit between
the slashes:

| Show | Slug |
|------|------|
| Brexiles | `brexiles` |
| Down Under Comedy | `downunder` |
| Pulp Non-Fiction | `pulpnonfiction` |
| Comedy Brew | `comedybrew` |
| Jackpot Comedy | `jackpotcomedy` |
| La Tarima | `latarima` |
| Jokes, Jokes, Jokes | `jokesjokesjokes` |
| Random Facts Exchange | `randomfactsexchange` |

**Comedian slugs** are the last path segment of a comedian's page (e.g.
`/comedians/woocash/` → `woocash`). They're also the `data-slug` attribute on each card in the
page source. Examples in the wild: `woocash`, `joana`, `nik`, `omar`, `harryf.cks`,
`martinadoescomedy`, `adonis`.

---

## The three modes

### 1. Lineup recap — `?lineup=` / `?host=&first=&second=`

No show chrome; the normal "Comedians" hero stays. The page narrows to just the named comedians,
in the order/sections you give. Good for "here's who was on tonight" without promoting a date.

```
/comedians/?host=harryf.cks&first=joana,nik&second=omar,zeina
```

### 2. Show promo — `?show=`

The top hero becomes the show's hero (identical to the show's own page): feature image behind a
dim scrim, a short `Wed · 17 Jun` date, the show title (split on `•` / ` - `), a one-line
subtitle, a big **Get Tickets** button (in the show's colour) and an **About this show** link.
Add lineup params to show the bill underneath, lead by a **"Who's on the show?"** heading.

```
/comedians/?show=brexiles&headliner=woocash&first=joana,nik&second=omar
```

> Tickets/date come from the show catalog and the cron-refreshed `next_event_date`. A past date
> is hidden automatically, so an old link never advertises a show that already happened.

### 3. After-show thank-you — `?show=…&thankyou`

For emailing attendees *after* the show. **The hero styling is unchanged** — same image, scrim,
date, title. Two things switch:

- **Lead-in copy** changes from "Who's on the show?" to **"Go give your favourites a follow"**.
- **The buttons** change:
  - Button 1 (`btn-ticket btn-ticket--xl`) becomes **"Follow us & drop a review"** and **scrolls
    the page down to the footer** (`#footer`), where the follow links and review info live —
    it does *not* leave the site.
  - Button 2 (`btn-ghost btn-ghost--on-dark`) becomes **"More Shows"** → the homepage (`/`).

```
/comedians/?show=brexiles&thankyou&headliner=woocash&first=joana,nik&second=omar
```

---

## Notes & gotchas

- **Email-safe:** these are ordinary query-string links (not `#` fragments), so they survive
  email link-rewriters and are visible to analytics.
- **Unknown show** → no hero change (and a console warning). **Unknown comedian** → that name is
  skipped (console warning).
- **`thankyou` needs a `show`** to do anything visible — the buttons live in the show hero.
- **Editing the copy:** the lead-in text and button labels are plain strings near the top of
  `assets/js/comedian-lineup.js` (search for `Go give your favourites a follow`,
  `Follow us & drop a review`, `More Shows`). Change them there and rebuild.
- **Where the data comes from:** the show catalog is generated in `pages/2_comedians.md` from
  every post with a `ticket_url`; the feature image is each post's `feature-img`.

---

## Lineup Maker 2000 - the organizer tool at `/lineup/`

The links above are produced for you by **Lineup Maker 2000**: `https://inyourfacecomedy.ch/lineup/`.
It's a phone-first power tool for whoever is building a show. No login, no saving — the **entire
lineup lives in the URL**, using the exact same params documented above (`show`, `headliner`,
`host` (one slug or a comma list for co-hosts), `first`, `second`, `lineup`) plus two helpers (`type=flat|split`, `stage`) and the set-times params below. Share the link
and you share the work.

> **Not crawled / not indexed.** `/lineup/` carries `<meta robots noindex,nofollow>`, is excluded
> from `sitemap.xml`, blocked in `robots.txt`, and hidden from the site nav. Share it directly with
> organizers; search engines won't surface it.

**The flow (each step reloads, rehydrating from the URL):**

1. **Pick the show.** Or deep-link straight in — `…/lineup/?show=brexiles` lands with the show
   already selected.
2. **Pick the shape** (five cards; the show's usual one first, tagged): open mic in two halves, two halves with equal spots, straight through, headliner show, double headliner. The card sets `type` and `shape`.
3. **Add the comedians**: type to search the roster by name, tap to add/remove. On a two-half show each chip has a button that cycles either, 1st half, 2nd half (`want1`, `want2`). Continue proposes the running order (see "Set times").
4. **Set the running order** — drag (on a laptop) or use the ↑/↓ buttons (rock-solid on a phone)
   to reorder. Tap **Host** to pull someone into the MC slot (tap it on a second act too for a
   co-hosted night: the link then carries `host=a,b`), **Headliner** to ⭐ the closer, and
   the **Interval** divider splits the bill into two halves. Hit **Update lineup** to bake the new
   order into the URL.

**Copy buttons at the bottom:**

| Button | Copies |
|--------|--------|
| 📋 Editing link | A `/lineup/?…` URL that re-opens the tool with every choice preserved — to keep tweaking or hand to a co-organizer. |
| 🎟️ Direct ticket link | `/go/?show=…&date=<next date>` straight to that night's Eventfrog page, the same link the Link Builder makes. |
| 📣 Promo link | The `/comedians/?show=…` show-promo link (features the headliner). |
| 🙏 Thank-you link | The same promo link + `&thankyou` for after the show. |

The three shareable links carry UTM tags: `utm_source=instagram`, `utm_medium=social`, `utm_campaign=<show>-<yyyymmdd>` (the next date; just `<show>` when none is ahead) and `utm_content=tickets`, `promo` or `thankyou`. Instagram is the source because that is where these links get posted most; `docs/campaign-links.md` has the vocabulary. The editing link carries no tags (it is a tool link, not a visit).
| 💬 Running order | Plain text: host or hosts first (`Hosts: A & B`), numbered acts, headliner ⭐, halves + interval, to paste straight into WhatsApp. |

### Set times

The order screen gives every act and every host spot its minutes, shows clock times and says in one line whether the show fits. The copied running order carries the minutes, and the editing link carries them too, so the Stage Timer tablet (`~/Code/personal/comedy_timer`) loads lineup, order and minutes from one pasted link.

**Params** (all optional; only editing links carry them, never promo, thank-you or ticket links):

| Param | Example | Meaning |
|---|---|---|
| `shape` | `shape=brew` | How the time is shared out: `brew`, `even`, `bill`, `double`. Absent: the show's `lineup_shape`, else `even`. |
| `start`, `end` | `start=1950&end=2200` | When the host walks on and when the show ends, HHMM. Defaults: the post's `lineup_start` (else the next date's Eventfrog start, which is often the doors) and the next date's Eventfrog end. |
| `brk`, `gap` | `brk=15&gap=1` | Break minutes; changeover minutes counted once after every act. |
| minutes on a name | `first=woocash:7,guest:Bob Smith:5` | In `first`, `second` and `lineup` each name may carry its minutes: the number after the last colon. Optional per name; the tool writes it for every act, so a reader needs no solver. A name is written once. Promo and ticket links never carry minutes. |
| `open` | `open=13,12` | Minutes of the spot that opens half 1 and half 2: the host, or on a double bill the other headliner. Either side may be blank (`open=,12`). |
| `pin` | `pin=@1,woocash` | Times set by hand. The solver never changes them. `@1` and `@2` name the two opening spots. |
| `want1`, `want2` | `want2=joana` | Acts who asked for the first or second half. |
| `times` | `times=0` | Set times hidden: no minutes on the names, no `open`, the old text. |

**Per show, on the post:** `lineup_shape: brew` (the usual shape, shown first on the shape step) and `lineup_start: "19:50"` (the real stage start). Both reach the tool through `_includes/iyf-catalogs.liquid` (`shape`, `stage`, plus `start` and `end` of the next calendar date).

**The solver** is four pure functions at the top of `assets/js/lineup-maker-2000.js`, tested in `assets/js/__tests__/lineup-maker-2000.times.unit.test.ts`:

- `fitTimes(plan)` gives the minutes. Each act has a ladder from the wished time down to the least the tool gives by itself (`setLadder`); each shape has a host range per half (`shapeDef`). Too long: the host goes to the least first, then acts step down, lowest rank first. Spare minutes go to the host up to the most. What still does not fit is reported as minutes over; nothing is squeezed past its ladder.
- `arrange(acts, shape, split, gap)` proposes the order for a fresh bill from each comedian's Grist priority (High, Medium, Low; guests count as Low) and the half they asked for.
- `placeAct(...)` slots a late addition in before the closer of a half; nobody else moves.
- `orderText(...)` writes the WhatsApp text.

| Shape | Acts | Host spot per half |
|---|---|---|
| `brew` | First half 5; its opener and closer 7 (5 when Low, squeezed to 5 first). Second half 10 (5 when Low; squeezed to 7, Medium before High, the closer last). Starred act 15. | 10 to 15 |
| `even` | Everyone the same: the largest of 15, 12, 10, 8, 7, 6, 5 that fits. Starred act 20. | 5 to 10 |
| `bill` | Headliner (starred, else the strongest act) 30, down to 20. Openers equal: 15 down to 5. | 5 to 10, then 3 to 5 |
| `double` | Two starred acts, 30 each (down to 20), one per half. The spot that opens a half is done by the other headliner. | 5 to 10 |

**Arranging, in words.** `brew`: Low acts and "1st half" acts go before the break; "2nd half" acts go after it unless they are Low; the strongest flexible acts fill the second half until the two halves are closest in length. Each half opens on its strongest act; the first half closes on its next strongest; the strongest of the night closes the show. Equal acts keep the order they were picked in. The show's regular host (`hosts:` on the post) takes the host slot when exactly one of them is on the bill.

**Editing rules.** A saved link that names a time for everything is shown exactly as saved. The first change to the lineup (a move, a removal, a new time, a new end) hands every unpinned time back to the solver. "Suggest order" runs `arrange` on the current bill; "Undo" restores the order before it.

**Implementation:** `assets/js/lineup-maker-2000.js` (the tool) and `pages/lineup.md` (the page + its two
build-time catalogs: shows and the full comedian roster). Copy/labels are plain strings near the
relevant `render*` functions. Comedians and shows resolve only against the embedded catalogs, so a
crafted Lab link can no more inject a fake performer than a promo link can.

## Week Story - the Sunday story at `/week/`

`https://inyourfacecomedy.ch/week/` draws the "shows this week" Instagram story (and a 4:5 post) from the calendar data: every event from the chosen start day through the following seven days, so a show this Sunday and one next Sunday are both on it. Unlisted like `/lineup/` (noindex, out of the sitemap, blocked in `robots.txt`, off the nav).

**State lives in the URL:** `from=YYYY-MM-DD` (default: today), `style=classic|ticket|swiss|type|lava|comic|flap|station|chalk|menu|halloween|xmas`, `format=story|post`, `v=N` (which words). Change anything on the page and the address bar follows, so a link re-opens the same image.

**On the page:**

1. **Week starting** date picker, plus the list of shows in the window as a sanity check.
2. **Style** (Polaroid, Ticket, Swiss, Bold Type, Lava, Comic, Departures, Station, Chalkboard, Menu, Halloween, Christmas) and **format** toggles, the preview, **Download PNG** (`week-<from>-<format>.png`). Styles with room for a selling line print the calendar's Info line for each show (the same line as on `/calendar/`, from `_data/calendar-copy.json`): Station, Menu, Chalkboard, Ticket, Bold Type, Lava and the Comic's splash panel; the caption carries it too.
3. **Other words**: a different headline for the same shows. Every fresh load of the page rolls a new one too (reload to try again); the URL then carries `v`, so a copied link re-opens the same words. The image carries no call to action and no faces: each row shows the show's own artwork (the post's `thumbnail`, else `image`), and the link sticker you add in Instagram is the call to action.
4. **Copy Insta handles**: the @handles of the regular hosts of every show in the window, then each venue once (the `instagram:` of that date's venue in `_data/venues.yml`, so a touring show tags the room it plays that night), then `@inyourfacecomedy` (other organisers use the tool too), one per line, for tagging in the story. The hint under the buttons tells people to check every pasted handle is underlined in Instagram and, if one is not, to put the cursor at the end of that line and type a space. **Copy calendar link**: `/calendar/` tagged `utm_source=instagram&utm_medium=social&utm_campaign=week`, for the link sticker. **Copy caption**: a plain-text list of the shows plus the link, for a post.

**Implementation:** the same `assets/js/lineup-maker-2000.js` (root `#iyf-week`), `pages/week.md` (page, events JSON from `_data/calendar.yml`) and `_includes/iyf-catalogs.liquid` (shows with `hosts` and `thumb`, comedians, backdrops; shared with `/lineup/`). Pure helpers (`weekWindow`, `weekEvents`, `weekCopy`, `weekHandles`, `weekCaption`) are unit-tested in `assets/js/__tests__/lineup-maker-2000.week.unit.test.ts`. Design notes: `flyer-design.md` section 6e.
