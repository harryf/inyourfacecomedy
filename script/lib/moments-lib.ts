// Pure parts of script/meta-moments.ts (plan: meta-ads/moments-plan.md): which moment today is,
// which ad each moment ad set runs, the weather and holiday rules, and the budget split.
// No network and no clock in here; the caller passes "now" and the fetched data.

export const MOMENT_PHASES = ["planner", "tomorrow", "tonight"] as const;
export type MomentPhase = typeof MOMENT_PHASES[number];
// The planner ad sets live on (three days of window, Meta's ramp does not matter); tomorrow and
// tonight are made fresh for every show as lifetime-budget ad sets with their start and end on
// Meta, because a daily-budget ad set cannot be scheduled under 24 hours and its start cannot
// move once it has run (Meta errors 1487793 and 1487057, probed 2026-10-09).
export const PERSISTENT_PHASES: MomentPhase[] = ["planner"];
export const WINDOWED_PHASES: MomentPhase[] = ["tomorrow", "tonight"];
// season: a line for one stretch of the year (Halloween week), run for the shows whose date is
// inside its season and in place of every other line; only in the tomorrow and tonight sets.
export type MomentWhen = "any" | "wet" | "long_weekend" | "season";
export type Audience = "cold" | "warm";
export const AUDIENCES: Audience[] = ["cold", "warm"];

export const TZ = "Europe/Zurich";
const DAY = 86_400_000;

// ---------- dates in Zürich ----------

// The Zürich calendar date and hour of an instant.
export function zurichParts(now: Date): { date: string; hour: number; minute: number; weekday: number } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday) };
}
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
}
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);
}
// "2026-10-08", "19:30" -> "2026-10-08T19:30:00+02:00" (the offset Zürich has on that day).
export function zurichIso(date: string, time: string): string {
  const noon = new Date(`${date}T12:00:00Z`);
  const off = new Intl.DateTimeFormat("en", { timeZone: TZ, timeZoneName: "longOffset" }).formatToParts(noon).find((x) => x.type === "timeZoneName")!.value;
  const m = off.match(/GMT([+-]\d{2}):?(\d{2})?/);
  return `${date}T${time}:00${m ? `${m[1]}:${m[2] || "00"}` : "+00:00"}`;
}

// ---------- windows ----------

// The show is a Thursday. Planner: Saturday to Monday before it (the Saturday run opens it; a
// missed Saturday is caught by Sunday's or Monday's run). Tomorrow: the Wednesday. Tonight: show
// day until 18:00, ninety minutes before the show (Harry, 7 October 2026; online sales close at 19:30). The end is what Meta enforces.
export interface Window { phase: MomentPhase; from: string; until: string; startIso: string; endIso: string }
export const TONIGHT_ENDS = "18:00";
export function windowsFor(show: string): Window[] {
  const w = (phase: MomentPhase, from: string, until: string, ends: string): Window => ({ phase, from, until, startIso: zurichIso(from, "00:00"), endIso: zurichIso(until, ends) });
  return [
    w("planner", addDays(show, -5), addDays(show, -3), "23:59"),
    w("tomorrow", addDays(show, -1), addDays(show, -1), "23:59"),
    w("tonight", show, show, TONIGHT_ENDS),
  ];
}
export function windowFor(show: string, phase: MomentPhase): Window { return windowsFor(show).find((w) => w.phase === phase)!; }

// ---------- per-week window ad sets ----------

export const adsetKey = (aud: Audience, phase: MomentPhase) => `${aud}-${phase}`;
// The name on Meta: "cold-tonight 2026-10-15". utm_campaign stays the bare key.
export function windowAdsetName(aud: Audience, phase: MomentPhase, show: string): string { return `${adsetKey(aud, phase)} ${show}`; }
// What Meta is told about the window's start: the window's own start when it is still ahead,
// nothing (Meta starts it now) when the start has passed, and "ended" when there is nothing left
// to run, so no ad set is made for a window that is over.
export function windowStart(w: Pick<Window, "startIso" | "endIso">, now: Date): { start_time?: string } | "ended" {
  if (now.getTime() >= Date.parse(w.endIso)) return "ended";
  return now.getTime() < Date.parse(w.startIso) ? { start_time: w.startIso } : {};
}

