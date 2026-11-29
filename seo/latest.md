# Search Console loop: week of 2026-11-29

Snapshot window 2026-10-30 to 2026-11-26 (28 days of final data, 248 query and page pairs with 3 or more impressions over 76 pages) drives the trend, the movers and the experiment verdicts. Discovery window 2026-08-29 to 2026-11-26 (90 days, 449 pairs) drives the opportunities and page briefs, because small queries only show over a longer run. Generated 2026-11-29T10:55:38.515Z. How to read this and how to log a change: `seo/README.md`.

## Trend

| Window ends | Clicks | Impressions | CTR | Avg position | Pages seen |
|---|---|---|---|---|---|
| 2026-10-23 | 534 | 12763 | 4.2% | 6.8 | 71 |
| 2026-10-30 | 580 | 12942 | 4.5% | 6.9 | 73 |
| 2026-11-01 | 588 | 13002 | 4.5% | 6.9 | 72 |
| 2026-11-04 | 587 | 12969 | 4.5% | 6.8 | 73 |
| 2026-11-06 | 585 | 12933 | 4.5% | 6.9 | 73 |
| 2026-11-10 | 562 | 12720 | 4.4% | 6.9 | 75 |
| 2026-11-12 | 566 | 12809 | 4.4% | 7.0 | 74 |
| 2026-11-13 | 567 | 12784 | 4.4% | 6.9 | 74 |
| 2026-11-20 | 570 | 12276 | 4.6% | 6.8 | 73 |
| 2026-11-26 | 540 | 11981 | 4.5% | 7.0 | 76 |

Devices this window: mobile 7453 impressions at position 6.2; desktop 2984 impressions at position 9.0; tablet 69 impressions at position 7.0.

## Experiments

| Id | Page | Changed | Days | Verdict | Reading |
|---|---|---|---|---|---|
| exp-2026-09-18-1 | / | 2026-09-18 | 69 | improved | position -1.1, clicks 25 to 52 on 8 judged queries |
| exp-2026-09-18-2 | /comedybrew/ | 2026-09-18 | 69 | worse | position +1.7, clicks 2 to 0 on 2 judged queries |
| exp-2026-09-18-3 | /switzerland/ | 2026-09-18 | 69 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-4 | /comedians/teddy-hall/ | 2026-09-18 | 69 | improved | position -0.9, clicks 6 to 9 on 2 judged queries |
| exp-2026-09-18-5 | /comedians/martinadoescomedy/ | 2026-09-18 | 69 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-6 | /calendar/ | 2026-09-18 | 69 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-11-14-1 | /comedybrew/ | 2026-11-14 | 12 | too early | 12 of 28 days of final data since the change |
| exp-2026-11-14-2 | /comedybrew/ | 2026-11-14 | 12 | too early | 12 of 28 days of final data since the change |
| exp-2026-11-14-3 | /calendar/ | 2026-11-14 | 12 | too early | 12 of 28 days of final data since the change |

### exp-2026-09-18-1: Home title now 'Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic', description names the club, Switzerland, the Thursday open mic; an intro paragraph under the hero heading links 'Thursday open mic' to /comedybrew/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| stand up comedy zürich | 233 | 7 | 3.9 | 263 | 13 | 5.9 |
| stand up comedy zurich | 178 | 15 | 6.1 | 207 | 20 | 5.3 |
| comedy zurich | 110 | 1 | 7.1 | 96 | 6 | 7.3 |
| comedy zürich | 120 | 1 | 14.0 | 62 | 2 | 6.0 |
| comedy club zurich | 39 | 0 | 7.9 | 73 | 7 | 5.4 |
| comedy club zürich | 18 | 1 | 7.5 | 79 | 3 | 8.8 |
| stand up comedy schweiz | 47 | 0 | 8.8 | 37 | 0 | 6.7 |
| stand up comedy | 108 | 0 | 6.3 | 130 | 1 | 5.3 |

