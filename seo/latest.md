# Search Console loop: week of 2026-12-14

Snapshot window 2026-11-14 to 2026-12-11 (28 days of final data, 228 query and page pairs with 3 or more impressions over 80 pages) drives the trend, the movers and the experiment verdicts. Discovery window 2026-09-13 to 2026-12-11 (90 days, 474 pairs) drives the opportunities and page briefs, because small queries only show over a longer run. Generated 2026-12-14T09:40:03.428Z. How to read this and how to log a change: `seo/README.md`.

## Trend

| Window ends | Clicks | Impressions | CTR | Avg position | Pages seen |
|---|---|---|---|---|---|
| 2026-11-06 | 585 | 12933 | 4.5% | 6.9 | 73 |
| 2026-11-10 | 562 | 12720 | 4.4% | 6.9 | 75 |
| 2026-11-12 | 566 | 12809 | 4.4% | 7.0 | 74 |
| 2026-11-13 | 567 | 12784 | 4.4% | 6.9 | 74 |
| 2026-11-20 | 570 | 12276 | 4.6% | 6.8 | 73 |
| 2026-11-26 | 540 | 11981 | 4.5% | 7.0 | 76 |
| 2026-11-27 | 534 | 11897 | 4.5% | 7.0 | 76 |
| 2026-12-04 | 509 | 11636 | 4.4% | 7.9 | 79 |
| 2026-12-08 | 495 | 11552 | 4.3% | 8.4 | 81 |
| 2026-12-11 | 469 | 11241 | 4.2% | 8.9 | 80 |

Devices this window: mobile 7130 impressions at position 8.8; desktop 2822 impressions at position 9.2; tablet 55 impressions at position 6.3.

## Experiments

| Id | Page | Changed | Days | Verdict | Reading |
|---|---|---|---|---|---|
| exp-2026-09-18-1 | / | 2026-09-18 | 84 | improved | position -0.3, clicks 25 to 41 on 8 judged queries |
| exp-2026-09-18-2 | /comedybrew/ | 2026-09-18 | 84 | worse | position +1.6, clicks 1 to 0 on 1 judged query |
| exp-2026-09-18-3 | /switzerland/ | 2026-09-18 | 84 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-4 | /comedians/teddy-hall/ | 2026-09-18 | 84 | improved | position -1.5, clicks 6 to 7 on 2 judged queries |
| exp-2026-09-18-5 | /comedians/martinadoescomedy/ | 2026-09-18 | 84 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-6 | /calendar/ | 2026-09-18 | 84 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-11-14-1 | /comedybrew/ | 2026-11-14 | 27 | too early | 27 of 28 days of final data since the change |
| exp-2026-11-14-2 | /comedybrew/ | 2026-11-14 | 27 | too early | 27 of 28 days of final data since the change |
| exp-2026-11-14-3 | /calendar/ | 2026-11-14 | 27 | too early | 27 of 28 days of final data since the change |

### exp-2026-09-18-1: Home title now 'Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic', description names the club, Switzerland, the Thursday open mic; an intro paragraph under the hero heading links 'Thursday open mic' to /comedybrew/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| stand up comedy zürich | 233 | 7 | 3.9 | 226 | 5 | 6.2 |
| stand up comedy zurich | 178 | 15 | 6.1 | 188 | 15 | 5.4 |
| comedy zurich | 110 | 1 | 7.1 | 60 | 3 | 7.1 |
| comedy zürich | 120 | 1 | 14.0 | 70 | 4 | 10.7 |
| comedy club zurich | 39 | 0 | 7.9 | 48 | 8 | 5.6 |
| comedy club zürich | 18 | 1 | 7.5 | 70 | 5 | 10.0 |
| stand up comedy schweiz | 47 | 0 | 8.8 | 35 | 0 | 8.4 |
| stand up comedy | 108 | 0 | 6.3 | 102 | 1 | 4.8 |

