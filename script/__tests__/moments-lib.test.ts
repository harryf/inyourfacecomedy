import { describe, expect, test } from "bun:test";
import { runsFor, aheadShows, budgetPlan, cityEventFor, windowStatusFor, seatsFrom, soldOutCheckDue, soldOutVerdict, csvRows, easter, holidaysFromApi, inSeason, isLongWeekend, nextShow, nthWeekdayOfMonth, openWindow, pickWhen, wetVerdict, windowsFor, zurichHolidays, zurichIso, type CityEvent, type MomentsConfig } from "../lib/moments-lib";

const at = (iso: string) => new Date(iso);
const CFG: MomentsConfig = { weekly_envelope_chf: 91, cold_share: 0.7, split: { planner: 0.2, evergreen: 0.2, tomorrow: 0.2, tonight: 0.4 }, wet_boost: 1.5, long_weekend_boost: 1.5, max_boost: 1.75, floor_chf: 1, old_set_month_chf: 130, postcode_point: "800100", station_point: "71" };

describe("windows", () => {
  test("Zürich offsets follow summer and winter time", () => {
    expect(zurichIso("2026-10-08", "19:30")).toBe("2026-10-08T19:30:00+02:00");
    expect(zurichIso("2026-11-05", "19:30")).toBe("2026-11-05T19:30:00+01:00");
  });
  test("planner Saturday to Monday, tomorrow Wednesday, tonight Thursday until 18:00", () => {
    const w = windowsFor("2026-10-08");
    expect(w.map((x) => [x.phase, x.from, x.until, x.endIso])).toEqual([
      ["planner", "2026-10-03", "2026-10-05", "2026-10-05T23:59:00+02:00"],
      ["tomorrow", "2026-10-07", "2026-10-07", "2026-10-07T23:59:00+02:00"],
      ["tonight", "2026-10-08", "2026-10-08", "2026-10-08T18:00:00+02:00"],
    ]);
  });
  test("the open window at a given moment, and none on Tuesday or after doors", () => {
    expect(openWindow("2026-10-08", at("2026-10-04T08:00:00+02:00"))?.phase).toBe("planner");
    expect(openWindow("2026-10-08", at("2026-10-06T07:30:00+02:00"))).toBeNull();
    expect(openWindow("2026-10-08", at("2026-10-07T07:30:00+02:00"))?.phase).toBe("tomorrow");
    expect(openWindow("2026-10-08", at("2026-10-08T07:30:00+02:00"))?.phase).toBe("tonight");
    expect(openWindow("2026-10-08", at("2026-10-08T19:45:00+02:00"))).toBeNull();
  });
  test("next show: today's counts until 18:00, nothing further than six days", () => {
    const ev = [{ show: "comedybrew", date: "2026-10-08" }, { show: "comedybrew", date: "2026-10-15" }, { show: "other", date: "2026-10-06" }];
    expect(nextShow(ev, at("2026-10-04T09:00:00+02:00"))).toBe("2026-10-08");
    expect(nextShow(ev, at("2026-10-08T17:30:00+02:00"))).toBe("2026-10-08");
    expect(nextShow(ev, at("2026-10-08T18:00:00+02:00"))).toBeNull();     // the window has ended and the 15th is seven days out
    expect(nextShow(ev, at("2026-10-09T09:00:00+02:00"))).toBe("2026-10-15");
    expect(nextShow([{ show: "comedybrew", date: "2026-10-15" }], at("2026-10-04T09:00:00+02:00"))).toBeNull();
  });
});

describe("--ahead: shows whose sets are made early", () => {
  const cal = ["2026-11-19", "2026-12-03", "2026-12-24"];
  const now = at("2026-11-14T13:00:00+01:00");
  test("takes calendar dates after today, sorted and deduplicated", () => {
    expect(aheadShows("2026-12-24, 2026-12-03,2026-12-03", cal, now)).toEqual(["2026-12-03", "2026-12-24"]);
  });
  test("refuses a date off the calendar, a malformed one, today, or nothing", () => {
    expect(() => aheadShows("2026-12-10", cal, now)).toThrow(/no Comedy Brew on 2026-12-10/);
    expect(() => aheadShows("3 Dec", cal, now)).toThrow(/not a date/);
    expect(() => aheadShows("2026-11-14", ["2026-11-14"], now)).toThrow(/not ahead/);
    expect(() => aheadShows("", cal, now)).toThrow(/one or more/);
  });
});