### exp-2026-09-18-2: Title now 'Comedy Brew • English Stand-Up Open Mic in Zürich • Every Thursday'; description states Thursday and doors 19:30; 'The essentials' facts list and 'What's a comedy open mic?' moved to the top of the body; later the same day: hook paragraph first, then the flyer, then the essentials with the ticket line pointing at the Get Tickets button above (Harry)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 63 | 1 | 13.6 | 54 | 0 | 15.1 |
| open mic zurich | 11 | 1 | 9.8 | 4 | 1 | 5.0 |
| open mic comedy zürich | 13 | 1 | 9.1 | 12 | 0 | 11.6 |
| open mic comedy | 7 | 0 | 4.1 | 0 | 0 | n/a |
| comedy open mic zurich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-3: New section 'Swiss comedians on our stages' listing the comedians from Switzerland with a profile (front matter swiss_comedians), linking to their pages and to /comedians/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| swiss comedians | 7 | 0 | 8.6 | 25 | 0 | 5.5 |
| swiss stand up comedians | 0 | 0 | n/a | 11 | 0 | 5.4 |
| swiss comedian | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-4: Comedian title pattern '<Name>, Stand-up Comedian \| IN YOUR FACE Comedy Zürich' (head.liquid) and meta description prefix 'Comedian on IN YOUR FACE Comedy stages in Zürich.' (sync-comedians.rb); applies to all 64 profiles, bios untouched

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| teddy hall comedy | 29 | 2 | 5.8 | 56 | 3 | 5.9 |
| teddy hall | 133 | 4 | 8.6 | 114 | 6 | 7.6 |
| teddy hall comedian | 0 | 0 | n/a | 26 | 1 | 5.4 |

### exp-2026-09-18-5: Same comedian title pattern and description prefix as exp-2026-09-18-4 (second representative page)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| martina comedian | 2 | 0 | 7.5 | 6 | 0 | 5.5 |
| martina in switzerland | 0 | 0 | n/a | 0 | 0 | n/a |
| martina komikerin | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-6: Calendar title now 'Comedy Zürich 2026: Calendar of English Stand-up Shows' (was 'Comedy in Zürich Tonight & This Week', a niche the home page already wins), description rewritten for dated searches with a German phrase, one German intro line added; month headings unchanged

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | 3 | 0 | 9.0 | 41 | 0 | 7.8 |
| comedy shows 2026 | 4 | 0 | 6.5 | 3 | 0 | 1.0 |
| comedy 2026 | 3 | 0 | 12.7 | 3 | 0 | 5.0 |
| comedy september 2026 | 2 | 0 | 8.5 | 0 | 0 | n/a |
| comedy schweiz 2026 | 0 | 0 | n/a | 7 | 0 | 10.9 |
| comedy veranstaltungen 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy auftritte 2026 | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-1: Title now 'Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday' (Open Mic Zürich in the first 30 characters; Comedy Brew stays first because the show name is the text before the first separator; on 15 November the colon joined that rule everywhere, flyers, h1, /go/ and the Google post included, see _includes/title-parts.liquid)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 56 | 0 | 14.5 | 54 | 0 | 15.1 |
| open mic zurich | 3 | 1 | 4.3 | 4 | 1 | 5.0 |
| open mic comedy zürich | 10 | 0 | 11.7 | 12 | 0 | 11.6 |
| open mic comedy zurich | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy open mic zürich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-2: The page names the venue in full: 'ROBIN's Bar & Coffee' in the meta description, the essentials line and the 'What about' heading (was ROBIN's)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| robins bar | 32 | 1 | 8.7 | 62 | 2 | 8.3 |
| robin's bar & coffee | 10 | 0 | 7.6 | 17 | 0 | 7.4 |
| robins bar and coffee | 9 | 0 | 7.8 | 6 | 0 | 7.3 |
| robins | 0 | 0 | n/a | 0 | 0 | n/a |
| robins zurich | 17 | 0 | 7.8 | 16 | 0 | 11.4 |
| robins zürich | 26 | 1 | 8.1 | 27 | 1 | 8.4 |
| robins coffee | 8 | 0 | 11.0 | 10 | 0 | 9.2 |
| robins coffee zurich | 2 | 0 | 9.5 | 8 | 1 | 5.1 |
| robins bar zurich | 11 | 0 | 9.5 | 10 | 0 | 7.6 |