### exp-2026-09-18-2: Title now 'Comedy Brew • English Stand-Up Open Mic in Zürich • Every Thursday'; description states Thursday and doors 19:30; 'The essentials' facts list and 'What's a comedy open mic?' moved to the top of the body; later the same day: hook paragraph first, then the flyer, then the essentials with the ticket line pointing at the Get Tickets button above (Harry)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 63 | 1 | 13.6 | 37 | 0 | 15.2 |
| open mic zurich | 11 | 1 | 9.8 | 0 | 0 | n/a |
| open mic comedy zürich | 13 | 1 | 9.1 | 6 | 0 | 11.7 |
| open mic comedy | 7 | 0 | 4.1 | 0 | 0 | n/a |
| comedy open mic zurich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-3: New section 'Swiss comedians on our stages' listing the comedians from Switzerland with a profile (front matter swiss_comedians), linking to their pages and to /comedians/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| swiss comedians | 7 | 0 | 8.6 | 17 | 0 | 7.3 |
| swiss stand up comedians | 0 | 0 | n/a | 15 | 0 | 7.3 |
| swiss comedian | 0 | 0 | n/a | 5 | 0 | 10.0 |

### exp-2026-09-18-4: Comedian title pattern '<Name>, Stand-up Comedian \| IN YOUR FACE Comedy Zürich' (head.liquid) and meta description prefix 'Comedian on IN YOUR FACE Comedy stages in Zürich.' (sync-comedians.rb); applies to all 64 profiles, bios untouched

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| teddy hall comedy | 29 | 2 | 5.8 | 40 | 2 | 6.8 |
| teddy hall | 133 | 4 | 8.6 | 83 | 5 | 6.6 |
| teddy hall comedian | 0 | 0 | n/a | 20 | 1 | 6.3 |

### exp-2026-09-18-5: Same comedian title pattern and description prefix as exp-2026-09-18-4 (second representative page)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| martina comedian | 2 | 0 | 7.5 | 8 | 0 | 30.0 |
| martina in switzerland | 0 | 0 | n/a | 0 | 0 | n/a |
| martina komikerin | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-6: Calendar title now 'Comedy Zürich 2026: Calendar of English Stand-up Shows' (was 'Comedy in Zürich Tonight & This Week', a niche the home page already wins), description rewritten for dated searches with a German phrase, one German intro line added; month headings unchanged

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | 3 | 0 | 9.0 | 17 | 0 | 8.5 |
| comedy shows 2026 | 4 | 0 | 6.5 | 0 | 0 | n/a |
| comedy 2026 | 3 | 0 | 12.7 | 0 | 0 | n/a |
| comedy september 2026 | 2 | 0 | 8.5 | 0 | 0 | n/a |
| comedy schweiz 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy veranstaltungen 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy auftritte 2026 | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-1: Title now 'Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday' (Open Mic Zürich in the first 30 characters; Comedy Brew stays first because the show name is the text before the first separator; on 15 November the colon joined that rule everywhere, flyers, h1, /go/ and the Google post included, see _includes/title-parts.liquid)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 56 | 0 | 14.5 | 37 | 0 | 15.2 |
| open mic zurich | 3 | 1 | 4.3 | 0 | 0 | n/a |
| open mic comedy zürich | 10 | 0 | 11.7 | 6 | 0 | 11.7 |
| open mic comedy zurich | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy open mic zürich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-2: The page names the venue in full: 'ROBIN's Bar & Coffee' in the meta description, the essentials line and the 'What about' heading (was ROBIN's)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| robins bar | 32 | 1 | 8.7 | 70 | 1 | 8.1 |
| robin's bar & coffee | 10 | 0 | 7.6 | 19 | 0 | 9.1 |
| robins bar and coffee | 9 | 0 | 7.8 | 6 | 0 | 8.8 |
| robins | 0 | 0 | n/a | 0 | 0 | n/a |
| robins zurich | 17 | 0 | 7.8 | 12 | 0 | 13.8 |
| robins zürich | 26 | 1 | 8.1 | 20 | 0 | 7.0 |
| robins coffee | 8 | 0 | 11.0 | 14 | 0 | 7.1 |
| robins coffee zurich | 2 | 0 | 9.5 | 10 | 1 | 5.9 |
| robins bar zurich | 11 | 0 | 9.5 | 9 | 0 | 6.4 |