export interface WindowAd { ad_id: string; when: MomentWhen }
export interface WindowSet { adset_id: string; name: string; start: string; end: string; ads: Record<string, WindowAd> }
export interface MomentsState {
  adsets: Record<string, string>;                          // persistent sets: "cold-planner" -> id
  retired_adsets?: Record<string, string>;                 // the daily-budget tomorrow and tonight sets of 4 October, kept for their data
  retired_ads?: Record<string, { ad_id: string; adset: string }>;   // their ads, before the weekly ones took the names
  creatives?: Record<string, string>;                      // "cold-C22" -> creative id, reused every week
  previous_creatives?: Record<string, string>;             // the creative a --refresh replaced, kept for the record
  ads: Record<string, { ad_id: string; creative_id: string; adset: string; phase: MomentPhase; when: MomentWhen }>;   // planner ads plus the newest window ad per concept (the board reads this)
  windows?: Record<string, Record<string, WindowSet>>;     // show date -> key -> the week's ad set
}
// The 4 October state file to the per-week shape: the tomorrow and tonight ad sets retire (never
// deleted), every ad's creative is kept for reuse. Returns whether anything moved.
export function migrateState(s: MomentsState): boolean {
  let moved = false;
  s.retired_adsets ||= {}; s.creatives ||= {}; s.windows ||= {};
  for (const key of Object.keys(s.adsets)) {
    if (!WINDOWED_PHASES.some((p) => key.endsWith(`-${p}`))) continue;
    s.retired_adsets[key] = s.adsets[key]; delete s.adsets[key]; moved = true;
    s.retired_ads ||= {};
    for (const [name, a] of Object.entries(s.ads)) if (a.adset === key && !s.retired_ads[name]) s.retired_ads[name] = { ad_id: a.ad_id, adset: key };
  }
  for (const [name, a] of Object.entries(s.ads)) if (a.creative_id && !s.creatives[name]) { s.creatives[name] = a.creative_id; moved = true; }
  return moved;
}
// Window sets whose show date left the calendar while their window is still ahead or open: they
// must be paused, or a line about a night that no longer exists would run.
export function orphanWindows(s: MomentsState, calendarDates: string[], now: Date): { show: string; key: string; set: WindowSet }[] {
  const out: { show: string; key: string; set: WindowSet }[] = [];
  for (const [show, sets] of Object.entries(s.windows || {})) {
    if (calendarDates.includes(show)) continue;
    for (const [key, set] of Object.entries(sets)) if (now.getTime() < Date.parse(set.end)) out.push({ show, key, set });
  }
  return out;
}
// The window open at this instant, if any.
export function openWindow(show: string, now: Date): Window | null {
  const { date } = zurichParts(now);
  for (const w of windowsFor(show)) if (date >= w.from && date <= w.until && now.getTime() < Date.parse(w.endIso)) return w;
  return null;
}
// The next Comedy Brew from calendar.yml events: the first on or after today whose doors have
// not closed yet, at most 6 days ahead (further than that, no window is near).
export function nextShow(events: { show: string; date: string }[], now: Date, show = "comedybrew"): string | null {
  const { date } = zurichParts(now);
  const dates = [...new Set(events.filter((e) => e.show === show).map((e) => e.date))].sort();
  for (const d of dates) {
    if (d < date) continue;
    if (d === date && now.getTime() >= Date.parse(zurichIso(d, TONIGHT_ENDS))) continue;
    return daysBetween(date, d) <= 6 ? d : null;
  }
  return null;
}

// --ahead: the shows named on the command line (comma-separated ISO dates) whose tomorrow and
// tonight sets are made now, weeks before their week, so Meta reviews the ads early (the winter
// lines, meta-ads/winter-plan.md). Each one must be a Comedy Brew date in the calendar and after
// today; the daily run then treats the sets as its own once the show is within six days.
export function aheadShows(arg: string, calendarDates: string[], now: Date): string[] {
  const { date } = zurichParts(now);
  const want = [...new Set(String(arg || "").split(",").map((s) => s.trim()).filter(Boolean))].sort();
  if (!want.length) throw new Error("--ahead needs one or more show dates, comma-separated (YYYY-MM-DD)");
  for (const d of want) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`--ahead: not a date: ${d}`);
    if (!calendarDates.includes(d)) throw new Error(`--ahead: no Comedy Brew on ${d} in _data/calendar.yml`);
    if (d <= date) throw new Error(`--ahead: ${d} is not ahead (today is ${date}); the daily run owns the coming week`);
  }
  return want;
}

// ---------- holidays ----------