### exp-2026-11-14-3: Calendar title now 'Comedy Shows Zürich 2026: English Comedy Nights and Tickets' and the description leads with 'Every comedy show in Zürich', naming comedy nights, open mics and one-off shows; the home page keeps 'stand-up comedy Zürich' and 'comedy club' so the two pages stop sharing the shows and nights queries

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy shows zürich | 38 | 1 | 10.2 | 17 | 0 | 11.6 |
| comedy shows zurich | 37 | 2 | 6.5 | 9 | 0 | 8.0 |
| comedy show zürich | 124 | 0 | 10.3 | 45 | 0 | 10.6 |
| comedy show zurich | 47 | 2 | 6.5 | 25 | 1 | 6.7 |
| comedy night zürich | 62 | 0 | 10.0 | 16 | 0 | 10.5 |
| comedy night zurich | 7 | 0 | 7.4 | 0 | 0 | n/a |
| comedy zürich 2026 | 43 | 0 | 6.8 | 41 | 0 | 7.8 |
| comedy shows | 24 | 0 | 10.9 | 18 | 0 | 11.6 |

## Your click curve

Share of impressions that become clicks at each position, from this window's non-brand queries where the site has enough data (marked site), else a conservative default. The gains below are priced against it.

| Position | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CTR | 28.0%* | 15.0%* | 11.9% | 4.3% | 7.3% | 2.8% | 2.4% | 1.9% | 1.9% | 0.9% | 1.4% | 1.3% | 1.3% | 1.8% | 1.0%* | 0.9%* | 0.8%* | 0.7%* | 0.6%* | 0.6% |

\* default, fewer than 150 impressions at that position.

## Opportunities, priced in extra clicks per 90 days

Every non-brand query with 10 or more impressions, scored: page-two queries priced at reaching position 8, bottom-of-page-one queries at climbing three places, well-ranked queries with under half the typical CTR at reaching that CTR. "Missing" lists the query's words absent from the page's title, description and body (comedian pages: title and description only). "Name" marks queries that are mostly a comedian's or show's name; those compete with the person's own profiles.

