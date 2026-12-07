# Search Console loop: week of 2026-12-07

Snapshot window 2026-11-07 to 2026-12-04 (28 days of final data, 233 query and page pairs with 3 or more impressions over 79 pages) drives the trend, the movers and the experiment verdicts. Discovery window 2026-09-06 to 2026-12-04 (90 days, 456 pairs) drives the opportunities and page briefs, because small queries only show over a longer run. Generated 2026-12-07T09:40:03.041Z. How to read this and how to log a change: `seo/README.md`.

## Trend

| Window ends | Clicks | Impressions | CTR | Avg position | Pages seen |
|---|---|---|---|---|---|
| 2026-11-01 | 588 | 13002 | 4.5% | 6.9 | 72 |
| 2026-11-04 | 587 | 12969 | 4.5% | 6.8 | 73 |
| 2026-11-06 | 585 | 12933 | 4.5% | 6.9 | 73 |
| 2026-11-10 | 562 | 12720 | 4.4% | 6.9 | 75 |
| 2026-11-12 | 566 | 12809 | 4.4% | 7.0 | 74 |
| 2026-11-13 | 567 | 12784 | 4.4% | 6.9 | 74 |
| 2026-11-20 | 570 | 12276 | 4.6% | 6.8 | 73 |
| 2026-11-26 | 540 | 11981 | 4.5% | 7.0 | 76 |
| 2026-11-27 | 534 | 11897 | 4.5% | 7.0 | 76 |
| 2026-12-04 | 509 | 11636 | 4.4% | 7.9 | 79 |

Devices this window: mobile 7301 impressions at position 7.3; desktop 2943 impressions at position 9.2; tablet 68 impressions at position 6.5.

## Experiments

| Id | Page | Changed | Days | Verdict | Reading |
|---|---|---|---|---|---|
| exp-2026-09-18-1 | / | 2026-09-18 | 77 | improved | position -0.8, clicks 25 to 48 on 8 judged queries |
| exp-2026-09-18-2 | /comedybrew/ | 2026-09-18 | 77 | flat | position +0.4, clicks 2 to 0 on 2 judged queries |
| exp-2026-09-18-3 | /switzerland/ | 2026-09-18 | 77 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-4 | /comedians/teddy-hall/ | 2026-09-18 | 77 | improved | position -1.2, clicks 6 to 7 on 2 judged queries |
| exp-2026-09-18-5 | /comedians/martinadoescomedy/ | 2026-09-18 | 77 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-09-18-6 | /calendar/ | 2026-09-18 | 77 | no data | fewer than 10 impressions on the target queries in one of the windows |
| exp-2026-11-14-1 | /comedybrew/ | 2026-11-14 | 20 | too early | 20 of 28 days of final data since the change |
| exp-2026-11-14-2 | /comedybrew/ | 2026-11-14 | 20 | too early | 20 of 28 days of final data since the change |
| exp-2026-11-14-3 | /calendar/ | 2026-11-14 | 20 | too early | 20 of 28 days of final data since the change |

### exp-2026-09-18-1: Home title now 'Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic', description names the club, Switzerland, the Thursday open mic; an intro paragraph under the hero heading links 'Thursday open mic' to /comedybrew/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| stand up comedy zürich | 233 | 7 | 3.9 | 250 | 8 | 6.2 |
| stand up comedy zurich | 178 | 15 | 6.1 | 198 | 18 | 5.4 |
| comedy zurich | 110 | 1 | 7.1 | 81 | 5 | 7.2 |
| comedy zürich | 120 | 1 | 14.0 | 74 | 5 | 7.0 |
| comedy club zurich | 39 | 0 | 7.9 | 66 | 7 | 5.6 |
| comedy club zürich | 18 | 1 | 7.5 | 77 | 4 | 9.0 |
| stand up comedy schweiz | 47 | 0 | 8.8 | 32 | 0 | 7.6 |
| stand up comedy | 108 | 0 | 6.3 | 128 | 1 | 5.5 |

