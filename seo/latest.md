# Search Console loop: week of 2026-12-11

Snapshot window 2026-11-11 to 2026-12-08 (28 days of final data, 230 query and page pairs with 3 or more impressions over 81 pages) drives the trend, the movers and the experiment verdicts. Discovery window 2026-09-10 to 2026-12-08 (90 days, 464 pairs) drives the opportunities and page briefs, because small queries only show over a longer run. Generated 2026-12-11T10:27:17.261Z. How to read this and how to log a change: `seo/README.md`.

## Trend

| Window ends | Clicks | Impressions | CTR | Avg position | Pages seen |
|---|---|---|---|---|---|
| 2026-11-04 | 587 | 12969 | 4.5% | 6.8 | 73 |
| 2026-11-06 | 585 | 12933 | 4.5% | 6.9 | 73 |
| 2026-11-10 | 562 | 12720 | 4.4% | 6.9 | 75 |
| 2026-11-12 | 566 | 12809 | 4.4% | 7.0 | 74 |
| 2026-11-13 | 567 | 12784 | 4.4% | 6.9 | 74 |
| 2026-11-20 | 570 | 12276 | 4.6% | 6.8 | 73 |
| 2026-11-26 | 540 | 11981 | 4.5% | 7.0 | 76 |
| 2026-11-27 | 534 | 11897 | 4.5% | 7.0 | 76 |
| 2026-12-04 | 509 | 11636 | 4.4% | 7.9 | 79 |
| 2026-12-08 | 495 | 11552 | 4.3% | 8.4 | 81 |

Devices this window: mobile 7301 impressions at position 8.1; desktop 2877 impressions at position 9.0; tablet 59 impressions at position 6.5.

## Experiments

| Id | Page | Changed | Days | Verdict | Reading |
|---|---|---|---|---|---|
| exp-2026-09-18-1 | / | 2026-09-18 | 81 | improved | position -0.4, clicks 25 to 42 on 8 judged queries |
| exp-2026-09-18-2 | /comedybrew/ | 2026-09-18 | 81 | flat | position -0.1, clicks 1 to 0 on 1 judged query |
| exp-2026-09-18-3 | /switzerland/ | 2026-09-18 | 81 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-4 | /comedians/teddy-hall/ | 2026-09-18 | 81 | improved | position -1.3, clicks 6 to 6 on 2 judged queries |
| exp-2026-09-18-5 | /comedians/martinadoescomedy/ | 2026-09-18 | 81 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-6 | /calendar/ | 2026-09-18 | 81 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-11-14-1 | /comedybrew/ | 2026-11-14 | 24 | too early | 24 of 28 days of final data since the change |
| exp-2026-11-14-2 | /comedybrew/ | 2026-11-14 | 24 | too early | 24 of 28 days of final data since the change |
| exp-2026-11-14-3 | /calendar/ | 2026-11-14 | 24 | too early | 24 of 28 days of final data since the change |

### exp-2026-09-18-1: Home title now 'Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic', description names the club, Switzerland, the Thursday open mic; an intro paragraph under the hero heading links 'Thursday open mic' to /comedybrew/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| stand up comedy zürich | 233 | 7 | 3.9 | 238 | 7 | 6.2 |
| stand up comedy zurich | 178 | 15 | 6.1 | 187 | 14 | 5.5 |
| comedy zurich | 110 | 1 | 7.1 | 70 | 5 | 7.1 |
| comedy zürich | 120 | 1 | 14.0 | 76 | 4 | 9.3 |
| comedy club zurich | 39 | 0 | 7.9 | 61 | 7 | 5.4 |
| comedy club zürich | 18 | 1 | 7.5 | 78 | 4 | 8.7 |
| stand up comedy schweiz | 47 | 0 | 8.8 | 32 | 0 | 8.3 |
| stand up comedy | 108 | 0 | 6.3 | 115 | 1 | 5.2 |