| Gain | Kind | Query | Page | Imp | Clicks | Pos | Missing | Name |
|---|---|---|---|---|---|---|---|---|
| 47.7 | bottom of page one, aim higher | stand up comedy | / | 436 | 4 | 5.6 |  |  |
| 40.1 | bottom of page one, aim higher | andrea ramirez | /comedians/andrea-ramirez/ | 1971 | 8 | 10.0 |  | yes |
| 17.6 | bottom of page one, aim higher | comedy show zürich | / | 174 | 3 | 5.8 |  |  |
| 13.1 | bottom of page one, aim higher | woocash | /comedians/woocash/ | 193 | 1 | 7.9 |  | yes |
| 12.5 | bottom of page one, aim higher | teddy hall | /comedians/teddy-hall/ | 309 | 10 | 8.0 |  | yes |
| 12.0 | bottom of page one, aim higher | mike casa | /mike-casa/ | 165 | 0 | 7.8 |  | yes |
| 11.4 | bottom of page one, aim higher | stand up comedy zürich | /calendar/ | 198 | 3 | 8.1 |  |  |
| 9.2 | bottom of page one, aim higher | comedy club zurich | / | 196 | 14 | 6.5 |  |  |
| 7.9 | bottom of page one, aim higher | comedy shows zurich | / | 254 | 3 | 6.6 |  |  |
| 7.3 | bottom of page one, aim higher | robins bar | /comedybrew/ | 141 | 3 | 8.0 |  |  |
| 6.4 | bottom of page one, aim higher | teddy hall comedy | /comedians/teddy-hall/ | 113 | 7 | 5.6 |  | yes |
| 6.1 | bottom of page one, aim higher | stand up comedy schweiz | / | 143 | 0 | 6.9 | schweiz |  |
| 6.0 | bottom of page one, aim higher | stand up | / | 51 | 0 | 5.7 |  |  |
| 5.8 | bottom of page one, aim higher | comedy club zürich | / | 176 | 7 | 7.8 |  |  |
| 5.7 | bottom of page one, aim higher | mike casa zurich | /mike-casa/ | 82 | 4 | 5.6 |  | yes |
| 4.8 | bottom of page one, aim higher | teddy hall comedian | /comedians/teddy-hall/ | 49 | 1 | 5.7 | comedian | yes |
| 4.8 | ranks well, few clicks: the listing text | richard cunha | /comedians/richard-cunha/ | 112 | 0 | 4.3 |  | yes |
| 4.2 | ranks well, few clicks: the listing text | standup comedy | / | 71 | 1 | 5.5 | standup |  |
| 4.2 | bottom of page one, aim higher | tonbul | /comedians/emir-tonbul/ | 35 | 0 | 6.0 |  | yes |
| 4.1 | bottom of page one, aim higher | comedy show zürich | /calendar/ | 169 | 0 | 10.4 |  |  |
| 3.9 | ranks well, few clicks: the listing text | comedy shows zürich | / | 54 | 0 | 5.2 |  |  |
| 3.8 | bottom of page one, aim higher | comedy zürich 2026 | /calendar/ | 113 | 1 | 6.8 |  |  |
| 3.7 | bottom of page one, aim higher | comedians | /comedians/ | 31 | 0 | 5.5 |  | yes |
| 3.4 | bottom of page one, aim higher | robin's bar & coffee | /comedybrew/ | 61 | 1 | 8.0 |  |  |
| 3.4 | bottom of page one, aim higher | comedy | / | 182 | 1 | 9.5 |  |  |

### Two pages share one query