### exp-2026-11-14-3: Calendar title now 'Comedy Shows Zürich 2026: English Comedy Nights and Tickets' and the description leads with 'Every comedy show in Zürich', naming comedy nights, open mics and one-off shows; the home page keeps 'stand-up comedy Zürich' and 'comedy club' so the two pages stop sharing the shows and nights queries

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy shows zürich | 38 | 1 | 10.2 | 9 | 0 | 14.6 |
| comedy shows zurich | 37 | 2 | 6.5 | 3 | 0 | 20.7 |
| comedy show zürich | 124 | 0 | 10.3 | 13 | 0 | 13.2 |
| comedy show zurich | 47 | 2 | 6.5 | 5 | 0 | 14.8 |
| comedy night zürich | 62 | 0 | 10.0 | 7 | 0 | 22.1 |
| comedy night zurich | 7 | 0 | 7.4 | 0 | 0 | n/a |
| comedy zürich 2026 | 43 | 0 | 6.8 | 17 | 0 | 8.5 |
| comedy shows | 24 | 0 | 10.9 | 7 | 0 | 11.1 |

## Your click curve

Share of impressions that become clicks at each position, from this window's non-brand queries where the site has enough data (marked site), else a conservative default. The gains below are priced against it.

| Position | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CTR | 28.0%* | 15.2% | 12.4% | 5.8% | 5.5% | 2.7% | 2.7% | 2.3% | 1.6% | 0.7% | 1.9% | 2.1% | 1.1% | 1.1%* | 1.0%* | 0.9%* | 0.8%* | 0.7%* | 0.6%* | 0.2% |

\* default, fewer than 150 impressions at that position.

## Opportunities, priced in extra clicks per 90 days

Every non-brand query with 10 or more impressions, scored: page-two queries priced at reaching position 8, bottom-of-page-one queries at climbing three places, well-ranked queries with under half the typical CTR at reaching that CTR. "Missing" lists the query's words absent from the page's title, description and body (comedian pages: title and description only). "Name" marks queries that are mostly a comedian's or show's name; those compete with the person's own profiles.

| Gain | Kind | Query | Page | Imp | Clicks | Pos | Missing | Name |
|---|---|---|---|---|---|---|---|---|
| 48.8 | bottom of page one, aim higher | stand up comedy | / | 432 | 5 | 5.6 |  |  |
| 38.4 | bottom of page one, aim higher | andrea ramirez | /comedians/andrea-ramirez/ | 1683 | 7 | 10.2 |  | yes |
| 21.2 | bottom of page one, aim higher | comedy show zürich | / | 194 | 3 | 6.4 |  |  |
| 17.3 | bottom of page one, aim higher | stand up comedy schweiz | / | 139 | 0 | 6.5 | schweiz |  |
| 10.3 | bottom of page one, aim higher | comedy shows zurich | / | 248 | 4 | 6.6 |  |  |
| 9.4 | bottom of page one, aim higher | mike casa | /mike-casa/ | 172 | 0 | 7.9 | mike, casa | yes |
| 7.4 | bottom of page one, aim higher | comedy show zurich | / | 172 | 2 | 7.9 |  |  |
| 7.1 | bottom of page one, aim higher | teddy hall comedy | /comedians/teddy-hall/ | 113 | 7 | 5.9 |  | yes |
| 6.9 | bottom of page one, aim higher | teddy hall | /comedians/teddy-hall/ | 275 | 9 | 7.5 |  | yes |
| 6.6 | bottom of page one, aim higher | stand up | / | 53 | 0 | 5.6 |  |  |
| 6.5 | bottom of page one, aim higher | comedy club zurich | / | 197 | 18 | 6.4 |  |  |
| 5.8 | bottom of page one, aim higher | comedy zürich | / | 289 | 10 | 8.1 |  |  |
| 5.8 | ranks well, few clicks: the listing text | richard cunha | /comedians/richard-cunha/ | 105 | 0 | 4.6 |  | yes |
| 5.6 | bottom of page one, aim higher | robins bar | /comedybrew/ | 156 | 3 | 8.1 |  |  |
| 5.5 | bottom of page one, aim higher | ruben garcia | /comedians/ruben-garcia/ | 44 | 0 | 6.3 |  | yes |
| 5.5 | bottom of page one, aim higher | comedy zürich 2026 | /calendar/ | 112 | 1 | 6.8 |  |  |
| 5.2 | bottom of page one, aim higher | comedy | / | 229 | 1 | 9.7 |  |  |
| 5.0 | bottom of page one, aim higher | comedy show | / | 87 | 0 | 6.6 |  |  |
| 4.6 | bottom of page one, aim higher | teddy hall comedian | /comedians/teddy-hall/ | 53 | 2 | 5.8 | comedian | yes |
| 3.8 | bottom of page one, aim higher | comedy show zürich | /calendar/ | 170 | 0 | 10.6 |  |  |
| 3.7 | ranks well, few clicks: the listing text | standup comedy | / | 86 | 1 | 5.4 | standup |  |
| 3.4 | bottom of page one, aim higher | stand up zürich | / | 43 | 2 | 6.1 |  |  |
| 3.3 | ranks well, few clicks: the listing text | albert louw | /comedians/albert-louw/ | 91 | 2 | 4.3 |  | yes |
| 3.2 | bottom of page one, aim higher | tonbul | /comedians/emir-tonbul/ | 26 | 0 | 6.0 |  | yes |
| 3.2 | bottom of page one, aim higher | miguel comedian | /comedians/miguel/ | 26 | 0 | 5.8 |  | yes |