### exp-2026-09-18-2: Title now 'Comedy Brew • English Stand-Up Open Mic in Zürich • Every Thursday'; description states Thursday and doors 19:30; 'The essentials' facts list and 'What's a comedy open mic?' moved to the top of the body; later the same day: hook paragraph first, then the flyer, then the essentials with the ticket line pointing at the Get Tickets button above (Harry)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 63 | 1 | 13.6 | 38 | 0 | 13.5 |
| open mic zurich | 11 | 1 | 9.8 | 0 | 0 | n/a |
| open mic comedy zürich | 13 | 1 | 9.1 | 8 | 0 | 11.8 |
| open mic comedy | 7 | 0 | 4.1 | 0 | 0 | n/a |
| comedy open mic zurich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-3: New section 'Swiss comedians on our stages' listing the comedians from Switzerland with a profile (front matter swiss_comedians), linking to their pages and to /comedians/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| swiss comedians | 7 | 0 | 8.6 | 22 | 0 | 6.3 |
| swiss stand up comedians | 0 | 0 | n/a | 15 | 0 | 7.3 |
| swiss comedian | 0 | 0 | n/a | 5 | 0 | 10.0 |

### exp-2026-09-18-4: Comedian title pattern '<Name>, Stand-up Comedian \| IN YOUR FACE Comedy Zürich' (head.liquid) and meta description prefix 'Comedian on IN YOUR FACE Comedy stages in Zürich.' (sync-comedians.rb); applies to all 64 profiles, bios untouched

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| teddy hall comedy | 29 | 2 | 5.8 | 43 | 1 | 6.8 |
| teddy hall | 133 | 4 | 8.6 | 97 | 5 | 6.9 |
| teddy hall comedian | 0 | 0 | n/a | 21 | 0 | 5.9 |

### exp-2026-09-18-5: Same comedian title pattern and description prefix as exp-2026-09-18-4 (second representative page)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| martina comedian | 2 | 0 | 7.5 | 7 | 0 | 33.4 |
| martina in switzerland | 0 | 0 | n/a | 0 | 0 | n/a |
| martina komikerin | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-6: Calendar title now 'Comedy Zürich 2026: Calendar of English Stand-up Shows' (was 'Comedy in Zürich Tonight & This Week', a niche the home page already wins), description rewritten for dated searches with a German phrase, one German intro line added; month headings unchanged

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | 3 | 0 | 9.0 | 21 | 0 | 8.2 |
| comedy shows 2026 | 4 | 0 | 6.5 | 0 | 0 | n/a |
| comedy 2026 | 3 | 0 | 12.7 | 0 | 0 | n/a |
| comedy september 2026 | 2 | 0 | 8.5 | 0 | 0 | n/a |
| comedy schweiz 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy veranstaltungen 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy auftritte 2026 | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-1: Title now 'Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday' (Open Mic Zürich in the first 30 characters; Comedy Brew stays first because the show name is the text before the first separator; on 15 November the colon joined that rule everywhere, flyers, h1, /go/ and the Google post included, see _includes/title-parts.liquid)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 56 | 0 | 14.5 | 38 | 0 | 13.5 |
| open mic zurich | 3 | 1 | 4.3 | 0 | 0 | n/a |
| open mic comedy zürich | 10 | 0 | 11.7 | 8 | 0 | 11.8 |
| open mic comedy zurich | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy open mic zürich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-2: The page names the venue in full: 'ROBIN's Bar & Coffee' in the meta description, the essentials line and the 'What about' heading (was ROBIN's)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| robins bar | 32 | 1 | 8.7 | 75 | 1 | 8.1 |
| robin's bar & coffee | 10 | 0 | 7.6 | 18 | 0 | 9.0 |
| robins bar and coffee | 9 | 0 | 7.8 | 0 | 0 | n/a |
| robins | 0 | 0 | n/a | 0 | 0 | n/a |
| robins zurich | 17 | 0 | 7.8 | 13 | 0 | 13.2 |
| robins zürich | 26 | 1 | 8.1 | 20 | 0 | 6.8 |
| robins coffee | 8 | 0 | 11.0 | 12 | 0 | 7.3 |
| robins coffee zurich | 2 | 0 | 9.5 | 10 | 1 | 5.9 |
| robins bar zurich | 11 | 0 | 9.5 | 10 | 0 | 5.9 |