- stand up comedy zürich: 2 pages share this query: / (729 @ 4.3), /calendar/ (198 @ 8.1)
- comedy zürich: 2 pages share this query: / (308 @ 8.8), /calendar/ (176 @ 10.8)
- comedy zurich: 2 pages share this query: / (284 @ 7.1), /calendar/ (57 @ 8.5)
- comedy shows zurich: 2 pages share this query: / (254 @ 6.6), /calendar/ (57 @ 8.1)
- standup comedy zürich: 2 pages share this query: / (188 @ 4.5), /calendar/ (52 @ 9.5)
- comedy: 2 pages share this query: / (182 @ 9.5), /calendar/ (48 @ 10.1)
- comedy show zürich: 2 pages share this query: / (174 @ 5.8), /calendar/ (169 @ 10.4)
- open mic zürich: 2 pages share this query: /comedybrew/ (170 @ 13.7), / (76 @ 8.9)
- mike casa: 2 pages share this query: /mike-casa/ (165 @ 7.8), /comedians/mike-casa/ (39 @ 9.4)
- comedy show zurich: 2 pages share this query: / (156 @ 7.3), /calendar/ (68 @ 6.9)
- english comedy zurich: 2 pages share this query: / (134 @ 2.8), /calendar/ (59 @ 8.5)
- comedy show: 2 pages share this query: /calendar/ (107 @ 10.1), / (76 @ 7.2)
- mike casa comedy: 2 pages share this query: /mike-casa/ (88 @ 8.7), /comedians/mike-casa/ (23 @ 10.7)
- comedy night zürich: 2 pages share this query: /calendar/ (80 @ 10.1), / (54 @ 4.8)
- stand-up comedy zürich: 2 pages share this query: / (69 @ 3.7), /calendar/ (26 @ 8.2)
- open mic comedy zürich: 2 pages share this query: / (67 @ 6.6), /comedybrew/ (31 @ 10.5)
- stand-up comedy zürich english: 2 pages share this query: / (65 @ 2.6), /calendar/ (23 @ 10.3)
- comedy shows zürich: 2 pages share this query: /calendar/ (63 @ 10.5), / (54 @ 5.2)
- stand up zürich: 2 pages share this query: / (51 @ 5.8), /calendar/ (25 @ 9.0)
- english comedy: 2 pages share this query: / (47 @ 12.2), /calendar/ (16 @ 12.4)
- comedy shows: 2 pages share this query: /calendar/ (45 @ 10.5), / (42 @ 15.5)
- english stand up comedy: 2 pages share this query: / (43 @ 9.8), /calendar/ (16 @ 9.4)
- comedy night zurich: 2 pages share this query: / (41 @ 7.2), /calendar/ (9 @ 7.7)
- open mic comedy: 2 pages share this query: / (37 @ 5.2), /comedybrew/ (8 @ 4.9)
- comedy brew: 2 pages share this query: /comedybrew/ (33 @ 1.1), / (31 @ 4.1)
- comedy night: 2 pages share this query: /calendar/ (32 @ 8.3), / (30 @ 7.2)
- open mic: 2 pages share this query: /comedybrew/ (31 @ 26.2), / (19 @ 14.4)
- comedians: 2 pages share this query: /comedians/ (31 @ 5.5), / (23 @ 8.8)
- english comedy night: 2 pages share this query: / (28 @ 5.6), /calendar/ (14 @ 18.1)
- zürich comedy: 2 pages share this query: / (21 @ 4.6), /calendar/ (20 @ 11.1)
- comedy in zürich: 2 pages share this query: / (18 @ 5.8), /calendar/ (7 @ 10.3)
- swiss stand up comedians: 2 pages share this query: /switzerland/ (18 @ 6.1), / (6 @ 8.3)
- stand up comedy zurich english: 2 pages share this query: / (17 @ 2.2), /calendar/ (7 @ 9.6)
- comedy show zürich heute: 2 pages share this query: / (17 @ 10.1), /calendar/ (3 @ 4.3)
- zürich comedy show: 2 pages share this query: / (17 @ 6.5), /calendar/ (14 @ 9.9)
- comedian zürich: 2 pages share this query: / (16 @ 12.0), /calendar/ (14 @ 11.1)
- comedy switzerland: 3 pages share this query: /calendar/ (13 @ 45.7), / (11 @ 37.0), /switzerland/ (11 @ 11.6)
- comedy brew zurich: 2 pages share this query: /comedybrew/ (9 @ 1.0), / (9 @ 5.2)

## Page briefs

Pages ordered by total gain. Each brief shows what the page says now and which words its queries use that the page does not. For pages marked meta-only the body is off limits; see the comedian section.

### / (gain 160.0)

Source `index.html`