### Two pages share one query

- stand up comedy zürich: 2 pages share this query: / (731 @ 4.6), /calendar/ (207 @ 9.2)
- comedy zürich: 2 pages share this query: / (289 @ 8.1), /calendar/ (180 @ 11.8)
- comedy shows zurich: 2 pages share this query: / (248 @ 6.6), /calendar/ (56 @ 7.5)
- comedy zurich: 2 pages share this query: / (244 @ 7.0), /calendar/ (58 @ 8.9)
- comedy: 2 pages share this query: / (229 @ 9.7), /calendar/ (51 @ 10.2)
- standup comedy zürich: 2 pages share this query: / (199 @ 4.5), /calendar/ (52 @ 9.5)
- comedy show zürich: 2 pages share this query: / (194 @ 6.4), /calendar/ (170 @ 10.6)
- comedy show zurich: 2 pages share this query: / (172 @ 7.9), /calendar/ (68 @ 7.4)
- mike casa: 2 pages share this query: /mike-casa/ (172 @ 7.9), /comedians/mike-casa/ (49 @ 10.9)
- open mic zürich: 2 pages share this query: /comedybrew/ (152 @ 13.5), / (80 @ 9.0)
- english comedy zurich: 2 pages share this query: / (138 @ 2.8), /calendar/ (59 @ 8.5)
- comedy show: 2 pages share this query: /calendar/ (107 @ 10.1), / (87 @ 6.6)
- mike casa comedy: 2 pages share this query: /mike-casa/ (96 @ 8.8), /comedians/mike-casa/ (30 @ 9.5)
- stand-up comedy zürich: 2 pages share this query: / (89 @ 3.7), /calendar/ (26 @ 8.2)
- comedy night zürich: 2 pages share this query: /calendar/ (83 @ 11.1), / (70 @ 5.4)
- open mic comedy zürich: 2 pages share this query: / (70 @ 6.9), /comedybrew/ (25 @ 11.3)
- comedy shows zürich: 2 pages share this query: /calendar/ (64 @ 10.9), / (59 @ 10.2)
- stand-up comedy zürich english: 2 pages share this query: / (62 @ 2.4), /calendar/ (23 @ 10.3)
- stand up comedian: 2 pages share this query: / (51 @ 11.4), /comedians/ (16 @ 5.5)
- comedians: 2 pages share this query: /comedians/ (50 @ 5.2), / (31 @ 8.4)
- english comedy: 2 pages share this query: / (47 @ 14.4), /calendar/ (17 @ 14.5)
- comedy shows: 2 pages share this query: / (46 @ 14.4), /calendar/ (45 @ 10.5)
- stand up zürich: 2 pages share this query: / (43 @ 6.1), /calendar/ (25 @ 9.0)
- comedy brew: 2 pages share this query: /comedybrew/ (38 @ 1.3), / (35 @ 5.0)
- comedy night zurich: 2 pages share this query: / (35 @ 7.5), /calendar/ (9 @ 7.7)
- comedy night: 2 pages share this query: / (35 @ 7.5), /calendar/ (32 @ 8.3)
- english stand up comedy: 2 pages share this query: / (33 @ 4.8), /calendar/ (16 @ 9.4)
- comedian zurich: 2 pages share this query: / (29 @ 8.7), /comedians/ (12 @ 7.6)
- english comedy night: 2 pages share this query: / (28 @ 5.5), /calendar/ (11 @ 9.7)
- stand up comedy zurich english: 2 pages share this query: / (27 @ 2.4), /calendar/ (7 @ 9.6)
- swiss stand up comedians: 2 pages share this query: /switzerland/ (27 @ 6.6), / (9 @ 23.7)
- open mic: 2 pages share this query: /comedybrew/ (25 @ 25.9), / (21 @ 25.3)
- zürich comedy: 2 pages share this query: / (20 @ 3.4), /calendar/ (20 @ 11.1)
- zürich comedy show: 2 pages share this query: / (20 @ 6.0), /calendar/ (14 @ 9.9)
- comedy brew zurich: 2 pages share this query: /comedybrew/ (20 @ 11.1), / (19 @ 12.1)
- comedy in zürich: 2 pages share this query: / (19 @ 5.7), /calendar/ (7 @ 10.3)
- comedian zürich: 2 pages share this query: / (19 @ 11.4), /calendar/ (14 @ 11.1)
- stand up comedians: 2 pages share this query: / (14 @ 4.5), /comedians/ (14 @ 7.9)
- comedy switzerland: 3 pages share this query: / (11 @ 37.5), /calendar/ (10 @ 39.8), /switzerland/ (10 @ 11.6)
- english comedy geneva: 2 pages share this query: / (11 @ 46.6), /calendar/ (9 @ 31.6)
- one humor: 2 pages share this query: / (10 @ 37.7), /comedybrew/ (10 @ 43.1)