### exp-2026-11-14-3: Calendar title now 'Comedy Shows Zürich 2026: English Comedy Nights and Tickets' and the description leads with 'Every comedy show in Zürich', naming comedy nights, open mics and one-off shows; the home page keeps 'stand-up comedy Zürich' and 'comedy club' so the two pages stop sharing the shows and nights queries

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy shows zürich | 38 | 1 | 10.2 | 12 | 0 | 13.9 |
| comedy shows zurich | 37 | 2 | 6.5 | 3 | 0 | 20.7 |
| comedy show zürich | 124 | 0 | 10.3 | 25 | 0 | 12.2 |
| comedy show zurich | 47 | 2 | 6.5 | 7 | 0 | 13.1 |
| comedy night zürich | 62 | 0 | 10.0 | 10 | 0 | 16.4 |
| comedy night zurich | 7 | 0 | 7.4 | 0 | 0 | n/a |
| comedy zürich 2026 | 43 | 0 | 6.8 | 21 | 0 | 8.2 |
| comedy shows | 24 | 0 | 10.9 | 11 | 0 | 13.2 |

## Your click curve

Share of impressions that become clicks at each position, from this window's non-brand queries where the site has enough data (marked site), else a conservative default. The gains below are priced against it.

| Position | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CTR | 28.0%* | 14.5% | 11.9% | 5.8% | 5.6% | 2.4% | 2.7% | 2.1% | 1.8% | 0.8% | 0.7% | 1.6% | 1.9% | 1.1%* | 1.0%* | 0.9%* | 0.8%* | 0.7%* | 0.6%* | 0.3% |

\* default, fewer than 150 impressions at that position.

## Opportunities, priced in extra clicks per 90 days

Every non-brand query with 10 or more impressions, scored: page-two queries priced at reaching position 8, bottom-of-page-one queries at climbing three places, well-ranked queries with under half the typical CTR at reaching that CTR. "Missing" lists the query's words absent from the page's title, description and body (comedian pages: title and description only). "Name" marks queries that are mostly a comedian's or show's name; those compete with the person's own profiles.