- Title: Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic
- Description: IN YOUR FACE Comedy: the English comedy club in Zürich, Switzerland. Weekly stand-up shows and a Thursday open mic at ROBIN's near Central. No Swiss German needed.
- Overall: 1 impressions, 0 clicks, position 4.0
- Words the queries use that the page does not: schweiz (359), comedian (164), night (153), standup (107), victor (24), patrascan (24), jimmy (21), carr (21)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy | bottom of page one, aim higher | 436 | 4 | 5.6 | 47.7 |  |
| comedy show zürich | bottom of page one, aim higher | 174 | 3 | 5.8 | 17.6 |  |
| comedy club zurich | bottom of page one, aim higher | 196 | 14 | 6.5 | 9.2 |  |
| comedy shows zurich | bottom of page one, aim higher | 254 | 3 | 6.6 | 7.9 |  |
| stand up comedy schweiz | bottom of page one, aim higher | 143 | 0 | 6.9 | 6.1 | schweiz |
| stand up | bottom of page one, aim higher | 51 | 0 | 5.7 | 6.0 |  |
| comedy club zürich | bottom of page one, aim higher | 176 | 7 | 7.8 | 5.8 |  |
| standup comedy | ranks well, few clicks: the listing text | 71 | 1 | 5.5 | 4.2 | standup |
| comedy shows zürich | ranks well, few clicks: the listing text | 54 | 0 | 5.2 | 3.9 |  |
| comedy | bottom of page one, aim higher | 182 | 1 | 9.5 | 3.4 |  |
| english comedy night | bottom of page one, aim higher | 28 | 0 | 5.6 | 3.3 | night |
| comedy show | bottom of page one, aim higher | 76 | 0 | 7.2 | 3.2 |  |

### /calendar/ (gain 39.8)

Source `pages/1_calendar.md`

- Title: Comedy Shows Zürich 2026: English Comedy Nights and Tickets
- Description: Every comedy show in Zürich from IN YOUR FACE, month by month through 2026: English comedy nights, open mics and one-off shows with dates, venues and ticket links. Comedy Veranstaltungen in Zürich auf Englisch. Updated weekly.
- Overall: 6096 impressions, 120 clicks, position 8.1
- Words the queries use that the page does not: standup (52), schweiz (13), comedyshow (11)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy zürich | bottom of page one, aim higher | 198 | 3 | 8.1 | 11.4 |  |
| comedy show zürich | bottom of page one, aim higher | 169 | 0 | 10.4 | 4.1 |  |
| comedy zürich 2026 | bottom of page one, aim higher | 113 | 1 | 6.8 | 3.8 |  |
| comedy zurich | bottom of page one, aim higher | 57 | 1 | 8.5 | 3.1 |  |
| comedy 2026 | bottom of page one, aim higher | 24 | 0 | 6.3 | 2.8 |  |
| comedy show | bottom of page one, aim higher | 107 | 0 | 10.1 | 2.6 |  |
| comedy night zürich | bottom of page one, aim higher | 80 | 0 | 10.1 | 2.0 |  |
| stand-up comedy zürich | bottom of page one, aim higher | 26 | 0 | 8.2 | 1.9 |  |
| comedy night | bottom of page one, aim higher | 32 | 1 | 8.3 | 1.3 |  |
| comedy | bottom of page one, aim higher | 48 | 0 | 10.1 | 1.2 |  |
| comedy shows zurich | bottom of page one, aim higher | 57 | 3 | 8.1 | 1.1 |  |
| comedy shows | bottom of page one, aim higher | 45 | 0 | 10.5 | 0.9 |  |

### /mike-casa/ (gain 22.5)

Source `_posts/2026-12-02-mike-casa.md`

- Title: Mike Casa • Stand-up Comedy Show at ROBIN's Zürich • 2 December 2026
- Description: For the first time ever, Mike Casa is bringing his hit ENGLISH stand-up comedy show to Robin's Coffee in the heart of Zurich!
- Overall: 864 impressions, 13 clicks, position 7.0
- Words the queries use that the page does not: mikecasa (14)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 165 | 0 | 7.8 | 12.0 |  (name) |
| mike casa zurich | bottom of page one, aim higher | 82 | 4 | 5.6 | 5.7 |  (name) |
| mike casa comedy | bottom of page one, aim higher | 88 | 0 | 8.7 | 2.4 |  (name) |
| mike casa show | bottom of page one, aim higher | 18 | 0 | 7.9 | 1.3 |  (name) |
| mikecasa | bottom of page one, aim higher | 14 | 0 | 7.9 | 1.0 | mikecasa |

### /comedybrew/ (gain 19.8)