## Page briefs

Pages ordered by total gain. Each brief shows what the page says now and which words its queries use that the page does not. For pages marked meta-only the body is off limits; see the comedian section.

### / (gain 190.2)

Source `index.html`

- Title: Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic
- Description: IN YOUR FACE Comedy: the English comedy club in Zürich, Switzerland. Weekly stand-up shows and a Thursday open mic at ROBIN's near Central. No Swiss German needed.
- Overall: 4 impressions, 0 clicks, position 5.0
- Words the queries use that the page does not: schweiz (378), comedian (177), night (140), standup (119), jimmy (34), carr (34), victor (25), patrascan (25)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy | bottom of page one, aim higher | 432 | 5 | 5.6 | 48.8 |  |
| comedy show zürich | bottom of page one, aim higher | 194 | 3 | 6.4 | 21.2 |  |
| stand up comedy schweiz | bottom of page one, aim higher | 139 | 0 | 6.5 | 17.3 | schweiz |
| comedy shows zurich | bottom of page one, aim higher | 248 | 4 | 6.6 | 10.3 |  |
| comedy show zurich | bottom of page one, aim higher | 172 | 2 | 7.9 | 7.4 |  |
| stand up | bottom of page one, aim higher | 53 | 0 | 5.6 | 6.6 |  |
| comedy club zurich | bottom of page one, aim higher | 197 | 18 | 6.4 | 6.5 |  |
| comedy zürich | bottom of page one, aim higher | 289 | 10 | 8.1 | 5.8 |  |
| comedy | bottom of page one, aim higher | 229 | 1 | 9.7 | 5.2 |  |
| comedy show | bottom of page one, aim higher | 87 | 0 | 6.6 | 5.0 |  |
| standup comedy | ranks well, few clicks: the listing text | 86 | 1 | 5.4 | 3.7 | standup |
| stand up zürich | bottom of page one, aim higher | 43 | 2 | 6.1 | 3.4 |  |

