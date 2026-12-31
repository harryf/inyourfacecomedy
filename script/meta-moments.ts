// The moment scheduler (plan: meta-ads/moments-plan.md). Moment ad sets in the Comedy Brew
// campaign, cold and warm, hold the bank's moment ads (meta-ads/bank/*.yml, a `moment:` block).
// Every run puts Meta in the state that is right for this moment, so one daily cron line covers
// the week and a missed run is caught by the next:
//
//   Saturday to Monday before a show   the planner ad sets (persistent, daily budget) run, until Monday 23:59
//   Wednesday                          "cold-tomorrow <show>" and the warm one run, 00:00 to 23:59
//   Thursday (show day)                "cold-tonight <show>" and the warm one run, 00:00 to 18:00
//   any other time                     nothing of the above; the evergreen Cold and Warm keep running
//
// The tomorrow and tonight ad sets are made fresh for every show, as soon as it is within six
// days (the Friday before): lifetime budget, start and end written on Meta, their ads reviewed
// days ahead. Meta starts and stops them by itself and paces the whole budget into the window, so
// a sleeping Mac costs nothing but the weather pick. Inside each ad set one condition picks the
// ad: long weekend (the Friday after the show is a Zürich holiday), wet (MeteoSwiss forecast for
// show day, read fresh on every run), or any; the others are paused. A run that does not happen
// leaves the last pick, never a wrong line. Budgets: meta-ads/config.yml `moments:` (envelope,
// Cold share, split by moment, boosts), the evergreen Cold and Warm daily budgets included. The
// old carousel is never touched. Sold out: on the show day and the two days before, Eventfrog is
// asked for seats and tickets (read only); a full night pauses its tomorrow and tonight sets, a
// freed seat brings them back, a failed read changes nothing (moments-lib.ts, "sold out").
//
//   bun script/meta-moments.ts --setup --validate   # Meta checks the planner ad sets, nothing written
//   bun script/meta-moments.ts --setup              # create the planner ad sets (paused) and their ads
//   bun script/meta-moments.ts --dry-run            # what this moment needs, nothing written
//   bun script/meta-moments.ts --dry-run --validate # the same, and Meta checks the week's ad set bodies (validate_only)
//   bun script/meta-moments.ts                      # make Meta match (the daily cron run)
//   bun script/meta-moments.ts --dry-run --at 2026-10-08T08:00:00+02:00   # pretend it is then
//   bun script/meta-moments.ts --refresh --only W18 --dry-run   # a moment ad whose text or picture changed: what would move
//   bun script/meta-moments.ts --refresh --only W18 --validate  # Meta checks the new creative, nothing written
//   bun script/meta-moments.ts --refresh --only W18             # new creative; the ads that can still run move onto it
//   bun script/meta-moments.ts --ahead 2026-12-03,2026-12-10 --dry-run [--validate]   # the sets those shows would get now
//   bun script/meta-moments.ts --ahead 2026-12-03,2026-12-10   # make them now, weeks early, so Meta reviews the ads; the daily run takes over in their week
//
// Writes script/meta-out/moments-<date>.md (gitignored); ids in meta-ads/creative/bank/moments-state.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { fail, flagBool, flagString, log, parseArgs, warn } from "./lib/email/cli";
import { OUT_DIR, REPO_ROOT, chfToMinor, healthcheck, loadConfig, metaFromEnv, minorToChf, type MetaConfig } from "./lib/meta-api";
import { CREATIVE_DIR, adName, creativeSpec, imageFiles, loadBank, patient, uploadImage, writeBoard, type Bank, type Concept } from "./meta-bank";
import { eventfrogFromEnv } from "./lib/eventfrog-api";
import { SOLD_OUT_CHECK_DAYS, AUDIENCES, PERSISTENT_PHASES, WINDOWED_PHASES, adsetKey, budgetPlan, cityEventFor, csvRows, holidaysFromApi, inSeason, isLongWeekend, runsFor, migrateState, aheadShows, nextShow, openWindow, orphanWindows, pickWhen, seatsFrom, soldOutCheckDue, soldOutVerdict, wetVerdict, windowStatusFor, windowAdsetName, windowBudgetChf, windowFor, windowStart, windowsFor, zurichHolidays, zurichParts, type Audience, type CityEvent, type MomentPhase, type MomentsConfig, type MomentsState, type Seats, type SoldOut, type WeatherVerdict, type WindowSet } from "./lib/moments-lib";

const USAGE = `usage: bun script/meta-moments.ts [--setup [--validate]] [--dry-run [--validate]] [--at ISO] | --refresh --only IDS [--dry-run | --validate] | --ahead DATES [--dry-run [--validate]]`;
const STATE_FILE = join(CREATIVE_DIR, "moments-state.json");   // gitignored with the rest of creative/
const HC = "META_MOMENTS_HEALTHCHECKS_URL";
const COPY_FIELDS = "targeting,optimization_goal,billing_event,bid_strategy,destination_type,attribution_spec,promoted_object";

