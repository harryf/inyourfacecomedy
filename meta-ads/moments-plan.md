# Moment ads: the plan (2026-10-04)

Harry's brief, 4 October: speak to the planners early in the week and to the spontaneous buyers
in the last 48 hours; a "tomorrow" message on the Wednesday and a "tonight" message on show day;
switch to weather lines when the forecast turns; make more of Thursdays before a Friday holiday;
weight the money towards Cold; and let a Saturday job set the boosts and switch the ads. Every ad
keeps a laughing audience photo.

Status, 4 October: BUILT. `script/meta-moments.ts` (reference: `docs/scripts.md`) runs from cron at
07:30 and 12:30 every day; the six moment ad sets and their 18 ads exist on Meta. Harry's answers:
the 70/30 and curve split are agreed ("let's try it"); this week's rain runs from cron, not by hand;
there is a Comedy Brew on 24 December, with no special creative for now. Harry's rule: the long
weekend "tomorrow" line (C23, W17) runs on the Wednesday only, which its ad set's window enforces.

## 1. What the numbers say

When Comedy Brew tickets are bought (Eventfrog export 2022 to May 2026, 4,034 tickets; the four
nights with a full curve in September agree):

| When | Share of tickets | Who | Moment |
|---|---|---|---|
| 8 or more days before | 14.8% | planners | planner |
| 4 to 7 days before | 12.9% | planners | planner |
| 2 to 3 days before (Mon, Tue) | 17.9% | mixed | evergreen |
| The day before (Wednesday) | 15.0% | spontaneous | tomorrow |
| Show day | 39.5% | spontaneous | tonight |

Show day sales run from 10:00 to the 19:00 hour (about 7 tickets in that last hour), then the door.
86% of buyers came once, and Cold costs CHF 0.18 a click against Warm's 0.24 (28 days to 4 Oct).
Both support Harry's call to weight the money to Cold: most tickets come from people we have not
reached before.

## 2. The windows

| Moment | Window (Zürich time) | Line |
|---|---|---|
| planner | Saturday (first run) to Monday 23:59 before the show | plan it, book for the group, friends visiting |
| (evergreen) | always, at a low base | the live laugh ads, C7, C13, W2, W9 |
| tomorrow | Wednesday 00:00 to 23:59, started by Meta | need a boost to make it to the weekend |
| tonight | Thursday 00:00 to 18:00, started by Meta | tonight, doors 19:30, tickets on the door too |

Each moment has a condition: `any`, `wet` (a wet or cold turn) or `long_weekend` (the Friday
after the show is a holiday in Zürich). Weather lines exist only for tomorrow and tonight, because a
forecast five days out is not worth a promise.

## 3. How it runs on Meta

The rule that shapes everything: an ad that says "tonight" must be impossible to show on Friday,
even if the Mac is asleep when a job should have switched it off. So the time limits live on Meta,
not in cron:

- **Two evergreen ad sets stay as they are**, Cold and Warm, with the laugh ads at a low base.
- **Two planner ad sets** (`cold-planner`, `warm-planner`, daily budget) live on. The run that
  opens the window writes its `end_time` and switches the ad set on, so Meta stops it on time by
  itself; a run that never happens leaves it off.
- **A fresh tomorrow and tonight pair per show** (`cold-tomorrow 2026-10-15`, `cold-tonight
  2026-10-15`, the same for Warm), made by the first run that sees the show within six days (the
  Friday before): lifetime budget for the window, `start_time` and `end_time` on Meta, ACTIVE
  from creation. Meta starts them at midnight and paces the whole budget into the window. Changed
  9 October 2026 after the first week: unpausing a daily-budget set by cron lost three hours to
  Meta's ramp and left half the budget unspent, Meta refuses to move a started set's `start_time`
  and refuses a daily-budget set under 24 hours, but takes a lifetime-budget set from 00:00 to
  18:00. Same targeting as the evergreen parent, optimised for landing page views like it.