describe("holidays", () => {
  test("Easter and the computed Zürich list", () => {
    expect(easter(2026)).toBe("2026-04-05");
    expect(easter(2027)).toBe("2027-03-28");
    expect(zurichHolidays(2027)).toContain("2027-03-26");     // Good Friday
    expect(zurichHolidays(2027)).toContain("2027-05-06");     // Ascension
  });
  test("API rows: nationwide and CH-ZH count, city-only ones do not", () => {
    const rows = [
      { startDate: "2026-12-25", nationwide: true },
      { startDate: "2027-03-26", nationwide: false, subdivisions: [{ code: "CH-BE" }, { code: "CH-ZH" }] },
      { startDate: "2027-04-19", nationwide: false, subdivisions: [{ code: "CH-ZH-ZH-ZH" }] },
    ];
    expect(holidaysFromApi(rows)).toEqual(["2026-12-25", "2027-03-26"]);
  });
  test("long weekend = the Friday after the show is a holiday", () => {
    expect(isLongWeekend("2026-12-31", ["2027-01-01"])).toBe(true);
    expect(isLongWeekend("2026-10-08", ["2027-01-01"])).toBe(false);
  });
});

describe("weather", () => {
  const csv = (rows: [string, string, number][]) => "point_id;point_type_id;Date;x\n" + rows.map(([p, d, v]) => `${p};2;${d};${v}`).join("\n");
  test("rows for one point only", () => {
    expect(csvRows(csv([["800100", "202610080000", 16.2], ["8001000", "202610080000", 9], ["71", "202610080000", 1]]), "800100")).toEqual([{ at: "202610080000", value: 16.2 }]);
  });
  test("this week's numbers make Thursday wet on rain and on the drop", () => {
    const v = wetVerdict("2026-10-08", {
      dailyRainMm: [{ at: "202610080000", value: 16.2 }],
      rainChance3h: [{ at: "202610081500", value: 49 }, { at: "202610081600", value: 63 }, { at: "202610081900", value: 53 }, { at: "202610082000", value: 53 }],
      dailyMaxC: [{ at: "202610060000", value: 19.6 }, { at: "202610070000", value: 20.8 }, { at: "202610080000", value: 14.1 }],
    });
    expect(v.wet).toBe(true);
    expect(v.reasons).toEqual(["rain 16.2 mm on the day", "63% chance of rain in the evening", "high 14.1 °C, 6.7 °C below the days before"]);
  });
  test("a dry, mild day is not wet; missing data is not wet", () => {
    expect(wetVerdict("2026-10-08", { dailyRainMm: [{ at: "202610080000", value: 0.4 }], rainChance3h: [{ at: "202610081600", value: 20 }], dailyMaxC: [{ at: "202610070000", value: 21 }, { at: "202610080000", value: 20 }] }).wet).toBe(false);
    expect(wetVerdict("2026-10-08", { dailyRainMm: [], rainChance3h: [], dailyMaxC: [] }).wet).toBe(false);
  });
});

describe("picking and money", () => {
  test("long weekend beats wet; the planner never goes wet", () => {
    expect(pickWhen("tonight", true, true)).toBe("long_weekend");
    expect(pickWhen("tonight", false, true)).toBe("wet");
    expect(pickWhen("planner", false, true)).toBe("any");
    expect(pickWhen("tomorrow", false, false)).toBe("any");
  });
  test("a season line beats every condition; its season holds both ends", () => {
    expect(pickWhen("tonight", true, true, true)).toBe("season");
    expect(pickWhen("tomorrow", false, false, true)).toBe("season");
    const s = { from: "2026-10-26", until: "2026-11-01" };
    expect(["2026-10-25", "2026-10-26", "2026-10-29", "2026-11-01", "2026-11-05"].map((d) => inSeason(s, d))).toEqual([false, true, true, true, false]);
    expect(inSeason(undefined, "2026-10-29")).toBe(false);
  });
  test("plain week: 70/30 and the curve, about the envelope", () => {
    const p = budgetPlan(CFG, false, false, 600);
    expect(p.daily).toEqual({ cold: 1.8, "cold-planner": 4.25, "cold-tomorrow": 12.75, "cold-tonight": 25.5, warm: 1, "warm-planner": 1.8, "warm-tomorrow": 5.45, "warm-tonight": 10.9 });
    expect(p.week_chf).toBeCloseTo(92.35, 2);     // the warm evergreen floor (CHF 1, not 0.78) adds 1.54
  });
  test("wet lifts tomorrow and tonight by half; both conditions cap at 1.75", () => {
    expect(budgetPlan(CFG, false, true, 600).daily["cold-tonight"]).toBe(38.2);
    const both = budgetPlan(CFG, true, true, 600);
    expect(both.boost).toEqual({ planner: 1.5, tomorrow: 1.75, tonight: 1.75 });
  });
  test("over the monthly cap the boosts go, never the base", () => {
    const p = budgetPlan(CFG, true, true, 450);
    expect(p.boost).toEqual({ planner: 1, tomorrow: 1, tonight: 1 });
    expect(p.note).toMatch(/boosts dropped/);
  });
});