| Gain | Kind | Query | Page | Imp | Clicks | Pos | Missing | Name |
|---|---|---|---|---|---|---|---|---|
| 47.5 | bottom of page one, aim higher | stand up comedy | / | 442 | 5 | 5.6 |  |  |
| 38.5 | bottom of page one, aim higher | andrea ramirez | /comedians/andrea-ramirez/ | 1713 | 7 | 10.3 |  | yes |
| 19.1 | bottom of page one, aim higher | comedy show zürich | / | 186 | 3 | 5.8 |  |  |
| 16.4 | bottom of page one, aim higher | stand up comedy schweiz | / | 138 | 0 | 6.4 | schweiz |  |
| 10.9 | bottom of page one, aim higher | comedy shows zurich | / | 255 | 4 | 6.6 |  |  |
| 9.6 | bottom of page one, aim higher | mike casa | /mike-casa/ | 172 | 0 | 7.9 | mike, casa | yes |
| 8.7 | bottom of page one, aim higher | woocash | /comedians/woocash/ | 174 | 1 | 7.7 |  | yes |
| 7.4 | bottom of page one, aim higher | teddy hall comedy | /comedians/teddy-hall/ | 113 | 6 | 6.0 |  | yes |
| 7.3 | bottom of page one, aim higher | teddy hall | /comedians/teddy-hall/ | 292 | 9 | 7.6 |  | yes |
| 7.0 | bottom of page one, aim higher | comedy club zurich | / | 202 | 17 | 6.4 |  |  |
| 6.3 | bottom of page one, aim higher | stand up | / | 53 | 0 | 5.5 |  |  |
| 6.2 | bottom of page one, aim higher | comedy zürich | / | 290 | 10 | 8.0 |  |  |
| 6.2 | bottom of page one, aim higher | comedy show zurich | / | 164 | 3 | 7.8 |  |  |
| 6.0 | ranks well, few clicks: the listing text | richard cunha | /comedians/richard-cunha/ | 107 | 0 | 4.5 |  | yes |
| 5.7 | bottom of page one, aim higher | robins bar | /comedybrew/ | 156 | 3 | 8.1 |  |  |
| 5.7 | bottom of page one, aim higher | ruben garcia | /comedians/ruben-garcia/ | 48 | 0 | 6.4 |  | yes |
| 5.5 | bottom of page one, aim higher | comedy zürich 2026 | /calendar/ | 112 | 1 | 6.8 |  |  |
| 5.2 | bottom of page one, aim higher | teddy hall comedian | /comedians/teddy-hall/ | 52 | 1 | 5.9 | comedian | yes |
| 4.8 | bottom of page one, aim higher | comedy show | / | 83 | 0 | 6.5 |  |  |
| 4.2 | bottom of page one, aim higher | comedy | / | 215 | 1 | 9.4 |  |  |
| 3.8 | ranks well, few clicks: the listing text | standup comedy | / | 85 | 1 | 5.4 | standup |  |
| 3.6 | bottom of page one, aim higher | stand up zürich | / | 47 | 2 | 5.7 |  |  |
| 3.6 | bottom of page one, aim higher | comedy show zürich | /calendar/ | 170 | 0 | 10.6 |  |  |
| 3.3 | ranks well, few clicks: the listing text | albert louw | /comedians/albert-louw/ | 91 | 2 | 4.1 |  | yes |
| 3.1 | bottom of page one, aim higher | miguel comedian | /comedians/miguel/ | 26 | 0 | 5.8 |  | yes |

### Two pages share one query