### exp-2026-09-18-2: Title now 'Comedy Brew • English Stand-Up Open Mic in Zürich • Every Thursday'; description states Thursday and doors 19:30; 'The essentials' facts list and 'What's a comedy open mic?' moved to the top of the body; later the same day: hook paragraph first, then the flyer, then the essentials with the ticket line pointing at the Get Tickets button above (Harry)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 63 | 1 | 13.6 | 36 | 0 | 13.6 |
| open mic zurich | 11 | 1 | 9.8 | 0 | 0 | n/a |
| open mic comedy zürich | 13 | 1 | 9.1 | 11 | 0 | 11.5 |
| open mic comedy | 7 | 0 | 4.1 | 0 | 0 | n/a |
| comedy open mic zurich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-3: New section 'Swiss comedians on our stages' listing the comedians from Switzerland with a profile (front matter swiss_comedians), linking to their pages and to /comedians/

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| swiss comedians | 7 | 0 | 8.6 | 25 | 0 | 6.6 |
| swiss stand up comedians | 0 | 0 | n/a | 16 | 0 | 6.6 |
| swiss comedian | 0 | 0 | n/a | 5 | 0 | 10.0 |

### exp-2026-09-18-4: Comedian title pattern '<Name>, Stand-up Comedian \| IN YOUR FACE Comedy Zürich' (head.liquid) and meta description prefix 'Comedian on IN YOUR FACE Comedy stages in Zürich.' (sync-comedians.rb); applies to all 64 profiles, bios untouched

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| teddy hall comedy | 29 | 2 | 5.8 | 49 | 1 | 6.5 |
| teddy hall | 133 | 4 | 8.6 | 107 | 6 | 7.0 |
| teddy hall comedian | 0 | 0 | n/a | 22 | 0 | 6.0 |

### exp-2026-09-18-5: Same comedian title pattern and description prefix as exp-2026-09-18-4 (second representative page)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| martina comedian | 2 | 0 | 7.5 | 3 | 0 | 6.7 |
| martina in switzerland | 0 | 0 | n/a | 0 | 0 | n/a |
| martina komikerin | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-09-18-6: Calendar title now 'Comedy Zürich 2026: Calendar of English Stand-up Shows' (was 'Comedy in Zürich Tonight & This Week', a niche the home page already wins), description rewritten for dated searches with a German phrase, one German intro line added; month headings unchanged

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy zürich 2026 | 3 | 0 | 9.0 | 30 | 0 | 8.3 |
| comedy shows 2026 | 4 | 0 | 6.5 | 0 | 0 | n/a |
| comedy 2026 | 3 | 0 | 12.7 | 0 | 0 | n/a |
| comedy september 2026 | 2 | 0 | 8.5 | 0 | 0 | n/a |
| comedy schweiz 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy veranstaltungen 2026 | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy auftritte 2026 | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-1: Title now 'Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday' (Open Mic Zürich in the first 30 characters; Comedy Brew stays first because the show name is the text before the first separator; on 15 November the colon joined that rule everywhere, flyers, h1, /go/ and the Google post included, see _includes/title-parts.liquid)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| open mic zürich | 56 | 0 | 14.5 | 36 | 0 | 13.6 |
| open mic zurich | 3 | 1 | 4.3 | 0 | 0 | n/a |
| open mic comedy zürich | 10 | 0 | 11.7 | 11 | 0 | 11.5 |
| open mic comedy zurich | 0 | 0 | n/a | 0 | 0 | n/a |
| comedy open mic zürich | 0 | 0 | n/a | 0 | 0 | n/a |

### exp-2026-11-14-2: The page names the venue in full: 'ROBIN's Bar & Coffee' in the meta description, the essentials line and the 'What about' heading (was ROBIN's)

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| robins bar | 32 | 1 | 8.7 | 71 | 1 | 8.2 |
| robin's bar & coffee | 10 | 0 | 7.6 | 18 | 0 | 8.6 |
| robins bar and coffee | 9 | 0 | 7.8 | 0 | 0 | n/a |
| robins | 0 | 0 | n/a | 0 | 0 | n/a |
| robins zurich | 17 | 0 | 7.8 | 13 | 0 | 13.3 |
| robins zürich | 26 | 1 | 8.1 | 24 | 0 | 7.3 |
| robins coffee | 8 | 0 | 11.0 | 10 | 0 | 8.2 |
| robins coffee zurich | 2 | 0 | 9.5 | 10 | 1 | 5.9 |
| robins bar zurich | 11 | 0 | 9.5 | 8 | 0 | 7.1 |