- **Inside each moment ad set** sit its three ads (any, wet, long weekend). The job switches on the
  one the conditions pick and pauses the other two.
- **Tracking:** `utm_campaign` is the ad set name (`cold-tonight`), `utm_content` the ad name, so
  `/reports/` and the readout show clicks per moment and per ad.
- **Proven 7 and 8 October:** a daily-budget ad set whose window has ended takes a new
  `end_time` the next week. Moot since 9 October: the tomorrow and tonight sets are fresh per show.
- **To prove on the first lifetime week (15 October):** the paused lines in a scheduled set are
  reviewed before the window (the read-back shows each ad's effective status), and the lifetime
  budget is spent in full by the end.

## 4. The conditions

**Weather.** Source: MeteoSwiss open data, "Localised forecasting data, point data"
(`data.geo.admin.ch`, collection `ch.meteoschweiz.ogd-local-forecasting`): the forecast the
MeteoSwiss app shows, per postcode, eight days ahead, updated hourly, free to use. Postcode 8001.
Open-Meteo answers the same question in one call and served this week's check; its free tier is
for non-commercial use, so it is the fallback and the backtest source, not the daily one.
The rule as built (`moments.wet_rule` in config; the backtest may move it): show day is **wet**
when the day's rain at postcode 8001 is 3 mm or more, or the 3-hour rain chance between 17:00 and
21:00 reaches 60%, or the high at Zürich Fluntern is 5 °C or more below either of the two days
before. MeteoSwiss on 4 October for Thursday 8 October: 16.2 mm, evening chance up to 63%, high
14.1 °C after 20.8 °C. All three hold.

**Season lines** (2026-10-25, Halloween week; planner lines too since 2026-12-18, first use C42, C43, W36, W37 for the holiday nights). A planner, tomorrow or tonight line can carry
`when: season` and `season: { from, until }` (show dates, both ends included). It joins only the
sets of a show inside its season and, once there, runs in place of every other line, whatever the
weather or holiday. The scheduler adds ads only for `status: live` lines, so a new line waits on
bench until Harry's go. First use: C28, C29, W21, W22 for the 29 Oct Brew (Halloween as the mood,
never a Halloween show promised). On the 29 Oct Brew they cost CHF 0.15 to 0.17 per landing page
view against 0.20 to 0.42 for the usual lines on 22 Oct; retired 31 Oct and kept for next October.
Second use: C30, C31, W24, W25 "It's dark by five. Warm in here." for the Brews of 12 to 26 November
(the clocks went back on 25 October).