Source `_posts/2024-01-18-comedybrew.md`

- Title: Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday
- Description: Zürich's weekly English comedy open mic at ROBIN's Bar & Coffee near Central. Every Thursday, doors 19:30. Ten comedians, new jokes, first-timers, in English.
- Overall: 2620 impressions, 221 clicks, position 8.3
- Words the queries use that the page does not: rezensionen (10)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| robins bar | bottom of page one, aim higher | 141 | 3 | 8.0 | 7.3 |  |
| robin's bar & coffee | bottom of page one, aim higher | 61 | 1 | 8.0 | 3.4 |  |
| robins | bottom of page one, aim higher | 19 | 0 | 6.1 | 2.3 |  |
| robins bar and coffee | bottom of page one, aim higher | 32 | 0 | 7.0 | 1.4 |  |
| robins zürich | bottom of page one, aim higher | 46 | 2 | 7.7 | 1.3 |  |
| robins coffee zurich | bottom of page one, aim higher | 28 | 1 | 8.1 | 1.0 |  |
| robins zurich | bottom of page one, aim higher | 36 | 0 | 9.5 | 0.9 |  |
| robins bar zurich | bottom of page one, aim higher | 30 | 0 | 8.9 | 0.8 |  |
| robins coffee | bottom of page one, aim higher | 29 | 0 | 8.7 | 0.8 |  |
| stand up comedy | page two, aim for page one | 19 | 0 | 12.3 | 0.4 |  |
| rezensionen für robin's bar & coffee zürich | bottom of page one, aim higher | 10 | 0 | 10.6 | 0.2 | rezensionen |
| open mic zürich | page two, aim for page one | 170 | 4 | 13.7 | 0.0 |  |

### /comedians/ (gain 4.0)

Source `pages/2_comedians.md`

- Title: IN YOUR FACE Comedians - Stand-Up Performers in Zürich
- Description: Meet the stand-up comedians who perform at IN YOUR FACE Comedy in Zürich. Bios, photos, and links to their socials.
- Overall: 796 impressions, 11 clicks, position 5.7

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedians | bottom of page one, aim higher | 31 | 0 | 5.5 | 3.7 |  (name) |
| fabian volkart | bottom of page one, aim higher | 13 | 0 | 9.2 | 0.4 | fabian, volkart (name) |

### /switzerland/ (gain 3.1)

Source `pages/6_switzerland.md`

- Title: Stand-up Comedy in Switzerland: A Guide
- Description: A practical guide for English comedians performing in Switzerland: audiences, promoters, and cultural tips from the IN YOUR FACE Comedy team in Zürich.
- Overall: 614 impressions, 6 clicks, position 5.7

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| swiss stand up comedians | bottom of page one, aim higher | 18 | 0 | 6.1 | 2.1 |  |
| swiss comedians | bottom of page one, aim higher | 40 | 1 | 6.7 | 0.7 |  |
| comedy switzerland | page two, aim for page one | 11 | 0 | 11.6 | 0.2 |  |

### /gratis-zum-mitnehmen/ (gain 2.4)

Source `_posts/2026-09-27-gratis-zum-mitnehmen.md`

- Title: Gratis Comedy Zum Mitnehmen - Free Entry Stand Up Comedy
- Description: It costs money to breathe in Zürich, but it shouldn't cost any to laugh. A free new material night at ROBIN's where Teddy Hall and his funniest friends try out their newest jokes.
- Overall: 214 impressions, 9 clicks, position 5.8
- Words the queries use that the page does not: bring (33), funny (33)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| bring the funny free | bottom of page one, aim higher | 33 | 0 | 7.7 | 2.4 | bring, funny |

### /nerdycomedyshow/ (gain 0.8)

Source `_posts/2026-09-26-the_nerdy_comedy_show_-_english_standup_comedy_in_zurich.md`