### exp-2026-11-14-3: Calendar title now 'Comedy Shows Zürich 2026: English Comedy Nights and Tickets' and the description leads with 'Every comedy show in Zürich', naming comedy nights, open mics and one-off shows; the home page keeps 'stand-up comedy Zürich' and 'comedy club' so the two pages stop sharing the shows and nights queries

| Query | Before imp | Before clicks | Before pos | Now imp | Now clicks | Now pos |
|---|---|---|---|---|---|---|
| comedy shows zürich | 38 | 1 | 10.2 | 14 | 0 | 13.6 |
| comedy shows zurich | 37 | 2 | 6.5 | 0 | 0 | n/a |
| comedy show zürich | 124 | 0 | 10.3 | 27 | 0 | 12.1 |
| comedy show zurich | 47 | 2 | 6.5 | 6 | 0 | 8.7 |
| comedy night zürich | 62 | 0 | 10.0 | 8 | 0 | 11.3 |
| comedy night zurich | 7 | 0 | 7.4 | 0 | 0 | n/a |
| comedy zürich 2026 | 43 | 0 | 6.8 | 30 | 0 | 8.3 |
| comedy shows | 24 | 0 | 10.9 | 12 | 0 | 13.1 |

## Your click curve

Share of impressions that become clicks at each position, from this window's non-brand queries where the site has enough data (marked site), else a conservative default. The gains below are priced against it.

| Position | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CTR | 28.0%* | 15.1% | 12.0% | 4.6% | 7.8% | 2.3% | 2.8% | 2.2% | 1.7% | 0.7% | 1.2% | 1.4%* | 1.4% | 1.1%* | 1.0%* | 0.9%* | 0.8%* | 0.7%* | 0.6%* | 0.3% |

\* default, fewer than 150 impressions at that position.

## Opportunities, priced in extra clicks per 90 days

Every non-brand query with 10 or more impressions, scored: page-two queries priced at reaching position 8, bottom-of-page-one queries at climbing three places, well-ranked queries with under half the typical CTR at reaching that CTR. "Missing" lists the query's words absent from the page's title, description and body (comedian pages: title and description only). "Name" marks queries that are mostly a comedian's or show's name; those compete with the person's own profiles.