// The state file (shape and migration: moments-lib.ts MomentsState). Read migrated in memory;
// a real run saves it.
export function readMomentsState(file = STATE_FILE): MomentsState {
  let s: MomentsState;
  try { s = JSON.parse(readFileSync(file, "utf8")); } catch { s = { adsets: {}, ads: {} }; }
  migrateState(s);
  return s;
}
function saveState(s: MomentsState) { writeFileSync(STATE_FILE, JSON.stringify(s, null, 2) + "\n"); }

// meta-ads/city-events.yml (committed): the nights the city empties the room. Missing file: none.
const CITY_EVENTS_FILE = join(REPO_ROOT, "meta-ads", "city-events.yml");
export function loadCityEvents(file = CITY_EVENTS_FILE): CityEvent[] {
  if (!existsSync(file)) return [];
  const rows = Bun.YAML.parse(readFileSync(file, "utf8")) as CityEvent[] | null;
  for (const e of rows || []) if (!e.name || typeof e.factor !== "number" || (!e.rule && !e.dates)) fail(`meta-ads/city-events.yml: every event needs name, factor and a rule or dates (got ${JSON.stringify(e)})`);
  return rows || [];
}
function cityLine(show: string, city: CityEvent | null): string {
  return city?.sold_out ? `Sold out on ${show}: ${city.name}. The tomorrow and tonight ad sets stay paused.` : city ? `City event on ${show}: ${city.name}. Moment budgets times ${city.factor}.` : `City events: none on ${show}.`;
}

function momentsConfig(config: MetaConfig): MomentsConfig {
  const m = (config as any).moments as MomentsConfig | undefined;
  if (!m) fail("meta-ads/config.yml has no moments: block (see config.example.yml)");
  return m;
}
// Only live lines get ads (a bench line waits for Harry's go); a season line joins only the sets
// of a show inside its season. The planner sets are persistent, so --setup calls this with
// show "all" and puts every live planner line in them, season lines included: the daily run
// then switches a season line on only for a show inside its season (runsFor, pickWhen).
function momentConcepts(bank: Bank, phase: MomentPhase, show?: string): Concept[] {
  return bank.concepts.filter((c) => c.moment?.phase === phase && c.status === "live" && (c.moment.when !== "season" || show === "all" || (!!show && inSeason(c.moment.season, show))));
}

// ---------- setup ----------

async function setup(validate: boolean, dryRun: boolean) {
  const config = loadConfig();
  const act = config.ad_account_id;
  const mc = momentsConfig(config);
  const meta = metaFromEnv(config);
  const state = readMomentsState();
  for (const aud of AUDIENCES) {
    const parentId = config.adsets[aud];
    const parent = await meta.get(parentId, { fields: COPY_FIELDS });
    const bank = loadBank(aud);
    for (const phase of PERSISTENT_PHASES) {
      const key = adsetKey(aud, phase);
      const concepts = momentConcepts(bank, phase, "all");
      if (!concepts.length) { warn(`${key}: no moment concepts in the bank, skipped`); continue; }
      const body: Record<string, unknown> = { name: key, status: "PAUSED", daily_budget: chfToMinor(mc.floor_chf), ...adsetBase(config, parent) };
      if (dryRun) { log(`${key}: would create (targeting of ${aud}) with ${concepts.map((c) => c.id).join(", ")}`); continue; }
      if (validate) {
        // Meta wants a daily-budget ad set scheduled for 24 hours or more, counted from its
        // start_time. The planner sets start the day they are made, so the three-day windows
        // are always days after the start; creation is checked with 25 h.
        const end = new Date(Date.now() + 25 * 3600_000).toISOString();
        const r = await patient(`${key} validate`, () => meta.post(`${act}/adsets`, { ...body, end_time: end, execution_options: ["validate_only"] }));
        log(`${key}: validate_only ${JSON.stringify(r)}`);
        continue;
      }
      let adsetId = state.adsets[key];
      if (!adsetId) {
        const r = await patient(`${key} ad set`, () => meta.post(`${act}/adsets`, body));
        adsetId = String(r.id); state.adsets[key] = adsetId; saveState(state);
        log(`${key}: ad set ${adsetId} created, paused`);
      } else log(`${key}: ad set ${adsetId} already there`);
      const momentBank: Bank = { ...bank, link: { ...bank.link, utm_campaign: key } };
      for (const c of concepts) {
        const name = adName(aud, c);
        if (state.ads[name]) { log(`${name}: ad ${state.ads[name].ad_id} already there`); continue; }
        const files = imageFiles(aud, c);
        if (!existsSync(files.post) || !existsSync(files.story)) fail(`${name}: no rendered images; run meta-bank.ts --render --local --only ${c.id}`);
        const creativeId = await ensureCreative(meta, act, config, aud, momentBank, c, state);
        // Created ACTIVE inside the paused ad set so Meta reviews it now, days before its window;
        // the daily run pauses every ad its condition does not pick.
        const ad = await patient(`${name} ad`, () => meta.post(`${act}/ads`, { name, adset_id: adsetId, creative: { creative_id: creativeId }, status: "ACTIVE" }));
        state.ads[name] = { ad_id: String(ad.id), creative_id: creativeId, adset: key, phase, when: c.moment!.when };
        saveState(state);
        log(`${name}: creative ${creativeId}, ad ${ad.id} in ${key}`);
      }
    }
  }
}