- stand up comedy zürich: 2 pages share this query: / (741 @ 4.5), /calendar/ (203 @ 8.7)
- comedy zürich: 2 pages share this query: / (290 @ 8.0), /calendar/ (179 @ 11.6)
- comedy zurich: 2 pages share this query: / (255 @ 7.1), /calendar/ (58 @ 8.9)
- comedy shows zurich: 2 pages share this query: / (255 @ 6.6), /calendar/ (57 @ 7.9)
- comedy: 2 pages share this query: / (215 @ 9.4), /calendar/ (51 @ 10.2)
- standup comedy zürich: 2 pages share this query: / (195 @ 4.5), /calendar/ (52 @ 9.5)
- comedy show zürich: 2 pages share this query: / (186 @ 5.8), /calendar/ (170 @ 10.6)
- mike casa: 2 pages share this query: /mike-casa/ (172 @ 7.9), /comedians/mike-casa/ (46 @ 9.9)
- comedy show zurich: 2 pages share this query: / (164 @ 7.8), /calendar/ (68 @ 7.4)
- open mic zürich: 2 pages share this query: /comedybrew/ (156 @ 12.9), / (77 @ 9.0)
- english comedy zurich: 2 pages share this query: / (135 @ 2.8), /calendar/ (59 @ 8.5)
- comedy show: 2 pages share this query: /calendar/ (107 @ 10.1), / (83 @ 6.5)
- mike casa comedy: 2 pages share this query: /mike-casa/ (95 @ 8.8), /comedians/mike-casa/ (26 @ 10.4)
- stand-up comedy zürich: 2 pages share this query: / (87 @ 3.8), /calendar/ (26 @ 8.2)
- comedy night zürich: 2 pages share this query: /calendar/ (82 @ 10.8), / (63 @ 5.4)
- open mic comedy zürich: 2 pages share this query: / (70 @ 6.9), /comedybrew/ (28 @ 10.9)
- stand-up comedy zürich english: 2 pages share this query: / (65 @ 2.4), /calendar/ (23 @ 10.3)
- comedy shows zürich: 2 pages share this query: /calendar/ (64 @ 10.9), / (58 @ 10.3)
- stand up comedian: 2 pages share this query: / (51 @ 11.0), /comedians/ (15 @ 5.4)
- stand up zürich: 2 pages share this query: / (47 @ 5.7), /calendar/ (25 @ 9.0)
- english comedy: 2 pages share this query: / (47 @ 14.4), /calendar/ (16 @ 12.4)
- comedians: 2 pages share this query: /comedians/ (46 @ 5.4), / (31 @ 8.4)
- comedy shows: 2 pages share this query: /calendar/ (45 @ 10.5), / (44 @ 14.7)
- comedy night zurich: 2 pages share this query: / (40 @ 7.4), /calendar/ (9 @ 7.7)
- comedy brew: 2 pages share this query: /comedybrew/ (37 @ 1.4), / (34 @ 4.5)
- comedy night: 2 pages share this query: / (34 @ 6.9), /calendar/ (32 @ 8.3)
- english stand up comedy: 2 pages share this query: / (33 @ 4.8), /calendar/ (16 @ 9.4)
- comedian zurich: 2 pages share this query: / (29 @ 8.7), /comedians/ (12 @ 7.6)
- english comedy night: 2 pages share this query: / (28 @ 5.5), /calendar/ (11 @ 9.7)
- swiss stand up comedians: 2 pages share this query: /switzerland/ (27 @ 6.6), / (8 @ 25.3)
- stand up comedy zurich english: 2 pages share this query: / (25 @ 2.4), /calendar/ (7 @ 9.6)
- open mic: 2 pages share this query: /comedybrew/ (24 @ 25.3), / (19 @ 17.6)
- zürich comedy: 2 pages share this query: / (20 @ 3.4), /calendar/ (20 @ 11.1)
- comedy in zürich: 2 pages share this query: / (19 @ 5.7), /calendar/ (7 @ 10.3)
- comedian zürich: 2 pages share this query: / (19 @ 12.2), /calendar/ (14 @ 11.1)
- zürich comedy show: 2 pages share this query: / (19 @ 6.2), /calendar/ (14 @ 9.9)
- comedy brew zurich: 2 pages share this query: /comedybrew/ (15 @ 14.5), / (14 @ 14.9)
- stand up comedians: 2 pages share this query: / (13 @ 4.2), /comedians/ (10 @ 7.1)
- comedy switzerland: 3 pages share this query: / (11 @ 37.5), /calendar/ (10 @ 39.8), /switzerland/ (10 @ 11.6)
- english comedy geneva: 2 pages share this query: / (11 @ 46.6), /calendar/ (9 @ 31.6)

## Page briefs

Pages ordered by total gain. Each brief shows what the page says now and which words its queries use that the page does not. For pages marked meta-only the body is off limits; see the comedian section.

### / (gain 184.4)

Source `index.html`

- Title: Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic
- Description: IN YOUR FACE Comedy: the English comedy club in Zürich, Switzerland. Weekly stand-up shows and a Thursday open mic at ROBIN's near Central. No Swiss German needed.
- Overall: 2 impressions, 0 clicks, position 9.0
- Words the queries use that the page does not: schweiz (370), comedian (174), night (137), standup (118), jimmy (31), carr (31), victor (25), patrascan (25)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy | bottom of page one, aim higher | 442 | 5 | 5.6 | 47.5 |  |
| comedy show zürich | bottom of page one, aim higher | 186 | 3 | 5.8 | 19.1 |  |
| stand up comedy schweiz | bottom of page one, aim higher | 138 | 0 | 6.4 | 16.4 | schweiz |
| comedy shows zurich | bottom of page one, aim higher | 255 | 4 | 6.6 | 10.9 |  |
| comedy club zurich | bottom of page one, aim higher | 202 | 17 | 6.4 | 7.0 |  |
| stand up | bottom of page one, aim higher | 53 | 0 | 5.5 | 6.3 |  |
| comedy zürich | bottom of page one, aim higher | 290 | 10 | 8.0 | 6.2 |  |
| comedy show zurich | bottom of page one, aim higher | 164 | 3 | 7.8 | 6.2 |  |
| comedy show | bottom of page one, aim higher | 83 | 0 | 6.5 | 4.8 |  |
| comedy | bottom of page one, aim higher | 215 | 1 | 9.4 | 4.2 |  |
| standup comedy | ranks well, few clicks: the listing text | 85 | 1 | 5.4 | 3.8 | standup |
| stand up zürich | bottom of page one, aim higher | 47 | 2 | 5.7 | 3.6 |  |