| Gain | Kind | Query | Page | Imp | Clicks | Pos | Missing | Name |
|---|---|---|---|---|---|---|---|---|
| 47.4 | bottom of page one, aim higher | stand up comedy | / | 438 | 5 | 5.6 |  |  |
| 43.1 | bottom of page one, aim higher | andrea ramirez | /comedians/andrea-ramirez/ | 1769 | 7 | 10.2 |  | yes |
| 19.0 | bottom of page one, aim higher | comedy show zürich | / | 184 | 3 | 5.9 |  |  |
| 16.3 | bottom of page one, aim higher | stand up comedy schweiz | / | 136 | 0 | 6.5 | schweiz |  |
| 13.4 | bottom of page one, aim higher | comedy zürich | / | 300 | 10 | 8.0 |  |  |
| 13.3 | bottom of page one, aim higher | mike casa | /mike-casa/ | 171 | 0 | 7.9 | mike, casa | yes |
| 12.9 | bottom of page one, aim higher | woocash | /comedians/woocash/ | 178 | 1 | 7.6 |  | yes |
| 12.8 | bottom of page one, aim higher | teddy hall | /comedians/teddy-hall/ | 305 | 11 | 7.7 |  | yes |
| 12.6 | bottom of page one, aim higher | stand up comedy zürich | /calendar/ | 200 | 3 | 8.4 |  |  |
| 8.9 | bottom of page one, aim higher | robins bar | /comedybrew/ | 152 | 3 | 8.1 |  |  |
| 8.2 | bottom of page one, aim higher | standup comedy | / | 77 | 1 | 5.6 | standup |  |
| 7.8 | bottom of page one, aim higher | comedy club zurich | / | 199 | 16 | 6.5 |  |  |
| 7.6 | bottom of page one, aim higher | comedy shows zurich | / | 253 | 4 | 6.6 |  |  |
| 7.1 | bottom of page one, aim higher | teddy hall comedy | /comedians/teddy-hall/ | 118 | 7 | 5.9 |  | yes |
| 6.6 | bottom of page one, aim higher | comedy club zürich | / | 187 | 8 | 7.8 |  |  |
| 5.7 | bottom of page one, aim higher | stand up | / | 48 | 0 | 5.7 |  |  |
| 5.6 | bottom of page one, aim higher | ruben garcia | /comedians/ruben-garcia/ | 47 | 0 | 6.3 |  | yes |
| 5.2 | bottom of page one, aim higher | teddy hall comedian | /comedians/teddy-hall/ | 52 | 1 | 5.9 | comedian | yes |
| 5.1 | bottom of page one, aim higher | comedians | /comedians/ | 43 | 0 | 5.5 |  | yes |
| 5.1 | ranks well, few clicks: the listing text | richard cunha | /comedians/richard-cunha/ | 111 | 0 | 4.5 |  | yes |
| 4.3 | bottom of page one, aim higher | comedy show zurich | / | 158 | 3 | 7.3 |  |  |
| 4.2 | bottom of page one, aim higher | comedy zürich 2026 | /calendar/ | 113 | 1 | 6.8 |  |  |
| 3.8 | bottom of page one, aim higher | comedy show | / | 83 | 0 | 6.7 |  |  |
| 3.7 | bottom of page one, aim higher | comedy | / | 207 | 1 | 9.2 |  |  |
| 3.7 | ranks well, few clicks: the listing text | coopernik | /comedians/coopernik/ | 31 | 0 | 2.9 | coopernik |  |

### Two pages share one query