// What every moment ad set copies from its evergreen parent.
function adsetBase(config: MetaConfig, parent: any): Record<string, unknown> {
  return {
    campaign_id: config.campaign_id,
    targeting: parent.targeting, optimization_goal: parent.optimization_goal, billing_event: parent.billing_event,
    bid_strategy: parent.bid_strategy, destination_type: parent.destination_type, attribution_spec: parent.attribution_spec,
    promoted_object: parent.promoted_object ? { page_id: parent.promoted_object.page_id } : undefined,
  };
}
// One creative per concept, made once and reused by every week's ad (its url_tags carry
// utm_campaign = the bare key, so reports keep grouping by moment).
async function ensureCreative(meta: ReturnType<typeof metaFromEnv>, act: string, config: MetaConfig, aud: Audience, momentBank: Bank, c: Concept, state: MomentsState): Promise<string> {
  const name = adName(aud, c);
  const have = state.creatives?.[name];
  if (have) return have;
  const files = imageFiles(aud, c);
  if (!existsSync(files.post) || !existsSync(files.story)) fail(`${name}: no rendered images; run meta-bank.ts --render --local --only ${c.id}`);
  const post = await uploadImage(meta, act, name, files.post);
  const story = await uploadImage(meta, act, name, files.story);
  const creative = await patient(`${name} creative`, () => meta.post(`${act}/adcreatives`, creativeSpec(config, aud, momentBank, c, { post, story })));
  (state.creatives ||= {})[name] = String(creative.id);
  saveState(state);
  return String(creative.id);
}

// ---------- the week's window ad sets ----------

// The tomorrow and tonight ad sets for this show, made when missing: lifetime budget for the
// window, start and end on Meta, ACTIVE from the first second (Meta waits for the start), the
// phase's three ads inside from the stored creatives. A window that has ended is never made; one
// whose start has passed starts now. Returns the sets, by key, with their ads.
async function ensureWindowSets(meta: ReturnType<typeof metaFromEnv>, config: MetaConfig, state: MomentsState, show: string, plan: { daily: Record<string, number> }, now: Date, dryRun: boolean, validate: boolean, say: (s: string) => void): Promise<Record<string, WindowSet>> {
  const act = config.ad_account_id;
  const sets = ((state.windows ||= {})[show] ||= {});
  for (const aud of AUDIENCES) {
    let parent: any;
    const bank = loadBank(aud);
    for (const phase of WINDOWED_PHASES) {
      const key = adsetKey(aud, phase);
      const w = windowFor(show, phase);
      const start = windowStart(w, now);
      if (start === "ended") continue;
      const concepts = momentConcepts(bank, phase, show);
      if (!concepts.length) { warn(`${key}: no moment concepts in the bank, skipped`); continue; }
      const name = windowAdsetName(aud, phase, show);
      const chf = windowBudgetChf(plan, aud, phase);
      const momentBank: Bank = { ...bank, link: { ...bank.link, utm_campaign: key } };
      // Ads missing from a set (a run that died on Meta's request limit halfway) are made on the
      // next run, so a set never stays short of a line.
      const fillAds = async (set: WindowSet) => {
        for (const c of concepts) {
          const adName_ = adName(aud, c);
          if (set.ads[adName_]) continue;
          if (dryRun) { say(`  - would add ${adName_} to ${set.name}`); continue; }
          const creativeId = await ensureCreative(meta, act, config, aud, momentBank, c, state);
          // ACTIVE so Meta reviews it at once; the pick below pauses the lines the conditions do not choose.
          const ad = await patient(`${adName_} ad`, () => meta.post(`${act}/ads`, { name: adName_, adset_id: set.adset_id, creative: { creative_id: creativeId }, status: "ACTIVE" }));
          set.ads[adName_] = { ad_id: String(ad.id), when: c.moment!.when };
          state.ads[adName_] = { ad_id: String(ad.id), creative_id: creativeId, adset: key, phase, when: c.moment!.when };
          saveState(state);
          say(`  - ${adName_}: ad ${ad.id} (creative ${creativeId})`);
        }
      };
      if (sets[key]) { await fillAds(sets[key]); continue; }
      if (dryRun && !validate) { say(`- would create ${name}: lifetime CHF ${chf}, ${start.start_time ? `starts ${start.start_time}` : "starts now"}, ends ${w.endIso}, ads ${concepts.map((c) => adName(aud, c)).join(", ")}`); continue; }
      parent ||= await meta.get(config.adsets[aud], { fields: COPY_FIELDS });
      const body = { name, status: "ACTIVE", lifetime_budget: chfToMinor(chf), ...start, end_time: w.endIso, ...adsetBase(config, parent) };
      if (dryRun) {
        // Meta checks the exact body it would get, writes nothing.
        const v = await patient(`${name} validate`, () => meta.post(`${act}/adsets`, { ...body, execution_options: ["validate_only"] }));
        say(`- would create ${name}: lifetime CHF ${chf}, ${start.start_time ? `starts ${start.start_time}` : "starts now"}, ends ${w.endIso}, ads ${concepts.map((c) => adName(aud, c)).join(", ")}; Meta validate_only ${JSON.stringify(v)}`);
        continue;
      }
      const r = await patient(`${name} ad set`, () => meta.post(`${act}/adsets`, body));
      const set: WindowSet = { adset_id: String(r.id), name, start: start.start_time || now.toISOString(), end: w.endIso, ads: {} };
      sets[key] = set; saveState(state);
      say(`- created ${name} (${set.adset_id}): lifetime CHF ${chf}, ${start.start_time ? `starts ${start.start_time}` : "starts now"}, ends ${w.endIso}`);
      await fillAds(set);
    }
  }
  return sets;
}