// Zürich public holidays computed (the fallback when the OpenHolidays API is down): fixed dates
// plus Good Friday, Easter Monday, Ascension and Whit Monday.
export function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
export function zurichHolidays(year: number): string[] {
  const e = easter(year);
  return [`${year}-01-01`, `${year}-01-02`, addDays(e, -2), addDays(e, 1), `${year}-05-01`, addDays(e, 39), addDays(e, 50), `${year}-08-01`, `${year}-12-25`, `${year}-12-26`].sort();
}
// OpenHolidays /PublicHolidays rows -> the dates that hold in canton Zürich (nationwide or CH-ZH,
// not the city-only ones such as Sechseläuten, which is an afternoon off for some).
export function holidaysFromApi(rows: { startDate: string; endDate?: string; nationwide?: boolean; subdivisions?: { code: string }[] }[]): string[] {
  const out = new Set<string>();
  for (const r of rows) {
    if (!(r.nationwide || (r.subdivisions || []).some((s) => s.code === "CH-ZH"))) continue;
    for (let d = r.startDate; d <= (r.endDate || r.startDate); d = addDays(d, 1)) out.add(d);
  }
  return [...out].sort();
}
export function isLongWeekend(show: string, holidays: string[]): boolean {
  return holidays.includes(addDays(show, 1));
}

// ---------- city events ----------

// meta-ads/city-events.yml: nights the city itself empties the room (the Lucy lights switch-on).
// A rule is the nth weekday of a month (weekday 1 = Monday to 7 = Sunday; nth 1 = first, -1 =
// last, -2 = second-to-last); explicit dates win for their year.
export interface CityEventRule { month: number; weekday: number; nth: number }
export interface CityEvent { name: string; factor: number; rule?: CityEventRule; dates?: string[]; sold_out?: boolean }

// ---------- sold out ----------

// Comedy Brew has never sold out more than two days ahead (Harry, 2026-12-31), so Eventfrog is
// asked only on the show day and the two days before it.
export const SOLD_OUT_CHECK_DAYS = 2;
export function soldOutCheckDue(today: string, show: string): boolean {
  const d = daysBetween(today, show);
  return d >= 0 && d <= SOLD_OUT_CHECK_DAYS;
}
export interface Seats { capacity: number; tickets: number }
// Eventfrog's ticket categories and ticket transactions of one event. Capacity is one pool: a
// sub-category (parentId set) draws from its parent (the rule of capacityOf in eventfrog-sales.ts).
// A cancelled ticket frees its seat.
export function seatsFrom(categories: any[], orders: any[], capacityOverride = 0): Seats {
  const capacity = capacityOverride > 0 ? capacityOverride : categories.filter((c) => !c.parentId).reduce((n, c) => n + Number(c.totalNumberOfTickets || 0), 0);
  const tickets = orders.reduce((n, o) => n + ((o.tickets || []) as any[]).filter((t) => !t.cancelled).length, 0);
  return { capacity, tickets };
}
// yes: every seat is sold. no: seats are left. unknown: the read failed or gave no capacity.
// not_checked: the show is more than SOLD_OUT_CHECK_DAYS away.
export type SoldOut = "yes" | "no" | "unknown" | "not_checked";
export function soldOutVerdict(seats: Seats | null): "yes" | "no" | "unknown" {
  if (!seats || !(seats.capacity > 0)) return "unknown";
  return seats.tickets >= seats.capacity ? "yes" : "no";
}
// The status a tomorrow or tonight ad set should have. Sold out, by Eventfrog or by hand
// (sold_out: true on a dated entry in city-events.yml): off. Seats left, or too early to ask: on
// (Meta waits for the start), so a set comes back when a cancellation frees a seat. A failed
// read decides nothing: the set keeps the status it has.
export function windowStatusFor(city: CityEvent | null, soldOut: SoldOut, current: string): "ACTIVE" | "PAUSED" {
  if (city?.sold_out === true || soldOut === "yes") return "PAUSED";
  if (soldOut === "unknown") return current === "PAUSED" ? "PAUSED" : "ACTIVE";
  return "ACTIVE";
}
export function nthWeekdayOfMonth(year: number, rule: CityEventRule): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const wd = (d: string) => { const w = new Date(`${d}T12:00:00Z`).getUTCDay(); return w === 0 ? 7 : w; };
  const last = new Date(Date.UTC(year, rule.month, 0)).getUTCDate();
  let day: number;
  if (rule.nth > 0) {
    const first = `${year}-${pad(rule.month)}-01`;
    day = 1 + ((rule.weekday - wd(first) + 7) % 7) + (rule.nth - 1) * 7;
  } else {
    const end = `${year}-${pad(rule.month)}-${pad(last)}`;
    day = last - ((wd(end) - rule.weekday + 7) % 7) + (rule.nth + 1) * 7;
  }
  if (day < 1 || day > last) throw new Error(`no ${rule.nth}. weekday ${rule.weekday} in ${year}-${pad(rule.month)}`);
  return `${year}-${pad(rule.month)}-${pad(day)}`;
}
export function cityEventFor(show: string, events: CityEvent[]): CityEvent | null {
  const year = Number(show.slice(0, 4));
  for (const e of events) {
    if ((e.dates || []).includes(show)) return e;
    if ((e.dates || []).some((d) => d.startsWith(`${year}-`))) continue;   // this year is pinned by hand
    if (e.rule && nthWeekdayOfMonth(year, e.rule) === show) return e;
  }
  return null;
}