- stand up comedy zürich: 2 pages share this query: / (735 @ 4.4), /calendar/ (200 @ 8.4)
- comedy zürich: 2 pages share this query: / (300 @ 8.0), /calendar/ (176 @ 10.8)
- comedy zurich: 2 pages share this query: / (268 @ 7.0), /calendar/ (58 @ 8.9)
- comedy shows zurich: 2 pages share this query: / (253 @ 6.6), /calendar/ (56 @ 7.4)
- comedy: 2 pages share this query: / (207 @ 9.2), /calendar/ (48 @ 10.3)
- standup comedy zürich: 2 pages share this query: / (190 @ 4.6), /calendar/ (52 @ 9.5)
- comedy show zürich: 2 pages share this query: / (184 @ 5.9), /calendar/ (170 @ 10.6)
- mike casa: 2 pages share this query: /mike-casa/ (171 @ 7.9), /comedians/mike-casa/ (45 @ 9.8)
- comedy show zurich: 2 pages share this query: / (158 @ 7.3), /calendar/ (67 @ 6.9)
- open mic zürich: 2 pages share this query: /comedybrew/ (158 @ 12.9), / (76 @ 8.9)
- english comedy zurich: 2 pages share this query: / (132 @ 2.8), /calendar/ (59 @ 8.5)
- comedy show: 2 pages share this query: /calendar/ (107 @ 10.1), / (83 @ 6.7)
- mike casa comedy: 2 pages share this query: /mike-casa/ (95 @ 8.8), /comedians/mike-casa/ (25 @ 10.7)
- stand-up comedy zürich: 2 pages share this query: / (81 @ 3.8), /calendar/ (26 @ 8.2)
- comedy night zürich: 2 pages share this query: /calendar/ (80 @ 10.1), / (56 @ 5.0)
- open mic comedy zürich: 2 pages share this query: / (70 @ 6.9), /comedybrew/ (29 @ 10.7)
- stand-up comedy zürich english: 2 pages share this query: / (67 @ 2.5), /calendar/ (23 @ 10.3)
- comedy shows zürich: 2 pages share this query: /calendar/ (64 @ 10.9), / (57 @ 10.5)
- stand up comedian: 2 pages share this query: / (50 @ 11.0), /comedians/ (14 @ 5.3)
- english comedy: 2 pages share this query: / (48 @ 14.2), /calendar/ (16 @ 12.4)
- stand up zürich: 2 pages share this query: / (47 @ 5.6), /calendar/ (25 @ 9.0)
- comedy shows: 2 pages share this query: / (45 @ 14.9), /calendar/ (45 @ 10.5)
- comedians: 2 pages share this query: /comedians/ (43 @ 5.5), / (24 @ 8.7)
- comedy night zurich: 2 pages share this query: / (39 @ 7.5), /calendar/ (9 @ 7.7)
- comedy night: 2 pages share this query: / (34 @ 6.9), /calendar/ (32 @ 8.3)
- comedy brew: 2 pages share this query: /comedybrew/ (34 @ 1.1), / (32 @ 4.3)
- english stand up comedy: 2 pages share this query: / (33 @ 4.8), /calendar/ (16 @ 9.4)
- english comedy night: 2 pages share this query: / (29 @ 5.6), /calendar/ (12 @ 12.8)
- comedian zurich: 2 pages share this query: / (25 @ 8.7), /comedians/ (11 @ 7.3)
- open mic: 2 pages share this query: /comedybrew/ (25 @ 27.5), / (19 @ 17.6)
- swiss stand up comedians: 2 pages share this query: /switzerland/ (25 @ 6.4), / (8 @ 25.3)
- zürich comedy: 2 pages share this query: /calendar/ (20 @ 11.1), / (19 @ 3.8)
- stand up comedy zurich english: 2 pages share this query: / (19 @ 2.2), /calendar/ (7 @ 9.6)
- comedy in zürich: 2 pages share this query: / (18 @ 5.8), /calendar/ (7 @ 10.3)
- zürich comedy show: 2 pages share this query: / (18 @ 6.3), /calendar/ (14 @ 9.9)
- comedian zürich: 2 pages share this query: / (17 @ 11.5), /calendar/ (14 @ 11.1)
- comedy brew zurich: 2 pages share this query: /comedybrew/ (14 @ 15.4), / (13 @ 15.8)
- stand up comedians: 2 pages share this query: / (13 @ 4.2), /comedians/ (9 @ 7.2)
- comedy switzerland: 3 pages share this query: / (12 @ 36.4), /calendar/ (11 @ 42.2), /switzerland/ (11 @ 11.6)
- english comedy geneva: 2 pages share this query: / (11 @ 46.6), /calendar/ (9 @ 31.6)

## Page briefs

Pages ordered by total gain. Each brief shows what the page says now and which words its queries use that the page does not. For pages marked meta-only the body is off limits; see the comedian section.

### / (gain 192.3)

Source `index.html`

- Title: Stand-up Comedy Zürich: English Comedy Club, Shows & Open Mic
- Description: IN YOUR FACE Comedy: the English comedy club in Zürich, Switzerland. Weekly stand-up shows and a Thursday open mic at ROBIN's near Central. No Swiss German needed.
- Overall: 1 impressions, 0 clicks, position 4.0
- Words the queries use that the page does not: schweiz (361), comedian (166), night (158), standup (112), jimmy (28), carr (28), today (24), victor (24)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy | bottom of page one, aim higher | 438 | 5 | 5.6 | 47.4 |  |
| comedy show zürich | bottom of page one, aim higher | 184 | 3 | 5.9 | 19.0 |  |
| stand up comedy schweiz | bottom of page one, aim higher | 136 | 0 | 6.5 | 16.3 | schweiz |
| comedy zürich | bottom of page one, aim higher | 300 | 10 | 8.0 | 13.4 |  |
| standup comedy | bottom of page one, aim higher | 77 | 1 | 5.6 | 8.2 | standup |
| comedy club zurich | bottom of page one, aim higher | 199 | 16 | 6.5 | 7.8 |  |
| comedy shows zurich | bottom of page one, aim higher | 253 | 4 | 6.6 | 7.6 |  |
| comedy club zürich | bottom of page one, aim higher | 187 | 8 | 7.8 | 6.6 |  |
| stand up | bottom of page one, aim higher | 48 | 0 | 5.7 | 5.7 |  |
| comedy show zurich | bottom of page one, aim higher | 158 | 3 | 7.3 | 4.3 |  |
| comedy show | bottom of page one, aim higher | 83 | 0 | 6.7 | 3.8 |  |
| comedy | bottom of page one, aim higher | 207 | 1 | 9.2 | 3.7 |  |