- Title: The NERDY COMEDY Show - English Standup Comedy in ZURICH
- Description: The NERDY COMEDY Show is an English standup comedy show about video
- Overall: 327 impressions, 29 clicks, position 7.9

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| nerdy comedy show the | bottom of page one, aim higher | 29 | 0 | 9.4 | 0.8 |  (name) |
| nerdy comedy show | bottom of page one, aim higher | 13 | 1 | 9.1 | 0.0 |  (name) |

### /pulpnonfiction/ (gain 0.4)

Source `_posts/2026-04-11-pulp_non-fiction_storytelling_open_mic_zurich.md`

- Title: Pulp Non-Fiction - Storytelling Open Mic Zürich
- Description: Got a story to tell? Pulp Non-Fiction is a story telling and comedy
- Overall: 98 impressions, 13 clicks, position 8.3

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| pulp non fiction | bottom of page one, aim higher | 12 | 1 | 5.7 | 0.4 |  (name) |

### /digital-daddy-auf-deutsch/ (gain 0.4)

Source `_posts/2027-04-03-digital-daddy-auf-deutsch.md`

- Title: Digital Daddy (auf Deutsch)
- Description: Digital Daddy: das Stand-up-Soloprogramm von Benjamin Delahaye über unsere digitale Abhängigkeit, auf Deutsch. Samstag, 3. April 2027, im ROBIN's Zürich.
- Overall: 54 impressions, 1 clicks, position 7.7

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedian digital | page two, aim for page one | 20 | 0 | 11.8 | 0.4 |  |

### /filippo-spreafico/ (gain 0.0)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 268 impressions, 25 clicks, position 6.6

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| filippo spreafico | page two, aim for page one | 39 | 1 | 12.9 | 0.0 | filippo, spreafico (name) |

## Comedian pages (meta-only)

13 comedian pages carry opportunities worth 102.1 extra clicks a quarter over 3218 impressions. Their bios are the comedians' own words and are never edited. The one lever is the shared pattern for the title and the meta description (sync-comedians.rb builds the description; the layout and jekyll-seo-tag build the title), so the words below are what a pattern change could add to all of them at once.

- Words the queries use that the pages do not: comedian (49), andrearamirez (16), stand (13), up (13), comedy (13), zurich (13)

| Page | Gain | Top query | Imp | Pos | Name |
|---|---|---|---|---|---|
| /comedians/andrea-ramirez/ | 41.6 | andrea ramirez | 1971 | 10.0 | yes |
| /comedians/teddy-hall/ | 23.7 | teddy hall | 309 | 8.0 | yes |
| /comedians/woocash/ | 13.1 | woocash | 193 | 7.9 | yes |
| /comedians/richard-cunha/ | 4.8 | richard cunha | 112 | 4.3 | yes |
| /comedians/emir-tonbul/ | 4.2 | tonbul | 35 | 6.0 | yes |
| /comedians/miguel/ | 3.7 | miguel comedian | 21 | 6.1 | yes |
| /comedians/albert-louw/ | 3.1 | albert louw | 97 | 4.3 | yes |
| /comedians/coopernik/ | 2.8 | nik | 39 | 7.6 | yes |
| /comedians/ruben-garcia/ | 2.2 | ruben garcia | 51 | 6.7 | yes |
| /comedians/martinadoescomedy/ | 1.6 | martina comedian | 22 | 8.0 | yes |
| /comedians/laugh-at-domenico/ | 0.9 | stand up comedy zürich | 13 | 7.8 |  |
| /comedians/mike-casa/ | 0.5 | mike casa comedy | 23 | 10.7 | yes |
| /comedians/sussmancomedy/ | 0.0 | joshua sussman | 10 | 7.3 | yes |

## Movers since last week

| Query | Page | Imp | Was | Now |
|---|---|---|---|---|
| comedy show schweiz | / | 25 | 11.2 | 13.9 |
| comedy club | / | 39 | 9.5 | 12.1 |