### /calendar/ (gain 28.5)

Source `pages/1_calendar.md`

- Title: Comedy Shows Zürich 2026: English Comedy Nights and Tickets
- Description: Every comedy show in Zürich from IN YOUR FACE, month by month through 2026: English comedy nights, open mics and one-off shows with dates, venues and ticket links. Comedy Veranstaltungen in Zürich auf Englisch. Updated weekly.
- Overall: 6091 impressions, 123 clicks, position 8.3
- Words the queries use that the page does not: standup (52), schweiz (14), comedyshow (11)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | bottom of page one, aim higher | 112 | 1 | 6.8 | 5.5 |  |
| comedy show zürich | bottom of page one, aim higher | 170 | 0 | 10.6 | 3.6 |  |
| comedy 2026 | bottom of page one, aim higher | 24 | 0 | 6.3 | 2.9 |  |
| comedy show | bottom of page one, aim higher | 107 | 0 | 10.1 | 2.8 |  |
| stand up comedy zürich | bottom of page one, aim higher | 203 | 3 | 8.7 | 1.9 |  |
| comedy night zürich | bottom of page one, aim higher | 82 | 0 | 10.8 | 1.7 |  |
| stand-up comedy zürich | bottom of page one, aim higher | 26 | 0 | 8.2 | 1.5 |  |
| comedy | bottom of page one, aim higher | 51 | 0 | 10.2 | 1.4 |  |
| comedy show zurich | bottom of page one, aim higher | 68 | 3 | 7.4 | 1.0 |  |
| comedy shows | bottom of page one, aim higher | 45 | 0 | 10.5 | 0.9 |  |
| comedy night | bottom of page one, aim higher | 32 | 1 | 8.3 | 0.8 |  |
| stand up comedy zurich | bottom of page one, aim higher | 29 | 0 | 10.5 | 0.6 |  |

### /comedybrew/ (gain 18.1)

Source `_posts/2024-01-18-comedybrew.md`

- Title: Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday
- Description: Zürich's weekly English comedy open mic at ROBIN's Bar & Coffee near Central. Every Thursday, doors 19:30. Ten comedians, new jokes, first-timers, in English.
- Overall: 2587 impressions, 212 clicks, position 9.0

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| robins bar | bottom of page one, aim higher | 156 | 3 | 8.1 | 5.7 |  |
| robin's bar & coffee | bottom of page one, aim higher | 57 | 1 | 8.4 | 2.2 |  |
| robins coffee | bottom of page one, aim higher | 34 | 0 | 8.4 | 1.9 |  |
| robins bar zurich | bottom of page one, aim higher | 32 | 0 | 8.4 | 1.8 |  |
| robins bar and coffee | bottom of page one, aim higher | 30 | 0 | 7.0 | 1.8 |  |
| robins | bottom of page one, aim higher | 11 | 0 | 5.8 | 1.3 |  |
| robins zürich | bottom of page one, aim higher | 54 | 2 | 7.3 | 1.1 |  |
| robins zurich | bottom of page one, aim higher | 39 | 0 | 9.6 | 1.0 |  |
| stand up comedy | page two, aim for page one | 29 | 0 | 12.1 | 0.6 |  |
| robins coffee zurich | bottom of page one, aim higher | 26 | 1 | 8.0 | 0.5 |  |
| robins cafe | bottom of page one, aim higher | 10 | 1 | 6.2 | 0.2 |  |
| open mic zürich | page two, aim for page one | 156 | 4 | 12.9 | 0.0 |  |