### /calendar/ (gain 39.1)

Source `pages/1_calendar.md`

- Title: Comedy Shows Zürich 2026: English Comedy Nights and Tickets
- Description: Every comedy show in Zürich from IN YOUR FACE, month by month through 2026: English comedy nights, open mics and one-off shows with dates, venues and ticket links. Comedy Veranstaltungen in Zürich auf Englisch. Updated weekly.
- Overall: 6055 impressions, 123 clicks, position 8.1
- Words the queries use that the page does not: standup (52), schweiz (13), comedyshow (11)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| stand up comedy zürich | bottom of page one, aim higher | 200 | 3 | 8.4 | 12.6 |  |
| comedy zürich 2026 | bottom of page one, aim higher | 113 | 1 | 6.8 | 4.2 |  |
| comedy show zürich | bottom of page one, aim higher | 170 | 0 | 10.6 | 3.7 |  |
| comedy show | bottom of page one, aim higher | 107 | 0 | 10.1 | 3.0 |  |
| comedy 2026 | bottom of page one, aim higher | 24 | 0 | 6.3 | 2.9 |  |
| comedy night zürich | bottom of page one, aim higher | 80 | 0 | 10.1 | 2.3 |  |
| stand-up comedy zürich | bottom of page one, aim higher | 26 | 0 | 8.2 | 2.0 |  |
| comedy night | bottom of page one, aim higher | 32 | 1 | 8.3 | 1.5 |  |
| comedy | bottom of page one, aim higher | 48 | 0 | 10.3 | 1.4 |  |
| comedy shows | bottom of page one, aim higher | 45 | 0 | 10.5 | 1.0 |  |
| stand up comedy zurich | bottom of page one, aim higher | 29 | 0 | 10.5 | 0.6 |  |
| zürich comedy | page two, aim for page one | 20 | 0 | 11.1 | 0.4 |  |

### /comedybrew/ (gain 20.0)

Source `_posts/2024-01-18-comedybrew.md`

- Title: Comedy Brew: Open Mic Zürich, English Stand-Up Every Thursday
- Description: Zürich's weekly English comedy open mic at ROBIN's Bar & Coffee near Central. Every Thursday, doors 19:30. Ten comedians, new jokes, first-timers, in English.
- Overall: 2582 impressions, 212 clicks, position 8.6

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| robins bar | bottom of page one, aim higher | 152 | 3 | 8.1 | 8.9 |  |
| robin's bar & coffee | bottom of page one, aim higher | 59 | 1 | 8.2 | 3.6 |  |
| robins | bottom of page one, aim higher | 12 | 0 | 5.8 | 1.4 |  |
| robins bar and coffee | bottom of page one, aim higher | 31 | 0 | 7.0 | 1.4 |  |
| robins coffee zurich | bottom of page one, aim higher | 28 | 1 | 8.0 | 1.2 |  |
| robins zurich | bottom of page one, aim higher | 38 | 0 | 9.7 | 1.1 |  |
| robins bar zurich | bottom of page one, aim higher | 30 | 0 | 8.9 | 0.7 |  |
| robins coffee | bottom of page one, aim higher | 30 | 0 | 8.6 | 0.7 |  |
| stand up comedy | page two, aim for page one | 27 | 0 | 12.5 | 0.6 |  |
| robins zürich | bottom of page one, aim higher | 54 | 2 | 7.3 | 0.5 |  |
| open mic zürich | page two, aim for page one | 158 | 4 | 12.9 | 0.0 |  |
| open mic comedy zürich | bottom of page one, aim higher | 29 | 3 | 10.7 | 0.0 |  |