### /calendar/ (gain 30.2)

Source `pages/1_calendar.md`

- Title: Comedy Shows Zürich 2026: English Comedy Nights and Tickets
- Description: Every comedy show in Zürich from IN YOUR FACE, month by month through 2026: English comedy nights, open mics and one-off shows with dates, venues and ticket links. Comedy Veranstaltungen in Zürich auf Englisch. Updated weekly.
- Overall: 6036 impressions, 124 clicks, position 8.5
- Words the queries use that the page does not: standup (52), schweiz (14), comedyshow (11)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | bottom of page one, aim higher | 112 | 1 | 6.8 | 5.5 |  |
| comedy show zürich | bottom of page one, aim higher | 170 | 0 | 10.6 | 3.8 |  |
| comedy 2026 | bottom of page one, aim higher | 24 | 0 | 6.3 | 3.0 |  |
| comedy show | bottom of page one, aim higher | 107 | 0 | 10.1 | 2.9 |  |
| stand up comedy zürich | bottom of page one, aim higher | 207 | 3 | 9.2 | 2.6 |  |
| comedy night zürich | page two, aim for page one | 83 | 0 | 11.1 | 1.9 |  |
| stand-up comedy zürich | bottom of page one, aim higher | 26 | 0 | 8.2 | 1.4 |  |
| comedy | bottom of page one, aim higher | 51 | 0 | 10.2 | 1.4 |  |
| comedy shows | bottom of page one, aim higher | 45 | 0 | 10.5 | 1.0 |  |
| comedy show zurich | bottom of page one, aim higher | 68 | 3 | 7.4 | 0.9 |  |
| comedy night | bottom of page one, aim higher | 32 | 1 | 8.3 | 0.8 |  |
| stand up comedy zurich | page two, aim for page one | 30 | 0 | 11.2 | 0.7 |  |

### /comedybrew/ (gain 16.4)

Source `_posts/2024-01-18-comedybrew.md`

- Title: Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday
- Description: Zürich's weekly English comedy open mic at ROBIN's Bar & Coffee near Central. Every Thursday, doors 19:30. Ten comedians, new jokes, first-timers, in English.
- Overall: 2549 impressions, 212 clicks, position 9.3

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| robins bar | bottom of page one, aim higher | 156 | 3 | 8.1 | 5.6 |  |
| robins bar and coffee | bottom of page one, aim higher | 35 | 0 | 7.3 | 2.0 |  |
| robins coffee | bottom of page one, aim higher | 35 | 0 | 8.5 | 1.9 |  |
| robin's bar & coffee | bottom of page one, aim higher | 51 | 1 | 8.3 | 1.8 |  |
| robins bar zurich | bottom of page one, aim higher | 27 | 0 | 8.2 | 1.5 |  |
| robins zürich | bottom of page one, aim higher | 55 | 2 | 7.3 | 1.2 |  |
| robins zurich | bottom of page one, aim higher | 38 | 0 | 9.7 | 1.0 |  |
| stand up comedy | page two, aim for page one | 30 | 0 | 12.2 | 0.7 |  |
| open mic zürich | page two, aim for page one | 152 | 3 | 13.5 | 0.4 |  |
| robins coffee zurich | bottom of page one, aim higher | 25 | 1 | 7.9 | 0.4 |  |
| open mic comedy zürich | page two, aim for page one | 25 | 2 | 11.3 | 0.0 |  |
| comedy brew zurich | page two, aim for page one | 20 | 10 | 11.1 | 0.0 |  (name) |