### /mike-casa/ (gain 13.5)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 1007 impressions, 24 clicks, position 7.2
- Words the queries use that the page does not: mikecasa (14)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 172 | 0 | 7.9 | 9.6 | mike, casa (name) |
| mike casa comedy zurich | bottom of page one, aim higher | 11 | 0 | 5.6 | 1.3 | mike, casa, comedy, zurich (name) |
| mike casa comedy | bottom of page one, aim higher | 95 | 1 | 8.8 | 1.3 | mike, casa, comedy (name) |
| mikecasa | bottom of page one, aim higher | 14 | 0 | 7.9 | 0.8 | mikecasa |
| mike casa show | bottom of page one, aim higher | 20 | 0 | 9.1 | 0.5 | mike, casa, show (name) |

### /comedians/ (gain 4.1)

Source `pages/2_comedians.md`

- Title: IN YOUR FACE Comedians - Stand-Up Performers in Zürich
- Description: Meet the stand-up comedians who perform at IN YOUR FACE Comedy in Zürich. Bios, photos, and links to their socials.
- Overall: 928 impressions, 11 clicks, position 6.5

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedians | ranks well, few clicks: the listing text | 46 | 0 | 5.4 | 2.6 |  (name) |
| comedian zurich | bottom of page one, aim higher | 12 | 0 | 7.6 | 0.7 |  |
| stand up comedians | bottom of page one, aim higher | 10 | 0 | 7.1 | 0.6 |  |
| fabian volkart | bottom of page one, aim higher | 13 | 0 | 9.2 | 0.3 | fabian, volkart (name) |

### /switzerland/ (gain 4.0)

Source `pages/6_switzerland.md`

- Title: Stand-up Comedy in Switzerland: A Guide
- Description: A practical guide for English comedians performing in Switzerland: audiences, promoters, and cultural tips from the IN YOUR FACE Comedy team in Zürich.
- Overall: 633 impressions, 6 clicks, position 6.0

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| swiss comedians | bottom of page one, aim higher | 45 | 1 | 6.9 | 1.6 |  |
| swiss stand up comedians | bottom of page one, aim higher | 27 | 0 | 6.6 | 1.6 |  |
| swiss comedian | bottom of page one, aim higher | 10 | 0 | 8.1 | 0.6 |  |
| comedy switzerland | page two, aim for page one | 10 | 0 | 11.6 | 0.2 |  |

### /gratis-zum-mitnehmen/ (gain 2.2)

Source `_posts/2026-09-27-gratis-zum-mitnehmen.md`

- Title: Gratis Comedy Zum Mitnehmen - Free Entry Stand Up Comedy
- Description: It costs money to breathe in Zürich, but it shouldn't cost any to laugh. A free new material night at ROBIN's where Teddy Hall and his funniest friends try out their newest jokes.
- Overall: 228 impressions, 9 clicks, position 6.3
- Words the queries use that the page does not: bring (39), funny (39)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| bring the funny free | bottom of page one, aim higher | 39 | 0 | 7.7 | 2.2 | bring, funny |

### /pulpnonfiction/ (gain 1.0)

Source `_posts/2026-04-11-pulp_non-fiction_storytelling_open_mic_zurich.md`

- Title: Pulp Non-Fiction - Storytelling Open Mic Zürich
- Description: Got a story to tell? Pulp Non-Fiction is a story telling and comedy
- Overall: 122 impressions, 13 clicks, position 7.9

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| pulp non fiction | bottom of page one, aim higher | 17 | 1 | 5.8 | 1.0 |  (name) |

### /digital-daddy-auf-deutsch/ (gain 0.9)

Source `_posts/2027-04-03-digital-daddy-auf-deutsch.md`

- Title: Digital Daddy (auf Deutsch)
- Description: Digital Daddy: das Stand-up-Soloprogramm von Benjamin Delahaye über unsere digitale Abhängigkeit, auf Deutsch. Samstag, 3. April 2027, im ROBIN's Zürich.
- Overall: 109 impressions, 3 clicks, position 8.4

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedian digital | page two, aim for page one | 41 | 0 | 12.9 | 0.9 |  |