describe("Harry's 2026-10-04 rule: the long weekend 'tomorrow' line runs on the Wednesday only", () => {
  test("its ad set's window is the Wednesday alone, ending 23:59, and only a holiday Friday picks it", () => {
    const tomorrow = windowsFor("2026-12-31").find((w) => w.phase === "tomorrow")!;
    expect([tomorrow.from, tomorrow.until, tomorrow.endIso]).toEqual(["2026-12-30", "2026-12-30", "2026-12-30T23:59:00+01:00"]);
    expect(openWindow("2026-12-31", at("2026-12-29T09:00:00+01:00"))).toBeNull();               // Tuesday: nothing
    expect(openWindow("2026-12-31", at("2026-12-30T07:00:00+01:00"))?.phase).toBe("tomorrow");  // Wednesday
    expect(openWindow("2026-12-31", at("2026-12-31T07:00:00+01:00"))?.phase).toBe("tonight");   // Thursday: tonight, not tomorrow
    expect(pickWhen("tomorrow", isLongWeekend("2026-12-31", ["2027-01-01"]), false)).toBe("long_weekend");
    expect(pickWhen("tomorrow", isLongWeekend("2026-10-08", ["2027-01-01"]), false)).toBe("any");
  });
});

describe("per-week window ad sets (lifetime budget, scheduled on Meta; 2026-10-09)", () => {
  const { windowFor, windowAdsetName, windowStart, windowBudgetChf, migrateState, orphanWindows, PERSISTENT_PHASES, WINDOWED_PHASES } = require("../lib/moments-lib");
  test("every window carries its start at 00:00 Zürich time", () => {
    expect(windowsFor("2026-10-15").map((w) => [w.phase, w.startIso])).toEqual([
      ["planner", "2026-10-10T00:00:00+02:00"], ["tomorrow", "2026-10-14T00:00:00+02:00"], ["tonight", "2026-10-15T00:00:00+02:00"],
    ]);
    expect(windowFor("2026-11-05", "tonight").startIso).toBe("2026-11-05T00:00:00+01:00");
    expect(PERSISTENT_PHASES).toEqual(["planner"]);
    expect(WINDOWED_PHASES).toEqual(["tomorrow", "tonight"]);
  });
  test("the name on Meta carries the show date; the lifetime budget is the plan's day", () => {
    expect(windowAdsetName("cold", "tonight", "2026-10-15")).toBe("cold-tonight 2026-10-15");
    const plan = budgetPlan(CFG, false, true, 600);
    expect(windowBudgetChf(plan, "cold", "tonight")).toBe(38.2);
    expect(windowBudgetChf(plan, "warm", "tomorrow")).toBe(8.2);
  });
  test("start_time only while the start is ahead; nothing for an ended window", () => {
    const w = windowFor("2026-10-15", "tonight");
    expect(windowStart(w, at("2026-10-09T12:30:00+02:00"))).toEqual({ start_time: "2026-10-15T00:00:00+02:00" });
    expect(windowStart(w, at("2026-10-15T07:30:00+02:00"))).toEqual({});
    expect(windowStart(w, at("2026-10-15T18:00:00+02:00"))).toBe("ended");
    expect(windowStart(w, at("2026-10-16T07:30:00+02:00"))).toBe("ended");
  });
  test("the 4 October state migrates once: tomorrow and tonight sets retire, creatives are kept, planner stays", () => {
    const s = {
      adsets: { "cold-planner": "p1", "cold-tomorrow": "t1", "cold-tonight": "n1", "warm-planner": "p2" },
      ads: { "cold-C18": { ad_id: "a1", creative_id: "c1", adset: "cold-planner", phase: "planner", when: "any" }, "cold-C22": { ad_id: "a2", creative_id: "c2", adset: "cold-tomorrow", phase: "tomorrow", when: "wet" } },
    };
    expect(migrateState(s)).toBe(true);
    expect(s.adsets).toEqual({ "cold-planner": "p1", "warm-planner": "p2" });
    expect(s.retired_adsets).toEqual({ "cold-tomorrow": "t1", "cold-tonight": "n1" });
    expect(s.retired_ads).toEqual({ "cold-C22": { ad_id: "a2", adset: "cold-tomorrow" } });
    expect(s.creatives).toEqual({ "cold-C18": "c1", "cold-C22": "c2" });
    expect(s.windows).toEqual({});
    expect(migrateState(s)).toBe(false);
  });
  test("window sets of a show that left the calendar are orphans until their window ends", () => {
    const set = (end: string) => ({ adset_id: "x", name: "n", start: "s", end, ads: {} });
    const s = { adsets: {}, ads: {}, windows: { "2026-10-15": { "cold-tonight": set("2026-10-15T18:00:00+02:00") }, "2026-10-08": { "cold-tonight": set("2026-10-08T18:00:00+02:00") } } };
    expect(orphanWindows(s, ["2026-10-15"], at("2026-10-09T12:30:00+02:00"))).toEqual([]);
    expect(orphanWindows(s, ["2026-10-22"], at("2026-10-09T12:30:00+02:00")).map((o) => o.show)).toEqual(["2026-10-15"]);
    expect(orphanWindows(s, [], at("2026-10-15T18:00:00+02:00"))).toEqual([]);
  });
});