### /mike-casa/ (gain 13.8)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 1024 impressions, 26 clicks, position 7.3
- Words the queries use that the page does not: mikecasa (14)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 172 | 0 | 7.9 | 9.4 | mike, casa (name) |
| mike casa comedy | bottom of page one, aim higher | 96 | 1 | 8.8 | 1.6 | mike, casa, comedy (name) |
| mike casa comedy zurich | bottom of page one, aim higher | 12 | 0 | 6.1 | 1.5 | mike, casa, comedy, zurich (name) |
| mikecasa | bottom of page one, aim higher | 14 | 0 | 7.9 | 0.8 | mikecasa |
| mike casa show | bottom of page one, aim higher | 20 | 0 | 9.1 | 0.5 | mike, casa, show (name) |

### /comedians/ (gain 4.5)

Source `pages/2_comedians.md`

- Title: IN YOUR FACE Comedians - Stand-Up Performers in Zürich
- Description: Meet the stand-up comedians who perform at IN YOUR FACE Comedy in Zürich. Bios, photos, and links to their socials.
- Overall: 956 impressions, 11 clicks, position 7.0

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedians | ranks well, few clicks: the listing text | 50 | 0 | 5.2 | 2.7 |  (name) |
| stand up comedians | bottom of page one, aim higher | 14 | 0 | 7.9 | 0.8 |  |
| comedian zurich | bottom of page one, aim higher | 12 | 0 | 7.6 | 0.7 |  |
| fabian volkart | bottom of page one, aim higher | 13 | 0 | 9.2 | 0.4 | fabian, volkart (name) |

### /switzerland/ (gain 4.0)

Source `pages/6_switzerland.md`

- Title: Stand-up Comedy in Switzerland: A Guide
- Description: A practical guide for English comedians performing in Switzerland: audiences, promoters, and cultural tips from the IN YOUR FACE Comedy team in Zürich.
- Overall: 646 impressions, 6 clicks, position 6.3

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| swiss comedians | bottom of page one, aim higher | 46 | 1 | 6.9 | 1.7 |  |
| swiss stand up comedians | bottom of page one, aim higher | 27 | 0 | 6.6 | 1.6 |  |
| swiss comedian | bottom of page one, aim higher | 10 | 0 | 8.1 | 0.5 |  |
| comedy switzerland | page two, aim for page one | 10 | 0 | 11.6 | 0.2 |  |

### /gratis-zum-mitnehmen/ (gain 2.1)

Source `_posts/2026-09-27-gratis-zum-mitnehmen.md`

- Title: Gratis Comedy Zum Mitnehmen - Free Entry Stand Up Comedy
- Description: It costs money to breathe in Zürich, but it shouldn't cost any to laugh. A free new material night at ROBIN's where Teddy Hall and his funniest friends try out their newest jokes.
- Overall: 212 impressions, 9 clicks, position 6.4
- Words the queries use that the page does not: bring (39), funny (39)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| bring the funny free | bottom of page one, aim higher | 39 | 0 | 7.7 | 2.1 | bring, funny |

### /pulpnonfiction/ (gain 1.1)

Source `_posts/2026-04-11-pulp_non-fiction_storytelling_open_mic_zurich.md`

- Title: Pulp Non-Fiction - Storytelling Open Mic Zürich
- Description: Got a story to tell? Pulp Non-Fiction is a story telling and comedy
- Overall: 122 impressions, 13 clicks, position 8.0

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| pulp non fiction | bottom of page one, aim higher | 17 | 1 | 5.8 | 1.1 |  (name) |

### /digital-daddy-auf-deutsch/ (gain 1.0)

Source `_posts/2027-04-03-digital-daddy-auf-deutsch.md`

- Title: Digital Daddy (auf Deutsch)
- Description: Digital Daddy: das Stand-up-Soloprogramm von Benjamin Delahaye über unsere digitale Abhängigkeit, auf Deutsch. Samstag, 3. April 2027, im ROBIN's Zürich.
- Overall: 124 impressions, 3 clicks, position 8.6

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedian digital | page two, aim for page one | 45 | 0 | 12.7 | 1.0 |  |