**Holidays.** Source: OpenHolidays API (`openholidaysapi.org`, CH, subdivision CH-ZH, public and
school holidays), with a computed fallback (the fixed dates plus the Easter dates) so a dead API
never blocks a run. **long_weekend** = the Friday after the show is a public holiday in Zürich.
Next ones: Christmas (Fri 25 Dec 2026, the 24 Dec Brew is on), New Year (Fri 1 Jan 2027, and
31 Dec already has a Brew; both nights carry season lines from `winter-plan.md`, and the boost is 1.0
until after 14 January 2027 on Harry's call to keep the holiday budget level), Good Friday (26 Mar 2027). Ascension (Thu 6 May 2027) is a holiday on
show day itself and gets its own look later. School holidays (Zürich autumn break 5 to 17 Oct)
are a note on the review, not a condition: they move the room's mix more than its mood.

**City events** (2026-11-19). The nights the city itself empties the room live in
`meta-ads/city-events.yml` (committed): a name, a budget `factor`, and a date `rule` (the nth
weekday of a month, counted from the front or the back) or explicit `dates`. When the next show
falls on one, the planner, tomorrow and tonight budgets are multiplied by the factor, the
evergreen sets stay, the floor still holds, and the run report names the event. The ad lines are
not touched: a dead night gets the usual copy at a quarter of the money. First entry: Lucy, the
Bahnhofstrasse Christmas lights switch-on at 18:00 on the second-to-last Thursday of November
(ewz's fixed rule), the same evening the Christmas markets open. On 19 Nov 2026 the Brew had 0
advance tickets all week and 1 by 17:00 on the day, against 13 to 41 by 14:00 for every other
show since September; ad links, the `/go/` redirect and the Eventfrog checkout were all checked
and fine, and about CHF 120 of moment ads went out as on any other week. Next: Thu 18 Nov 2027.

## 5. Money

Budget stays where it is until Harry says otherwise ("hold the budget for now"). When the job
takes over, it works from one weekly envelope (today about CHF 90 a show week across Cold and Warm,
the old carousel apart) and splits it:

- **Cold 70%, Warm 30%** (today about 60/40).
- **By moment, following the sales curve:** planner 20%, evergreen 20%, tomorrow 20%,
  tonight 40%. Tonight is a short window, so its daily rate is the highest of the week.
- **Boosts:** `wet` raises tomorrow and tonight by half; `long_weekend` raises all three moments by
  half. Never both stacked past 1.75 times. A city event then multiplies the three moments by its
  factor (`meta-ads/city-events.yml`, section 4), so a wet Lucy night runs at 1.5 times 0.25.
- **Guards:** the monthly cap in `config.yml` wins over every boost; the capacity guard in
  `eventfrog-sales.ts --guard` cancels boosts when the room is on track to sell out; the old
  carousel and its budget schedules are never touched.

## 6. The job

`bun script/meta-moments.ts`, with `--dry-run` printing the plan and writing nothing:

One cron line, `30 7,12 * * *`: every run does the same thing, reads the next Comedy Brew from
`_data/calendar.yml`, the holidays and a fresh forecast, then makes Meta match the moment. The
runs that matter are Saturday (planner opens, budgets set), Wednesday (tomorrow opens with the
weather pick) and Thursday (tonight opens, weather checked again on the morning of the show). Daily
rather than three named days, so a Mac asleep on Saturday is caught on Sunday, and the 12:30 run
catches a sleeping 07:30 and re-reads the forecast. A run with nothing to change changes nothing.
Each run appends to `script/meta-out/moments-<date>.md` and rebuilds the local board.
Healthchecks: `META_MOMENTS_HEALTHCHECKS_URL`. The sold-out check (built 31 December 2026): On the show day and the two days before it, every run asks Eventfrog for the seats and the live tickets of that night (read only, the `comedybrew.group_id` event on that date). Every seat sold: the show's tomorrow and tonight ad sets are paused. A seat freed by a cancellation: the next run switches them back on. A failed read changes no status. A dated entry with `sold_out: true` in `meta-ads/city-events.yml` is the switch by hand and wins over seats left. The evergreen sets and other weeks are never touched. A third cron run at 15:00 (added 31 December 2026) is there for this check: a night that sells out after 15:00 keeps its tonight ads until 18:00.

## 7. Knowing whether it works

- **Clicks per moment and ad:** `/go/` counts by `utm_campaign` and `utm_content`, in the readout.
- **Tickets:** every order has a timestamp, so each window's tickets can be counted against the
  same window on past shows, the curves method from the sales tracker.
- **Weather, before trusting the boost:** one backtest of every Comedy Brew night since 2022
  against Open-Meteo's archive (tickets on the night versus rain and the temperature turn). If wet
  nights do not sell more, the rain lines can stay but the money boost goes.

## 8. Order of work

1. Done 4 Oct: creatives C18 to C26, W12 to W20 (C24 carries Harry's "No idea what to do tonight?
   Do this."); `script/lib/moments-lib.ts` with tests; `script/meta-moments.ts`; the six ad sets and
   18 ads on Meta; the board labels each ad's ad set and reads its state from Meta.
2. Next: the readout (`meta-insights.ts`) gains the six moment ad sets and a per-moment table.
3. Weather backtest (read-only) before the wet boost is trusted.
4. Done 31 December 2026: the sold-out check (above), with a 15:00 run for nights that sell out after 12:30.