// ---------- weather ----------

// MeteoSwiss open data, local forecast CSVs (point_id;point_type_id;Date;value; Date is UTC
// yyyymmddHHMM). Rows for one point only.
export function csvRows(text: string, pointId: string): { at: string; value: number }[] {
  const out: { at: string; value: number }[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith(`${pointId};`)) continue;
    const [, , at, v] = line.split(";");
    if (at && v !== undefined && v.trim() !== "") out.push({ at: at.trim(), value: Number(v) });
  }
  return out;
}
export const utcStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:T]/g, "").slice(0, 12);

export interface WeatherInput {
  dailyRainMm: { at: string; value: number }[];     // rka150p0 at the postcode point
  rainChance3h: { at: string; value: number }[];    // rp0003i0 at the postcode point, percent
  dailyMaxC: { at: string; value: number }[];       // tre200dx at the station (postcodes carry no daily max)
}
export interface WetRule { rain_mm: number; chance_pct: number; drop_c: number }
export const DEFAULT_WET: WetRule = { rain_mm: 3, chance_pct: 60, drop_c: 5 };
export interface WeatherVerdict { wet: boolean; reasons: string[]; facts: string }
// Show day is "wet" when it rains a real amount, when rain is likely in the evening (17:00 to
// 21:00 Zürich), or when the day's high falls well below the two days before it.
export function wetVerdict(show: string, w: WeatherInput, rule: WetRule = DEFAULT_WET): WeatherVerdict {
  const day = (rows: { at: string; value: number }[], date: string) => rows.find((r) => r.at.startsWith(date.replace(/-/g, "")))?.value;
  const rain = day(w.dailyRainMm, show);
  const from = utcStamp(zurichIso(show, "17:00")), to = utcStamp(zurichIso(show, "21:00"));
  const evening = w.rainChance3h.filter((r) => r.at >= from && r.at <= to).map((r) => r.value);
  const chance = evening.length ? Math.max(...evening) : undefined;
  const high = day(w.dailyMaxC, show);
  const before = [day(w.dailyMaxC, addDays(show, -1)), day(w.dailyMaxC, addDays(show, -2))].filter((x): x is number => x !== undefined);
  const drop = high !== undefined && before.length ? Math.max(...before) - high : undefined;
  const reasons: string[] = [];
  if (rain !== undefined && rain >= rule.rain_mm) reasons.push(`rain ${rain} mm on the day`);
  if (chance !== undefined && chance >= rule.chance_pct) reasons.push(`${chance}% chance of rain in the evening`);
  if (drop !== undefined && drop >= rule.drop_c) reasons.push(`high ${high} °C, ${Math.round(drop * 10) / 10} °C below the days before`);
  const facts = `rain ${rain ?? "?"} mm, evening chance ${chance ?? "?"}%, high ${high ?? "?"} °C (before: ${before.join(", ") || "?"})`;
  return { wet: reasons.length > 0, reasons, facts };
}

// ---------- which ad runs ----------

// Long weekend beats wet (the stronger reason to go out); the planner has no wet line, because a
// forecast five days out is not worth a promise.
export function pickWhen(phase: MomentPhase, longWeekend: boolean, wet: boolean, season = false): MomentWhen {
  if (season) return "season";
  if (longWeekend) return "long_weekend";
  if (wet && phase !== "planner") return "wet";
  return "any";
}

// A season line belongs to a show when the show date is inside its season (both ends included).
export function inSeason(season: { from: string; until: string } | undefined, show: string): boolean {
  return !!season && show >= season.from && show <= season.until;
}