### /nerdycomedyshow/ (gain 0.8)

Source `_posts/2026-09-26-the_nerdy_comedy_show_-_english_standup_comedy_in_zurich.md`

- Title: The NERDY COMEDY Show - English Standup Comedy in ZURICH
- Description: The NERDY COMEDY Show is an English standup comedy show about video
- Overall: 372 impressions, 30 clicks, position 8.5

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| nerdy comedy show the | bottom of page one, aim higher | 29 | 0 | 9.4 | 0.8 |  (name) |
| nerdy comedy show | bottom of page one, aim higher | 15 | 1 | 8.0 | 0.0 |  (name) |
| nerdy comedy shows | bottom of page one, aim higher | 11 | 1 | 8.2 | 0.0 |  (name) |

### /mike-casa-schwiizerduetsch/ (gain 0.4)

Source `_posts/2027-01-30-mike-casa-schwiizerduetsch.md`

- Title: Mike Casa uf Schwiizerdütsch
- Description: Mike Casa live im ROBIN's Zürich, diesmal komplett auf Schweizerdeutsch: brandneues Material, Publikumslieblinge und ein Opening Act. Samstag, 30. Januar 2027, Türöffnung 19:00.
- Overall: 93 impressions, 7 clicks, position 9.2

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 15 | 0 | 8.5 | 0.4 |  (name) |

### /filippo-spreafico/ (gain 0.0)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 190 impressions, 19 clicks, position 6.4

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| filippo spreafico | page two, aim for page one | 29 | 1 | 12.8 | 0.0 | filippo, spreafico (name) |

## Comedian pages (meta-only)

15 comedian pages carry opportunities worth 89.6 extra clicks a quarter over 2873 impressions. Their bios are the comedians' own words and are never edited. The one lever is the shared pattern for the title and the meta description (sync-comedians.rb builds the description; the layout and jekyll-seo-tag build the title), so the words below are what a pattern change could add to all of them at once.

- Words the queries use that the pages do not: comedian (53), andrearamirez (16), stand (13), up (13), comedy (13), zurich (13)

| Page | Gain | Top query | Imp | Pos | Name |
|---|---|---|---|---|---|
| /comedians/andrea-ramirez/ | 40.1 | andrea ramirez | 1683 | 10.2 | yes |
| /comedians/teddy-hall/ | 18.5 | teddy hall comedy | 113 | 5.9 | yes |
| /comedians/richard-cunha/ | 5.8 | richard cunha | 105 | 4.6 | yes |
| /comedians/ruben-garcia/ | 5.5 | ruben garcia | 44 | 6.3 | yes |
| /comedians/emir-tonbul/ | 4.7 | tonbul | 26 | 6.0 | yes |
| /comedians/miguel/ | 4.3 | miguel comedian | 26 | 5.8 | yes |
| /comedians/albert-louw/ | 3.3 | albert louw | 91 | 4.3 | yes |
| /comedians/woocash/ | 2.9 | woocash | 142 | 9.1 | yes |
| /comedians/vasilis-theof/ | 0.9 | theof | 16 | 6.9 | yes |
| /comedians/mike-casa/ | 0.9 | mike casa comedy | 30 | 9.5 | yes |
| /comedians/laugh-at-domenico/ | 0.7 | stand up comedy zürich | 13 | 7.8 |  |
| /comedians/chris-zsold/ | 0.7 | zsold | 12 | 6.5 | yes |
| /comedians/coopernik/ | 0.6 | nik cooper | 11 | 7.0 | yes |
| /comedians/martinadoescomedy/ | 0.6 | martina comedian | 27 | 14.5 | yes |
| /comedians/sussmancomedy/ | 0.0 | joshua sussman | 14 | 6.6 | yes |

## Movers since last week

| Query | Page | Imp | Was | Now |
|---|---|---|---|---|
| zurich comedy club | / | 31 | 13.5 | 16.3 |
| comedy show zürich | / | 45 | 5.6 | 8.1 |
| comedy zürich | /calendar/ | 21 | 17.4 | 19.6 |