### /mike-casa/ (gain 16.1)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 980 impressions, 23 clicks, position 6.9
- Words the queries use that the page does not: mikecasa (14)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 171 | 0 | 7.9 | 13.3 | mike, casa (name) |
| mike casa comedy | bottom of page one, aim higher | 95 | 1 | 8.8 | 1.2 | mike, casa, comedy (name) |
| mikecasa | bottom of page one, aim higher | 14 | 0 | 7.9 | 1.1 | mikecasa |
| mike casa show | bottom of page one, aim higher | 20 | 0 | 9.1 | 0.5 | mike, casa, show (name) |

### /comedians/ (gain 5.9)

Source `pages/2_comedians.md`

- Title: IN YOUR FACE Comedians - Stand-Up Performers in Zürich
- Description: Meet the stand-up comedians who perform at IN YOUR FACE Comedy in Zürich. Bios, photos, and links to their socials.
- Overall: 903 impressions, 12 clicks, position 6.5

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedians | bottom of page one, aim higher | 43 | 0 | 5.5 | 5.1 |  (name) |
| comedian zurich | bottom of page one, aim higher | 11 | 0 | 7.3 | 0.5 |  |
| fabian volkart | bottom of page one, aim higher | 13 | 0 | 9.2 | 0.3 | fabian, volkart (name) |

### /switzerland/ (gain 5.0)

Source `pages/6_switzerland.md`

- Title: Stand-up Comedy in Switzerland: A Guide
- Description: A practical guide for English comedians performing in Switzerland: audiences, promoters, and cultural tips from the IN YOUR FACE Comedy team in Zürich.
- Overall: 622 impressions, 7 clicks, position 5.8

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| swiss stand up comedians | bottom of page one, aim higher | 25 | 0 | 6.4 | 3.0 |  |
| swiss comedians | bottom of page one, aim higher | 43 | 1 | 6.9 | 1.0 |  |
| swiss comedian | bottom of page one, aim higher | 10 | 0 | 8.1 | 0.8 |  |
| comedy switzerland | page two, aim for page one | 11 | 0 | 11.6 | 0.2 |  |

### /gratis-zum-mitnehmen/ (gain 3.0)

Source `_posts/2026-09-27-gratis-zum-mitnehmen.md`

- Title: Gratis Comedy Zum Mitnehmen - Free Entry Stand Up Comedy
- Description: It costs money to breathe in Zürich, but it shouldn't cost any to laugh. A free new material night at ROBIN's where Teddy Hall and his funniest friends try out their newest jokes.
- Overall: 231 impressions, 9 clicks, position 6.2
- Words the queries use that the page does not: bring (39), funny (39)

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| bring the funny free | bottom of page one, aim higher | 39 | 0 | 7.7 | 3.0 | bring, funny |

### /mike-casa-schwiizerduetsch/ (gain 1.2)

Source `_posts/2027-01-30-mike-casa-schwiizerduetsch.md`

- Title: Mike Casa uf Schwiizerdütsch
- Description: Mike Casa live im ROBIN's Zürich, diesmal komplett auf Schweizerdeutsch: brandneues Material, Publikumslieblinge und ein Opening Act. Samstag, 30. Januar 2027, Türöffnung 19:00.
- Overall: 69 impressions, 6 clicks, position 6.3

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| mike casa | bottom of page one, aim higher | 10 | 0 | 6.3 | 1.2 |  (name) |

### /pulpnonfiction/ (gain 0.9)

Source `_posts/2026-04-11-pulp_non-fiction_storytelling_open_mic_zurich.md`

- Title: Pulp Non-Fiction - Storytelling Open Mic Zürich
- Description: Got a story to tell? Pulp Non-Fiction is a story telling and comedy
- Overall: 114 impressions, 13 clicks, position 8.6

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| pulp non fiction | bottom of page one, aim higher | 16 | 1 | 6.0 | 0.9 |  (name) |

### /digital-daddy-auf-deutsch/ (gain 0.7)