// ---------- conditions ----------

async function holidaysAround(show: string): Promise<{ dates: string[]; source: string }> {
  const from = show, to = new Date(Date.parse(show) + 3 * 86_400_000).toISOString().slice(0, 10);
  try {
    const r = await fetch(`https://openholidaysapi.org/PublicHolidays?countryIsoCode=CH&subdivisionCode=CH-ZH&languageIsoCode=EN&validFrom=${from}&validTo=${to}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`http ${r.status}`);
    return { dates: holidaysFromApi(await r.json()), source: "OpenHolidays" };
  } catch (e: any) {
    warn(`holidays: OpenHolidays failed (${e.message}), using the computed Zürich list`);
    const y = Number(show.slice(0, 4));
    return { dates: [...zurichHolidays(y), ...zurichHolidays(y + 1)], source: "computed" };
  }
}

const STAC = "https://data.geo.admin.ch/api/stac/v1/collections/ch.meteoschweiz.ogd-local-forecasting/items?limit=10";
// The newest model run of each parameter, read for two points only (the files cover every point
// in Switzerland, about 30 MB each for the hourly ones).
async function weather(show: string, mc: MomentsConfig): Promise<WeatherVerdict & { run: string }> {
  const items = await (await fetch(STAC, { signal: AbortSignal.timeout(30_000) })).json() as any;
  const assets = (items.features || []).flatMap((f: any) => Object.entries(f.assets || {}).map(([k, a]: [string, any]) => ({ k, href: a.href as string })));
  const newest = (param: string) => {
    const a = assets.filter((x: any) => x.k.includes(`.${param}.`)).sort((x: any, y: any) => (x.k < y.k ? 1 : -1))[0];
    if (!a) throw new Error(`no MeteoSwiss file for ${param}`);
    return a;
  };
  const get = async (param: string, point: string) => {
    const a = newest(param);
    const r = await fetch(a.href, { signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`${param}: http ${r.status}`);
    return { rows: csvRows(await r.text(), point), run: a.k.split(".")[2] };
  };
  const rain = await get("rka150p0", mc.postcode_point);
  const chance = await get("rp0003i0", mc.postcode_point);
  const high = await get("tre200dx", mc.station_point);
  const v = wetVerdict(show, { dailyRainMm: rain.rows, rainChance3h: chance.rows, dailyMaxC: high.rows }, mc.wet_rule);
  return { ...v, run: rain.run };
}

// Seats and live tickets of the Comedy Brew on this date, from Eventfrog (read only, three calls).
// The event is found by the group id in config (comedybrew.group_id) and its start date.
async function eventfrogSeats(config: MetaConfig, show: string): Promise<Seats> {
  const brew = ((config as any).comedybrew || {}) as { group_id?: string; capacity_override?: number };
  if (!brew.group_id) throw new Error("config comedybrew.group_id is missing");
  const ef = eventfrogFromEnv();
  const { data } = await ef.getAll<any>("/organizer/v1/events", {});
  const ev = data.find((e: any) => String(e.groupId || "") === String(brew.group_id) && e.beginDate && zurichParts(new Date(e.beginDate)).date === show);
  if (!ev) throw new Error(`no event on ${show} in the Comedy Brew group`);
  const cats = await ef.get<{ data: any[] }>(`/organizer/v1/events/${ev.id}/ticketcategories`);
  const tx = await ef.getAll<any>(`/organizer/v1/events/${ev.id}/tickettransactions`);
  return seatsFrom(cats.data || [], tx.data, Number(brew.capacity_override || 0));
}

// ---------- the daily run ----------

interface Change { what: string; from: string; to: string }

async function run(dryRun: boolean, validate: boolean, atIso: string | undefined) {
  const now = atIso ? new Date(atIso) : new Date();
  if (Number.isNaN(now.getTime())) fail(`--at: not a date: ${atIso}`);
  const config = loadConfig();
  const mc = momentsConfig(config);
  const state = readMomentsState();
  if (!Object.keys(state.adsets).length) fail("no moment ad sets yet: run --setup first");
  const cal = Bun.YAML.parse(readFileSync(join(REPO_ROOT, "_data", "calendar.yml"), "utf8")) as { events?: { show: string; date: string }[] };
  const show = nextShow(cal.events || [], now);
  const window = show ? openWindow(show, now) : null;
  const lines: string[] = [];
  const say = (s: string) => { log(s); lines.push(s); };
  const z = zurichParts(now);
  say(`# Moments, ${z.date} ${String(z.hour).padStart(2, "0")}:${String(z.minute).padStart(2, "0")}${dryRun ? " (dry run)" : ""}`);
  say("");
  say(show ? `Next Comedy Brew: ${show}. Windows: ${windowsFor(show).map((w) => `${w.phase} ${w.from}${w.until !== w.from ? ` to ${w.until}` : ""} until ${w.endIso.slice(11, 16)}`).join("; ")}.` : "No Comedy Brew in the next six days: the planner ad sets paused, no week's ad sets to make.");
  say(`Open now: ${window ? window.phase : "none"}.`);

  let longWeekend = false, wet = false, city: CityEvent | null = null, soldOut: SoldOut = "not_checked";
  if (show) {
    const h = await holidaysAround(show);
    longWeekend = isLongWeekend(show, h.dates);
    say(`Holidays (${h.source}): the Friday after the show is ${longWeekend ? "a holiday: long weekend" : "a working day"}.`);
    city = cityEventFor(show, loadCityEvents());
    say(cityLine(show, city));
    // Sold out on Eventfrog: the tomorrow and tonight sets of this show go off (and come back if a seat frees up).
    if (soldOutCheckDue(z.date, show)) {
      try {
        const seats = await eventfrogSeats(config, show);
        soldOut = soldOutVerdict(seats);
        say(`Eventfrog: ${seats.tickets} of ${seats.capacity} seats sold for ${show}. ${soldOut === "yes" ? "Sold out: the tomorrow and tonight ad sets are paused." : soldOut === "no" ? "Seats left: the ads run." : "No capacity read: the ad sets keep their status."}`);
      } catch (e: any) {
        soldOut = "unknown";
        warn(`sold-out check: ${e.message}; the ad sets keep their status`);
        say(`Eventfrog: sold-out check failed (${e.message}); the tomorrow and tonight ad sets keep their status.`);
      }
    } else say(`Eventfrog: no sold-out check, ${show} is more than ${SOLD_OUT_CHECK_DAYS} days away.`);
    try {
      const w = await weather(show, mc);
      wet = w.wet;
      say(`Weather (MeteoSwiss run ${w.run}, postcode point ${mc.postcode_point}, station ${mc.station_point}): ${w.facts}. ${w.wet ? `Wet: ${w.reasons.join("; ")}.` : "Not wet."}`);
    } catch (e: any) {
      warn(`weather: ${e.message}; treated as not wet`);
      say(`Weather: unavailable (${e.message}); treated as not wet.`);
    }
  }
  const plan = budgetPlan(mc, longWeekend, wet, config.monthly_cap_chf, city?.factor ?? 1);
  say(`Budget plan: CHF ${plan.week_chf} for the show week, boosts planner ${plan.boost.planner}, tomorrow ${plan.boost.tomorrow}, tonight ${plan.boost.tonight}${city ? ` (city event factor ${city.factor} included)` : ""}.${plan.note ? ` ${plan.note}.` : ""}`);
  say("");

  const meta = metaFromEnv(config);
  const changes: Change[] = [];
  const write = async (id: string, label: string, body: Record<string, unknown>, from: string, to: string) => {
    changes.push({ what: label, from, to });
    if (!dryRun) await patient(label, () => meta.post(id, body));
  };

  // The evergreen budgets first: they run whatever the moment.
  for (const aud of AUDIENCES) {
    const cur = await meta.get(config.adsets[aud], { fields: "daily_budget" });
    const want = chfToMinor(plan.daily[aud]);
    if (Number(cur.daily_budget) !== want) await write(config.adsets[aud], `${aud} daily budget`, { daily_budget: want }, `CHF ${minorToChf(cur.daily_budget)}`, `CHF ${plan.daily[aud]}`);
  }

  // The pick for a phase, falling back to the any line when the bank has no ad for the condition;
  // ads are written before their ad set, so the wrong line never runs for a moment. A season ad
  // is only ever put in the sets of a show inside its season, so having one means it runs.
  // A line the bank no longer marks live (resting, retired) stays paused and is not picked.
  const live = new Set(AUDIENCES.flatMap((aud) => loadBank(aud).concepts.filter((c) => runsFor(c, show)).map((c) => adName(aud, c))));
  const pickAds = async (key: string, phase: MomentPhase, all: [string, { ad_id: string; when: string }][]) => {
    for (const [name, a] of all.filter(([n]) => !live.has(n))) {
      const curAd = await meta.get(a.ad_id, { fields: "status" });
      if (curAd.status !== "PAUSED") await write(a.ad_id, `${name} status (not live for this show)`, { status: "PAUSED" }, curAd.status, "PAUSED");
    }
    const ads = all.filter(([n]) => live.has(n));
    let when = pickWhen(phase, longWeekend, wet, ads.some(([, a]) => a.when === "season"));
    if (!ads.some(([, a]) => a.when === when)) { warn(`${key}: no ${when} ad, running the any line`); when = "any"; }
    if (!ads.some(([, a]) => a.when === when)) warn(`${key}: no ad for ${when} either, nothing will run`);
    for (const [name, a] of ads) {
      const want = a.when === when ? "ACTIVE" : "PAUSED";
      const curAd = await meta.get(a.ad_id, { fields: "status" });
      if (curAd.status !== want) await write(a.ad_id, `${name} status`, { status: want }, curAd.status, want);
    }
    return when;
  };

  // The persistent planner sets: on inside their window with the end written, off outside it.
  for (const aud of AUDIENCES) for (const phase of PERSISTENT_PHASES) {
    const key = adsetKey(aud, phase);
    const id = state.adsets[key];
    if (!id) { warn(`${key}: not set up`); continue; }
    const cur = await meta.get(id, { fields: "status,daily_budget,end_time" });
    const ads = Object.entries(state.ads).filter(([, a]) => a.adset === key);
    const open = window?.phase === phase;
    if (!open) {
      if (cur.status !== "PAUSED") await write(id, `${key} status`, { status: "PAUSED" }, cur.status, "PAUSED");
      continue;
    }
    // The end goes first, with the set still paused: Meta refuses to switch on an ad in an ad
    // set whose end has passed (code 100/3858750, seen 2026-12-19 when the long weekend line
    // was picked for the first time after the set's last window). Nothing runs until the status
    // write below, so the wrong line still never runs.
    const wantEnd = Date.parse(window!.endIso);
    const endMoved = !cur.end_time || Date.parse(cur.end_time) !== wantEnd;
    if (endMoved) await write(id, `${key} end`, { end_time: window!.endIso }, cur.end_time || "never", window!.endIso);
    const when = await pickAds(key, phase, ads);
    const body: Record<string, unknown> = {};
    const wantBudget = chfToMinor(plan.daily[key]);
    if (Number(cur.daily_budget) !== wantBudget) body.daily_budget = wantBudget;
    if (cur.status !== "ACTIVE") body.status = "ACTIVE";
    if (Object.keys(body).length) await write(id, `${key} (${when})`, body, `${cur.status}, CHF ${minorToChf(cur.daily_budget)}`, `ACTIVE, CHF ${plan.daily[key]}`);
    else if (!endMoved) changes.push({ what: `${key} (${when})`, from: "as wanted", to: "no change" });
  }

  // The week's tomorrow and tonight sets: made when missing, then the pick, the lifetime budget
  // (the boost follows the forecast) and the end checked on every run. Status and start are Meta's.
  const windowSets = show ? await ensureWindowSets(meta, config, state, show, plan, now, dryRun, validate, say) : {};
  for (const aud of AUDIENCES) for (const phase of WINDOWED_PHASES) {
    const key = adsetKey(aud, phase);
    const set = windowSets[key];
    if (!set) continue;
    const w = windowFor(show!, phase);
    if (now.getTime() >= Date.parse(w.endIso)) continue;
    const cur = await meta.get(set.adset_id, { fields: "status,lifetime_budget,end_time" });
    const when = await pickAds(set.name, phase, Object.entries(set.ads));
    const body: Record<string, unknown> = {};
    const started = now.getTime() >= Date.parse(w.startIso);
    // Once the window runs, the budget never goes down: Meta refuses a lifetime budget under what
    // is spent, and a forecast that turns dry at noon is no reason to stop a line that is paced.
    let wantChf = windowBudgetChf(plan, aud, phase);
    if (started) wantChf = Math.max(wantChf, minorToChf(cur.lifetime_budget));
    if (Number(cur.lifetime_budget) !== chfToMinor(wantChf)) body.lifetime_budget = chfToMinor(wantChf);
    if (!cur.end_time || Date.parse(cur.end_time) !== Date.parse(w.endIso)) body.end_time = w.endIso;
    const wantStatus = windowStatusFor(city, soldOut, cur.status);   // PAUSED on a sold-out night
    if (cur.status !== wantStatus) body.status = wantStatus;
    if (!Object.keys(body).length) { changes.push({ what: `${set.name} (${when})`, from: "as wanted", to: "no change" }); continue; }
    try {
      await write(set.adset_id, `${set.name} (${when})`, body, `${cur.status}, lifetime CHF ${minorToChf(cur.lifetime_budget)}, ends ${cur.end_time || "never"}`, `${wantStatus}, lifetime CHF ${wantChf}, ends ${w.endIso}`);
    } catch (e: any) {
      // The ads are already right; a refused budget or end on a running set is worth a line, not a dead run.
      warn(`${set.name}: Meta refused ${JSON.stringify(body)}: ${e.message}`);
      changes.push({ what: `${set.name} (${when})`, from: "write refused", to: String(e.message).slice(0, 120) });
    }
  }
  // A show that left the calendar while its window was still ahead: its sets go off.
  const calDates = (cal.events || []).filter((e) => e.show === "comedybrew").map((e) => e.date);
  for (const o of orphanWindows(state, calDates, now)) {
    const cur = await meta.get(o.set.adset_id, { fields: "status" });
    if (cur.status !== "PAUSED") await write(o.set.adset_id, `${o.set.name} (show gone from the calendar)`, { status: "PAUSED" }, cur.status, "PAUSED");
  }
  if (!dryRun) saveState(state);

  say("| Change | From | To |");
  say("|---|---|---|");
  for (const c of changes) say(`| ${c.what} | ${c.from} | ${c.to} |`);
  if (!changes.length) say("| nothing to do | | |");

  if (!dryRun) {
    say("");
    say("Read back:");
    for (const [key, id] of Object.entries(state.adsets)) {
      const b = await meta.get(id, { fields: "status,effective_status,daily_budget,end_time" });
      const on = Object.entries(state.ads).filter(([, a]) => a.adset === key);
      const st = await Promise.all(on.map(async ([n, a]) => `${n} ${(await meta.get(a.ad_id, { fields: "status" })).status}`));
      say(`- ${key}: ${b.status}/${b.effective_status}, CHF ${minorToChf(b.daily_budget)}, ends ${b.end_time || "never"}; ${st.join(", ")}`);
    }
    for (const set of Object.values(windowSets)) {
      const b = await meta.get(set.adset_id, { fields: "status,effective_status,lifetime_budget,start_time,end_time" });
      const st = await Promise.all(Object.entries(set.ads).map(async ([n, a]) => { const x = await meta.get(a.ad_id, { fields: "status,effective_status" }); return `${n} ${x.status}/${x.effective_status}`; }));
      say(`- ${set.name}: ${b.status}/${b.effective_status}, lifetime CHF ${minorToChf(b.lifetime_budget)}, ${b.start_time} to ${b.end_time}; ${st.join(", ")}`);
    }
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `moments-${z.date}.md`);
  (existsSync(file) ? appendFileSync : writeFileSync)(file, (existsSync(file) ? "\n\n" : "") + lines.join("\n") + "\n");
  log(`\nwritten to ${file}`);
  // The local board shows what runs, so it follows every real run.
  if (!dryRun) { const b = await writeBoard(); log(`board ${b.file}: ${b.rows} ads, states ${b.live ? "read from Meta" : "from the bank files"}`); }
}

// --ahead: the tomorrow and tonight sets of shows weeks away, made now. Same bodies as the
// daily run would write on their Friday (lifetime budget from the plan with the holiday read and
// no weather, start and end on Meta), the ads created and the pick made (season, long weekend or
// any; wet is unknown this far out). From six days before the show the daily run owns the sets:
// it fills any missing ad, sets the budget to the forecast plan and makes the pick again.
async function ahead(arg: string, dryRun: boolean, validate: boolean) {
  const now = new Date();
  const config = loadConfig();
  const mc = momentsConfig(config);
  const state = readMomentsState();
  if (!Object.keys(state.adsets).length) fail("no moment ad sets yet: run --setup first");
  const cal = Bun.YAML.parse(readFileSync(join(REPO_ROOT, "_data", "calendar.yml"), "utf8")) as { events?: { show: string; date: string }[] };
  const shows = aheadShows(arg, (cal.events || []).filter((e) => e.show === "comedybrew").map((e) => e.date), now);
  const meta = metaFromEnv(config);
  const lines: string[] = [];
  const say = (s: string) => { log(s); lines.push(s); };
  const z = zurichParts(now);
  say(`# Moments ahead, ${z.date} ${String(z.hour).padStart(2, "0")}:${String(z.minute).padStart(2, "0")}${dryRun ? " (dry run)" : ""}: ${shows.join(", ")}`);
  for (const show of shows) {
    const live = new Set(AUDIENCES.flatMap((aud) => loadBank(aud).concepts.filter((c) => runsFor(c, show)).map((c) => adName(aud, c))));
    say("");
    const h = await holidaysAround(show);
    const longWeekend = isLongWeekend(show, h.dates);
    const city = cityEventFor(show, loadCityEvents());
    const plan = budgetPlan(mc, longWeekend, false, config.monthly_cap_chf, city?.factor ?? 1);
    say(`## ${show}: the Friday after is ${longWeekend ? "a holiday (long weekend)" : "a working day"} (${h.source}); weather unknown this far out. ${cityLine(show, city)} Budget plan CHF ${plan.week_chf}, boosts tomorrow ${plan.boost.tomorrow}, tonight ${plan.boost.tonight}.`);
    const sets = await ensureWindowSets(meta, config, state, show, plan, now, dryRun, validate, say);
    for (const aud of AUDIENCES) for (const phase of WINDOWED_PHASES) {
      const set = sets[adsetKey(aud, phase)];
      if (!set) continue;
      const ads = Object.entries(set.ads).filter(([n]) => live.has(n));
      let when = pickWhen(phase, longWeekend, false, ads.some(([, a]) => a.when === "season"));
      if (!ads.some(([, a]) => a.when === when)) when = "any";
      for (const [name, a] of ads) {
        const want = a.when === when ? "ACTIVE" : "PAUSED";
        const cur = await meta.get(a.ad_id, { fields: "status" });
        if (cur.status === want) continue;
        if (!dryRun) await patient(`${name} status`, () => meta.post(a.ad_id, { status: want }));
        say(`  - ${name}: ${cur.status} -> ${want}${dryRun ? " (would)" : ""}`);
      }
      say(`- ${set.name} (${set.adset_id}): the ${when} line runs; ${ads.length} ad(s), lifetime CHF ${windowBudgetChf(plan, aud, phase)}, ${set.start.slice(0, 16)} to ${set.end.slice(0, 16)}`);
    }
    if (!dryRun) saveState(state);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const file = join(OUT_DIR, `moments-${z.date}.md`);
  (existsSync(file) ? appendFileSync : writeFileSync)(file, (existsSync(file) ? "\n\n" : "") + lines.join("\n") + "\n");
  log(`\nwritten to ${file}`);
  if (!dryRun) { const b = await writeBoard(); log(`board ${b.file}: ${b.rows} ads, states ${b.live ? "read from Meta" : "from the bank files"}`); }
}

// --refresh: a moment concept's text or picture changed in the bank. A new creative replaces the
// cached one, so every later week's ad is made from it, and every ad of that concept that can
// still run moves onto it: the planner ad, or the ads in tomorrow and tonight sets whose window
// has not ended (ended sets keep the old creative, their history stays as it ran). The ad keeps
// its id and name; Meta reviews it again. Render the images first (meta-bank.ts --render).
async function refresh(only: string[], dryRun: boolean, validate: boolean) {
  if (!only.length) fail(`--refresh needs --only IDS\n${USAGE}`);
  const config = loadConfig();
  const act = config.ad_account_id;
  const state = readMomentsState();
  const now = new Date();
  const meta = dryRun ? null : metaFromEnv(config);
  let found = 0;
  for (const aud of AUDIENCES) {
    const bank = loadBank(aud);
    for (const c of bank.concepts.filter((x) => x.moment && only.includes(x.id))) {
      found++;
      const name = adName(aud, c), phase = c.moment!.phase as MomentPhase, key = adsetKey(aud, phase);
      const files = imageFiles(aud, c);
      if (!existsSync(files.post) || !existsSync(files.story)) fail(`${name}: no rendered images; run meta-bank.ts --render --local --only ${c.id}`);
      // the ads that can still run: the persistent planner ad, or the window ads not yet ended
      const ads: { ad_id: string; where: string }[] = [];
      if (PERSISTENT_PHASES.includes(phase)) { if (state.ads[name]?.ad_id) ads.push({ ad_id: state.ads[name].ad_id, where: key }); }
      else for (const [show, sets] of Object.entries(state.windows || {})) {
        const ad = sets[key]?.ads[name];
        if (ad && windowStart(windowFor(show, phase), now) !== "ended") ads.push({ ad_id: ad.ad_id, where: sets[key].name });
      }
      log(`${name}: "${c.body}"`);
      log(`  creative ${state.creatives?.[name] || "(none cached)"} is replaced; ads to move: ${ads.length ? ads.map((a) => `${a.ad_id} (${a.where})`).join(", ") : "none"}`);
      if (dryRun) continue;
      const momentBank: Bank = { ...bank, link: { ...bank.link, utm_campaign: key } };
      if (validate) {
        const post = await uploadImage(meta!, act, name, files.post), story = await uploadImage(meta!, act, name, files.story);
        try { const r = await patient(`${name} creative`, () => meta!.post(`${act}/adcreatives`, { ...creativeSpec(config, aud, momentBank, c, { post, story }), execution_options: ["validate_only"] })); log(`  validate_only accepted (${JSON.stringify(r)})`); }
        catch (e: any) { warn(`  validate_only REJECTED: ${e.message}`); }
        continue;
      }
      const old = state.creatives?.[name];
      if (old) { delete state.creatives![name]; (state.previous_creatives ||= {})[name] = old; saveState(state); }
      const creativeId = await ensureCreative(meta!, act, config, aud, momentBank, c, state);
      for (const a of ads) {
        await patient(`${name} ad`, () => meta!.post(a.ad_id, { creative: { creative_id: creativeId } }));
        const back = await meta!.get(a.ad_id, { fields: "status,effective_status,creative{id}" });
        log(`  ad ${a.ad_id} (${a.where}): creative ${old || "?"} -> ${back.creative?.id}, ${back.status}/${back.effective_status}`);
        if (state.ads[name]?.ad_id === a.ad_id) state.ads[name].creative_id = creativeId;
      }
      saveState(state);
    }
  }
  if (!found) fail(`--refresh: no moment concept matches ${only.join(",")}`);
  log(dryRun ? "\ndry run, nothing written" : validate ? "\nvalidate only, nothing created or moved" : "\ndone; the moved ads go through Meta review again");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (flagBool(args, "help")) { console.log(USAGE); return; }
  if (flagBool(args, "setup")) return setup(flagBool(args, "validate"), flagBool(args, "dry-run"));
  if (flagString(args, "ahead") !== undefined) return ahead(flagString(args, "ahead") || "", flagBool(args, "dry-run"), flagBool(args, "validate"));
  if (flagBool(args, "refresh")) return refresh((flagString(args, "only") || "").split(",").map((x) => x.trim()).filter(Boolean), flagBool(args, "dry-run"), flagBool(args, "validate"));
  // A pretend time or a validate_only pass on a real run would create a set that starts now and
  // runs its line on the wrong day; both exist for dry runs only.
  if (!flagBool(args, "dry-run") && (flagBool(args, "validate") || flagString(args, "at"))) fail(`--validate and --at need --dry-run on the daily run\n${USAGE}`);
  return run(flagBool(args, "dry-run"), flagBool(args, "validate"), flagString(args, "at"));
}

if (import.meta.main) {
  const dry = process.argv.includes("--dry-run") || process.argv.includes("--setup") || process.argv.includes("--refresh") || process.argv.includes("--ahead");   // only the daily run pings Healthchecks
  main().then(() => dry ? undefined : healthcheck(HC, true)).catch(async (e) => {
    if (!dry) await healthcheck(HC, false, String(e?.message || e));
    fail(String(e?.message || e));
  });
}