// A line runs for a show when the bank marks it live and, for a season line, the show is inside
// its season. A season line whose season was cut short after its ad went into a show's sets
// (the Glühwein lines under the Christmas special of 17 December 2026) is paused there like a
// resting line. Without a show (no Brew within six days) a season line does not count.
export function runsFor(c: { status: string; moment?: { when: string; season?: { from: string; until: string } } }, show: string | null | undefined): boolean {
  if (c.status !== "live") return false;
  return c.moment?.when !== "season" || (!!show && inSeason(c.moment.season, show));
}

// ---------- money ----------

export interface MomentsConfig {
  weekly_envelope_chf: number;          // Cold plus Warm per show week, the old carousel apart
  cold_share: number;                   // 0.7
  split: { planner: number; evergreen: number; tomorrow: number; tonight: number };   // shares of the envelope, sum 1
  wet_boost: number;                    // 1.5 on tomorrow and tonight
  long_weekend_boost: number;           // 1.5 on all three moments
  max_boost: number;                    // 1.75
  floor_chf: number;                    // the smallest daily budget written (Meta's minimum is 0.83)
  old_set_month_chf: number;            // the old carousel's month, for the cap check
  wet_rule?: WetRule;
  postcode_point: string;               // MeteoSwiss point id of the postcode (800100 = 8001 Zürich)
  station_point: string;                // MeteoSwiss station point for the daily high (71 = Zürich Fluntern)
}
export const DAYS: Record<MomentPhase | "evergreen", number> = { planner: 3, evergreen: 7, tomorrow: 1, tonight: 1 };

export interface BudgetPlan { daily: Record<string, number>; week_chf: number; boost: { planner: number; tomorrow: number; tonight: number }; note: string; city_factor: number }
// A window ad set's lifetime budget: the plan's daily amount over the window's days.
export function windowBudgetChf(plan: Pick<BudgetPlan, "daily">, aud: Audience, phase: MomentPhase): number {
  return Math.round(plan.daily[adsetKey(aud, phase)] * DAYS[phase] * 100) / 100;
}
// Daily budgets per ad set key (cold, warm, cold-planner, ...), rounded to 5 Rappen, never under
// the floor. Boosts multiply the moment shares. The cap check: this week as planned plus 3.35
// plain weeks plus the old carousel's month; over the cap, the boosts go back to 1 (the base
// never moves here). A city event (meta-ads/city-events.yml) multiplies the three moment
// budgets by its factor after the boosts; the evergreen sets and the floor stay.
export function budgetPlan(cfg: MomentsConfig, longWeekend: boolean, wet: boolean, monthlyCapChf: number, cityFactor = 1): BudgetPlan {
  const clamp = (x: number) => Math.round(Math.min(x, cfg.max_boost) * cityFactor * 1000) / 1000;
  let boost = {
    planner: clamp(longWeekend ? cfg.long_weekend_boost : 1),
    tomorrow: clamp((longWeekend ? cfg.long_weekend_boost : 1) * (wet ? cfg.wet_boost : 1)),
    tonight: clamp((longWeekend ? cfg.long_weekend_boost : 1) * (wet ? cfg.wet_boost : 1)),
  };
  const build = (b: typeof boost) => {
    const daily: Record<string, number> = {};
    let week = 0;
    for (const aud of AUDIENCES) {
      const share = aud === "cold" ? cfg.cold_share : 1 - cfg.cold_share;
      for (const part of ["evergreen", ...MOMENT_PHASES] as const) {
        const mult = part === "evergreen" ? 1 : b[part];
        const perDay = Math.max(cfg.floor_chf, Math.round((cfg.weekly_envelope_chf * share * cfg.split[part] * mult / DAYS[part]) * 20) / 20);
        daily[part === "evergreen" ? aud : `${aud}-${part}`] = perDay;
        week += perDay * DAYS[part];
      }
    }
    return { daily, week: Math.round(week * 100) / 100 };
  };
  const plain = build({ planner: 1, tomorrow: 1, tonight: 1 }).week;
  let { daily, week } = build(boost);
  let note = "";
  const month = (w: number) => Math.round((w + plain * 3.35 + cfg.old_set_month_chf) * 100) / 100;
  const base = clamp(1);   // the moment budgets with no boost, the city factor included
  if (month(week) > monthlyCapChf && Object.values(boost).some((x) => x > base)) {
    note = `boosts dropped: CHF ${week} this week projects CHF ${month(week)} a month, over the CHF ${monthlyCapChf} cap`;
    boost = { planner: base, tomorrow: base, tonight: base };
    ({ daily, week } = build(boost));
  }
  return { daily, week_chf: week, boost, note, city_factor: cityFactor };
}