Source `_posts/2027-04-03-digital-daddy-auf-deutsch.md`

- Title: Digital Daddy (auf Deutsch)
- Description: Digital Daddy: das Stand-up-Soloprogramm von Benjamin Delahaye über unsere digitale Abhängigkeit, auf Deutsch. Samstag, 3. April 2027, im ROBIN's Zürich.
- Overall: 87 impressions, 3 clicks, position 8.1

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| comedian digital | page two, aim for page one | 34 | 0 | 12.9 | 0.7 |  |

### /nerdycomedyshow/ (gain 0.7)

Source `_posts/2026-09-26-the_nerdy_comedy_show_-_english_standup_comedy_in_zurich.md`

- Title: The NERDY COMEDY Show - English Standup Comedy in ZURICH
- Description: The NERDY COMEDY Show is an English standup comedy show about video
- Overall: 346 impressions, 30 clicks, position 7.6

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| nerdy comedy show the | bottom of page one, aim higher | 29 | 0 | 9.4 | 0.7 |  (name) |
| nerdy comedy show | bottom of page one, aim higher | 14 | 1 | 8.5 | 0.0 |  (name) |
| nerdy comedy shows | bottom of page one, aim higher | 10 | 1 | 8.8 | 0.0 |  (name) |

### /filippo-spreafico/ (gain 0.0)

Source: _not found_ (redirect, old URL or generated page)
- Overall: 247 impressions, 23 clicks, position 6.8

| Query | Kind | Imp | Clicks | Pos | Gain | Missing |
|---|---|---|---|---|---|---|
| filippo spreafico | page two, aim for page one | 38 | 1 | 13.1 | 0.0 | filippo, spreafico (name) |

## Comedian pages (meta-only)

15 comedian pages carry opportunities worth 114.0 extra clicks a quarter over 3049 impressions. Their bios are the comedians' own words and are never edited. The one lever is the shared pattern for the title and the meta description (sync-comedians.rb builds the description; the layout and jekyll-seo-tag build the title), so the words below are what a pattern change could add to all of them at once.

- Words the queries use that the pages do not: comedian (52), coopernik (31), andrearamirez (16), stand (13), up (13), comedy (13), zurich (13)

| Page | Gain | Top query | Imp | Pos | Name |
|---|---|---|---|---|---|
| /comedians/andrea-ramirez/ | 44.6 | andrea ramirez | 1769 | 10.2 | yes |
| /comedians/teddy-hall/ | 25.1 | teddy hall | 305 | 7.7 | yes |
| /comedians/woocash/ | 12.9 | woocash | 178 | 7.6 | yes |
| /comedians/ruben-garcia/ | 5.6 | ruben garcia | 47 | 6.3 | yes |
| /comedians/richard-cunha/ | 5.1 | richard cunha | 111 | 4.5 | yes |
| /comedians/coopernik/ | 4.9 | coopernik | 31 | 2.9 |  |
| /comedians/miguel/ | 4.4 | miguel comedian | 22 | 6.0 | yes |
| /comedians/emir-tonbul/ | 4.0 | tonbul | 29 | 5.9 | yes |
| /comedians/albert-louw/ | 2.4 | albert louw | 95 | 4.1 | yes |
| /comedians/martinadoescomedy/ | 1.7 | martina comedian | 22 | 8.0 | yes |
| /comedians/laugh-at-domenico/ | 1.0 | stand up comedy zürich | 13 | 7.8 |  |
| /comedians/vasilis-theof/ | 0.9 | theof | 12 | 7.7 | yes |
| /comedians/mike-casa/ | 0.8 | mike casa comedy | 25 | 10.7 | yes |
| /comedians/chris-zsold/ | 0.5 | zsold | 10 | 7.3 | yes |
| /comedians/sussmancomedy/ | 0.0 | joshua sussman | 11 | 6.7 | yes |

## Movers since last week

| Query | Page | Imp | Was | Now |
|---|---|---|---|---|
| comedy shows zürich | / | 21 | 4.5 | 20.5 |
| comedy show schweiz | / | 24 | 14.3 | 18.3 |