describe("city events (2026-11-19: the Lucy lights night sold nothing)", () => {
  const LUCY: CityEvent = { name: "Lucy", rule: { month: 11, weekday: 4, nth: -2 }, factor: 0.25 };
  test("the second-to-last Thursday of November, year by year", () => {
    expect(nthWeekdayOfMonth(2025, LUCY.rule!)).toBe("2025-11-20");
    expect(nthWeekdayOfMonth(2026, LUCY.rule!)).toBe("2026-11-19");
    expect(nthWeekdayOfMonth(2027, LUCY.rule!)).toBe("2027-11-18");
    expect(nthWeekdayOfMonth(2028, LUCY.rule!)).toBe("2028-11-23");
  });
  test("counting from the front and the back, Mondays and Sundays included", () => {
    expect(nthWeekdayOfMonth(2026, { month: 11, weekday: 1, nth: 1 })).toBe("2026-11-02");
    expect(nthWeekdayOfMonth(2026, { month: 11, weekday: 7, nth: -1 })).toBe("2026-11-29");
    expect(nthWeekdayOfMonth(2026, { month: 2, weekday: 7, nth: 1 })).toBe("2026-02-01");
    expect(() => nthWeekdayOfMonth(2026, { month: 2, weekday: 7, nth: 5 })).toThrow();
  });
  test("a show on the rule's date gets the event, any other Thursday none", () => {
    expect(cityEventFor("2026-11-19", [LUCY])?.name).toBe("Lucy");
    expect(cityEventFor("2027-11-18", [LUCY])?.name).toBe("Lucy");
    expect(cityEventFor("2026-11-12", [LUCY])).toBeNull();
    expect(cityEventFor("2026-11-26", [LUCY])).toBeNull();
    expect(cityEventFor("2026-11-19", [])).toBeNull();
  });
  test("explicit dates win over the rule for their year, the rule still holds for other years", () => {
    const pinned: CityEvent = { ...LUCY, dates: ["2026-11-26"] };
    expect(cityEventFor("2026-11-26", [pinned])?.name).toBe("Lucy");
    expect(cityEventFor("2026-11-19", [pinned])).toBeNull();
    expect(cityEventFor("2027-11-18", [pinned])?.name).toBe("Lucy");
    const datesOnly: CityEvent = { name: "Street Parade eve", dates: ["2027-08-12"], factor: 0.5 };
    expect(cityEventFor("2027-08-12", [datesOnly])?.factor).toBe(0.5);
    expect(cityEventFor("2026-08-13", [datesOnly])).toBeNull();
  });
  test("the factor cuts the three moment budgets, leaves evergreen, keeps the floor", () => {
    const plain = budgetPlan(CFG, false, false, 600);
    const cut = budgetPlan(CFG, false, false, 600, 0.25);
    expect(cut.city_factor).toBe(0.25);
    expect(cut.boost).toEqual({ planner: 0.25, tomorrow: 0.25, tonight: 0.25 });
    expect(cut.daily.cold).toBe(plain.daily.cold);
    expect(cut.daily.warm).toBe(plain.daily.warm);
    expect(cut.daily["cold-tonight"]).toBeCloseTo(plain.daily["cold-tonight"] * 0.25, 1);
    expect(cut.daily["cold-planner"]).toBeCloseTo(plain.daily["cold-planner"] * 0.25, 1);
    for (const v of Object.values(cut.daily)) expect(v).toBeGreaterThanOrEqual(CFG.floor_chf);
    expect(cut.week_chf).toBeLessThan(plain.week_chf);
  });
  test("a wet Lucy night: the wet boost and the factor multiply, the cap fallback keeps the factor", () => {
    const wet = budgetPlan(CFG, false, true, 600, 0.25);
    expect(wet.boost.tonight).toBe(0.375);
    expect(wet.boost.planner).toBe(0.25);
    const capped = budgetPlan(CFG, true, true, 1, 0.25);
    expect(capped.boost).toEqual({ planner: 0.25, tomorrow: 0.25, tonight: 0.25 });
    expect(budgetPlan(CFG, false, false, 600).city_factor).toBe(1);
  });
});