### /nerdycomedyshow/ (gain 0.7)

Source `_posts/2026-09-26-the_nerdy_comedy_show_-_english_standup_comedy_in_zurich.md`

- Title: The NERDY COMEDY Show - English Standup Comedy in ZURICH
- Description: The NERDY COMEDY Show is an English standup comedy show about video
- Overall: 361 impressions, 30 clicks, position 8.4

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| nerdy comedy show the | bottom of page one, aim higher | 29 | 0 | 9.4 | 0.7 |  (name) |
| nerdy comedy show | bottom of page one, aim higher | 14 | 1 | 8.5 | 0.0 |  (name) |
| nerdy comedy shows | bottom of page one, aim higher | 10 | 1 | 8.8 | 0.0 |  (name) |

### /mike-casa-schwiizerduetsch/ (gain 0.7)

Source `_posts/2027-01-30-mike-casa-schwiizerduetsch.md`

- Title: Mike Casa uf Schwiizerdütsch
- Description: Mike Casa live im ROBIN's Zürich, diesmal komplett auf Schweizerdeutsch: brandneues Material, Publikumslieblinge und ein Opening Act. Samstag, 30. Januar 2027, Türöffnung 19:00.
- Overall: 80 impressions, 7 clicks, position 9.2

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 12 | 0 | 7.6 | 0.7 |  (name) |

### /filippo-spreafico/ (gain 0.0)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 223 impressions, 22 clicks, position 6.7

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| filippo spreafico | page two, aim for page one | 35 | 1 | 12.8 | 0.0 | filippo, spreafico (name) |

## Comedian pages (meta-only)

14 comedian pages carry opportunities worth 96.5 extra clicks a quarter over 2928 impressions. Their bios are the comedians' own words and are never edited. The one lever is the shared pattern for the title and the meta description (sync-comedians.rb builds the description; the layout and jekyll-seo-tag build the title), so the words below are what a pattern change could add to all of them at once.

- Words the queries use that the pages do not: comedian (52), andrearamirez (16), stand (13), up (13), comedy (13), zurich (13)

| Page | Gain | Top query | Imp | Pos | Name |
|---|---|---|---|---|---|
| /comedians/andrea-ramirez/ | 40.0 | andrea ramirez | 1713 | 10.3 | yes |
| /comedians/teddy-hall/ | 20.0 | teddy hall comedy | 113 | 6.0 | yes |
| /comedians/woocash/ | 8.7 | woocash | 174 | 7.7 | yes |
| /comedians/richard-cunha/ | 6.0 | richard cunha | 107 | 4.5 | yes |
| /comedians/ruben-garcia/ | 5.7 | ruben garcia | 48 | 6.4 | yes |
| /comedians/miguel/ | 4.8 | miguel comedian | 26 | 5.8 | yes |
| /comedians/emir-tonbul/ | 4.5 | tonbul | 26 | 6.0 | yes |
| /comedians/albert-louw/ | 3.3 | albert louw | 91 | 4.1 | yes |
| /comedians/mike-casa/ | 0.9 | mike casa comedy | 26 | 10.4 | yes |
| /comedians/laugh-at-domenico/ | 0.7 | stand up comedy zürich | 13 | 7.8 |  |
| /comedians/vasilis-theof/ | 0.7 | theof | 12 | 7.7 | yes |
| /comedians/chris-zsold/ | 0.6 | zsold | 11 | 7.0 | yes |
| /comedians/martinadoescomedy/ | 0.5 | martina comedian | 26 | 14.8 | yes |
| /comedians/sussmancomedy/ | 0.0 | joshua sussman | 13 | 7.1 | yes |

## Movers since last week

| Query | Page | Imp | Was | Now |
|---|---|---|---|---|
| comedy zürich | /calendar/ | 23 | 11.3 | 17.4 |
| comedy show schweiz | / | 22 | 18.3 | 21.7 |
| comedy zürich | / | 76 | 7.0 | 9.3 |