describe("which lines run for a show", () => {
  const season = { from: "2026-11-27", until: "2026-12-16" };
  test("a live line runs; a season line only for a show inside its season", () => {
    expect(runsFor({ status: "live", moment: { when: "any" } }, "2026-12-17")).toBe(true);
    expect(runsFor({ status: "resting", moment: { when: "any" } }, "2026-12-17")).toBe(false);
    expect(runsFor({ status: "live", moment: { when: "season", season } }, "2026-12-10")).toBe(true);
    expect(runsFor({ status: "live", moment: { when: "season", season } }, "2026-12-17")).toBe(false);
    expect(runsFor({ status: "live", moment: { when: "season", season: { from: "2026-12-17", until: "2026-12-17" } } }, "2026-12-17")).toBe(true);
    expect(runsFor({ status: "live", moment: { when: "season", season } }, null)).toBe(false);
    expect(runsFor({ status: "live" }, null)).toBe(true);
  });
});

describe("sold-out night", () => {
  const sold: CityEvent = { name: "Sold out", factor: 1, dates: ["2026-12-31"], sold_out: true };
  const cats = [{ id: "1", totalNumberOfTickets: 30 }, { id: "2", parentId: "1", totalNumberOfTickets: 0 }];
  const order = (live: number, cancelled = 0) => ({ tickets: [...Array(live).fill({ categoryId: "1" }), ...Array(cancelled).fill({ categoryId: "1", cancelled: true })] });
  test("Eventfrog is asked on the show day and the two days before", () => {
    expect(soldOutCheckDue("2026-12-31", "2026-12-31")).toBe(true);
    expect(soldOutCheckDue("2026-12-29", "2026-12-31")).toBe(true);
    expect(soldOutCheckDue("2026-12-28", "2026-12-31")).toBe(false);
    expect(soldOutCheckDue("2027-01-01", "2026-12-31")).toBe(false);
  });
  test("seats: one pool, cancelled tickets free their seat", () => {
    expect(seatsFrom(cats, [order(28), order(2, 1)])).toEqual({ capacity: 30, tickets: 30 });
    expect(seatsFrom(cats, [order(2, 3)])).toEqual({ capacity: 30, tickets: 2 });
    expect(seatsFrom(cats, [order(5)], 4)).toEqual({ capacity: 4, tickets: 5 });
    expect(seatsFrom([], [])).toEqual({ capacity: 0, tickets: 0 });
  });
  test("verdict: full is yes, one seat left is no, no capacity is unknown", () => {
    expect(soldOutVerdict({ capacity: 30, tickets: 30 })).toBe("yes");
    expect(soldOutVerdict({ capacity: 30, tickets: 31 })).toBe("yes");
    expect(soldOutVerdict({ capacity: 30, tickets: 29 })).toBe("no");
    expect(soldOutVerdict({ capacity: 0, tickets: 0 })).toBe("unknown");
    expect(soldOutVerdict(null)).toBe("unknown");
  });
  test("ad set status: off when sold out, back on when a seat frees up, untouched on a failed read", () => {
    expect(windowStatusFor(null, "yes", "ACTIVE")).toBe("PAUSED");
    expect(windowStatusFor(null, "no", "PAUSED")).toBe("ACTIVE");
    expect(windowStatusFor(null, "not_checked", "PAUSED")).toBe("ACTIVE");
    expect(windowStatusFor(null, "unknown", "PAUSED")).toBe("PAUSED");
    expect(windowStatusFor(null, "unknown", "ACTIVE")).toBe("ACTIVE");
  });
  test("the hand switch in city-events.yml wins over seats left", () => {
    expect(windowStatusFor(cityEventFor("2026-12-31", [sold]), "no", "ACTIVE")).toBe("PAUSED");
    expect(windowStatusFor(cityEventFor("2027-01-07", [sold]), "no", "ACTIVE")).toBe("ACTIVE");
    expect(windowStatusFor({ name: "Lucy", factor: 0.25, dates: ["2026-11-19"] }, "not_checked", "ACTIVE")).toBe("ACTIVE");
  });
});
