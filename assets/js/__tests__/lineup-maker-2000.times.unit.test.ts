// Unit tests for the set-times solver in assets/js/lineup-maker-2000.js:
// fitTimes (minutes per act and host spot), arrange (the proposed running order),
// placeAct (a late addition), the URL helpers and the WhatsApp text.
import { describe, expect, test } from "bun:test";

type Act = { id: string; pri: number; want?: number; star?: boolean };
type Row = { kind: string; id?: string; key?: string; half?: number; at: number; min: number; pinned?: boolean; squeezed?: boolean };
type Fit = { mins: Record<string, number>; rows: Row[]; start: number; endAt: number; over: number; squeezed: number };
const lm = require("../lineup-maker-2000.js") as {
  fitTimes: (p: { shape: string; halves: Act[][]; start: number; end: number; brk: number; gap: number; pins?: Record<string, number> }) => Fit;
  arrange: (acts: Act[], shape: string, split: boolean, gap: number) => { halves: string[][]; stars: string[] };
  placeAct: (halves: Act[][], act: Act, shape: string, gap: number) => string[][];
  parseHHMM: (s: string) => number | null;
  fmtClock: (m: number) => string;
  defaultWindow: (stage: string | undefined, s: string, e: string) => { start: number; end: number; brk: number; gap: number };
  splitTimed: (s: string) => { key: string; min: number | null };
  parseTimed: (s: string | null) => { keys: string[]; mins: Record<string, number> };
  buildTimed: (keys: string[], mins: Record<string, number> | null) => string;
  parseOpen: (s: string | null) => Record<string, number>;
  buildOpen: (mins: Record<string, number> | null) => string;
  priNum: (p: unknown) => number;
  shapeNames: () => string[];
  shapeDef: (n: string) => { host: number[][] } | null;
  orderText: (m: unknown) => string;
};

const H = (id: string, want = 0): Act => ({ id, pri: 3, want });
const M = (id: string, want = 0): Act => ({ id, pri: 2, want });
const L = (id: string, want = 0): Act => ({ id, pri: 1, want });
const BREW = { shape: "brew", start: 19 * 60 + 50, end: 22 * 60, brk: 15, gap: 1 };
const byId = (acts: Act[]) => Object.fromEntries(acts.map((a) => [a.id, a]));
const asActs = (ids: string[][], all: Act[]) => ids.map((h) => h.map((id) => byId(all)[id]));

describe("fitTimes • Comedy Brew", () => {
  const h1 = [M("m1"), L("l1"), L("l2"), L("l3"), L("l4"), M("m2"), M("m3")];
  const h2 = [H("h1"), H("h2"), H("h3"), H("h4")];

  test("5 minute spots, 7 for the opener and closer, 10 after the break, host inside 10 to 15, ends on time", () => {
    const fit = lm.fitTimes({ ...BREW, halves: [h1, h2] });
    expect(h1.map((a) => fit.mins[a.id])).toEqual([7, 5, 5, 5, 5, 5, 7]);
    expect(h2.map((a) => fit.mins[a.id])).toEqual([10, 10, 10, 10]);
    expect(fit.mins["@1"]).toBe(13);
    expect(fit.mins["@2"]).toBe(12);
    expect(fit.over).toBe(0);
    expect(lm.fmtClock(fit.endAt)).toBe("22:00");
    expect(fit.squeezed).toBe(0);
  });

  test("a Low act gets 5 even as opener, closer or after the break", () => {
    const fit = lm.fitTimes({ ...BREW, halves: [[L("a"), M("b"), L("c")], [L("d"), H("e")]] });
    expect([fit.mins.a, fit.mins.b, fit.mins.c, fit.mins.d, fit.mins.e]).toEqual([5, 5, 5, 5, 10]);
  });

  test("the timeline starts at the start, counts the break and a changeover after each act", () => {
    const fit = lm.fitTimes({ ...BREW, halves: [[M("a"), M("b")], [H("c")]] });
    const rows = fit.rows;
    expect(rows.map((r) => r.kind)).toEqual(["host", "act", "act", "break", "host", "act"]);
    expect(rows[0].at).toBe(BREW.start);
    expect(rows[1].at).toBe(BREW.start + 15);            // host at the most: plenty of room
    expect(rows[2].at).toBe(rows[1].at + 7 + 1);
    expect(rows[3].at).toBe(rows[2].at + 7 + 1);
    expect(rows[4].at).toBe(rows[3].at + 15);
    expect(fit.over).toBeLessThan(0);                    // spare time is reported, not hidden
  });

  test("too long: host to 10 first, then first-half 7s to 5, then second-half 10s to 7", () => {
    const first = [M("m1"), L("l1"), L("l2"), L("l3"), L("l4"), L("l5"), L("l6"), L("l7"), L("l8"), M("m2")];
    const fit = lm.fitTimes({ ...BREW, halves: [first, h2] });
    expect(fit.mins["@1"]).toBe(10);
    expect(fit.mins["@2"]).toBe(10);
    expect(first.map((a) => fit.mins[a.id])).toEqual([5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
    expect(h2.map((a) => fit.mins[a.id])).toEqual([7, 7, 7, 10]);   // the closer of the show is last to lose time
    expect(fit.over).toBe(0);
    expect(fit.squeezed).toBe(5);
  });

  test("one step is enough: only the first-half closer drops to 5", () => {
    // 8 first-half acts, 4 after the break and a minute less: 2 over with the host at 10
    const first = [M("m1"), L("l1"), L("l2"), L("l3"), L("l4"), L("l5"), L("l6"), M("m2")];
    const fit = lm.fitTimes({ ...BREW, halves: [first, h2], end: 22 * 60 - 1 });
    expect(fit.mins.m2).toBe(5);
    expect(fit.mins.m1).toBe(7);
    expect(h2.map((a) => fit.mins[a.id])).toEqual([10, 10, 10, 10]);
    expect(fit.over).toBeLessThanOrEqual(0);
  });

  test("when nothing more can give, the minutes over are reported", () => {
    const many = Array.from({ length: 24 }, (_, i) => L("x" + i));
    const fit = lm.fitTimes({ ...BREW, halves: [many.slice(0, 12), many.slice(12)] });
    expect(fit.over).toBe(24 * 6 + 15 + 20 - 130);
    expect(fit.mins["@1"]).toBe(10);
  });

  test("a pinned time survives, for an act and for the host", () => {
    const fit = lm.fitTimes({ ...BREW, halves: [h1, h2], pins: { m1: 12, "@2": 5, h4: 20 } });
    expect(fit.mins.m1).toBe(12);
    expect(fit.mins["@2"]).toBe(5);
    expect(fit.mins.h4).toBe(20);
    expect(fit.rows.find((r) => r.id === "m1")!.pinned).toBe(true);
    // and a pin is never squeezed, however long the show gets
    const many = Array.from({ length: 12 }, (_, i) => L("x" + i));
    expect(lm.fitTimes({ ...BREW, halves: [[M("p"), ...many], h2], pins: { p: 9 } }).mins.p).toBe(9);
  });
});

describe("fitTimes • other shapes", () => {
  test("even: every act gets the same, the largest spot that fits", () => {
    const acts = ["a", "b", "c", "d", "e", "f", "g", "h"].map((x) => M(x));
    const fit = lm.fitTimes({ shape: "even", halves: [acts.slice(0, 4), acts.slice(4)], start: 1200, end: 1320, brk: 15, gap: 1 });
    const set = new Set(acts.map((a) => fit.mins[a.id]));
    expect(set.size).toBe(1);
    expect(fit.mins.a).toBe(10);          // 8 x 10 + 8 + 15 + host 10 = 113, 12 would be 129
    expect(fit.over).toBeLessThanOrEqual(0);
    expect(fit.mins["@1"]).toBeGreaterThanOrEqual(5);
    expect(fit.mins["@1"]).toBeLessThanOrEqual(10);
  });

  test("even, straight through: one host spot, no break", () => {
    const fit = lm.fitTimes({ shape: "even", halves: [[M("a"), M("b"), M("c")]], start: 1200, end: 1290, brk: 15, gap: 1 });
    expect(fit.rows.some((r) => r.kind === "break")).toBe(false);
    expect(fit.mins["@2"]).toBeUndefined();
    expect(fit.mins.a).toBe(15);
  });

  test("bill: two openers on 15, a break, the headliner on 30", () => {
    const fit = lm.fitTimes({ shape: "bill", halves: [[M("o1"), M("o2")], [{ id: "hd", pri: 3, star: true }]], start: 1200, end: 1320, brk: 15, gap: 1 });
    expect([fit.mins.o1, fit.mins.o2, fit.mins.hd]).toEqual([15, 15, 30]);
    expect(fit.over).toBeLessThanOrEqual(0);
  });

  test("double: two 30 minute sets, each opened by a short spot", () => {
    const fit = lm.fitTimes({ shape: "double", halves: [[{ id: "y", pri: 3, star: true }], [{ id: "x", pri: 3, star: true }]], start: 1200, end: 1320, brk: 15, gap: 1 });
    expect([fit.mins.y, fit.mins.x]).toEqual([30, 30]);
    expect(fit.mins["@1"]).toBeGreaterThanOrEqual(5);
    expect(fit.mins["@2"]).toBeLessThanOrEqual(10);
  });

  test("every shape names its host range for both halves", () => {
    for (const n of lm.shapeNames()) expect(lm.shapeDef(n)!.host.length).toBe(2);
    expect(lm.shapeDef("nope")).toBeNull();
  });
});

describe("arrange", () => {
  const bill = [L("l1"), H("h1"), M("m1"), L("l2"), H("h2"), M("m2"), L("l3"), H("h3"), M("m3"), L("l4"), H("h4")];

  test("brew: Low acts before the break, the strong flexible acts after it, halves balanced", () => {
    const r = lm.arrange(bill, "brew", true, 1);
    expect(r.halves[1].slice().sort()).toEqual(["h1", "h2", "h3", "h4"]);
    expect(r.halves[0].length).toBe(7);
    for (const l of ["l1", "l2", "l3", "l4"]) expect(r.halves[0]).toContain(l);
  });

  test("brew: each half opens on a strong act and the first half closes on one", () => {
    const r = lm.arrange(bill, "brew", true, 1);
    expect(r.halves[0][0]).toBe("m1");
    expect(r.halves[0][r.halves[0].length - 1]).toBe("m3");   // among equals the last picked closes
    expect(byId(bill)[r.halves[1][0]].pri).toBe(3);
  });

  test("brew: a wish for a half is kept, except a Low act asking for the second", () => {
    const acts = [H("early", 1), M("late", 2), L("newbie", 2), H("x"), M("y"), L("z")];
    const r = lm.arrange(acts, "brew", true, 1);
    expect(r.halves[0]).toContain("early");
    expect(r.halves[1]).toContain("late");
    expect(r.halves[0]).toContain("newbie");
  });

  test("brew: the proposed order fits a normal night without squeezing", () => {
    const r = lm.arrange(bill, "brew", true, 1);
    const fit = lm.fitTimes({ ...BREW, halves: asActs(r.halves, bill) });
    expect(fit.over).toBeLessThanOrEqual(0);
    expect(fit.squeezed).toBe(0);
  });

  test("even: strength in both halves, the strongest closes the show", () => {
    const acts = [M("a"), H("b"), M("c"), H("d"), M("e"), H("f")];
    const r = lm.arrange(acts, "even", true, 1);
    expect(r.halves[0].length).toBe(3);
    expect(r.halves).toEqual([["b", "a", "c"], ["d", "e", "f"]]);
  });

  test("straight through: second strongest opens, strongest closes", () => {
    const r = lm.arrange([M("a"), H("b"), L("c"), H("d")], "even", false, 1);
    expect(r.halves.length).toBe(1);
    expect(r.halves[0]).toEqual(["b", "a", "c", "d"]);
  });

  test("equal acts stay in the order they were picked", () => {
    const acts = ["a", "b", "c", "d", "e"].map((x) => M(x));
    expect(lm.arrange(acts, "even", true, 1).halves).toEqual([["a", "b"], ["c", "d", "e"]]);
    expect(lm.arrange(acts, "even", false, 1).halves).toEqual([["a", "b", "c", "d", "e"]]);
    expect(lm.arrange(acts.map((a) => ({ ...a, pri: 1 })), "brew", true, 1).halves).toEqual([["a", "b", "c", "d", "e"], []]);
  });

  test("bill: the strongest act becomes the headliner, alone after the break; a chosen star wins", () => {
    const r = lm.arrange([M("a"), H("b"), M("c")], "bill", true, 1);
    expect(r.stars).toEqual(["b"]);
    expect(r.halves).toEqual([["a", "c"], ["b"]]);
    const r2 = lm.arrange([M("a"), H("b"), { id: "c", pri: 2, star: true }], "bill", true, 1);
    expect(r2.stars).toEqual(["c"]);
    expect(r2.halves[1]).toEqual(["c"]);
  });

  test("double: one headliner per half, the stronger one closes", () => {
    const r = lm.arrange([M("a"), H("b")], "double", true, 1);
    expect(r.halves).toEqual([["a"], ["b"]]);
    expect(r.stars.slice().sort()).toEqual(["a", "b"]);
  });

  test("an empty or single bill does not throw", () => {
    expect(lm.arrange([], "brew", true, 1).halves).toEqual([[], []]);
    expect(lm.arrange([H("a")], "brew", true, 1).halves.flat()).toEqual(["a"]);
    expect(lm.arrange([H("a")], "bill", true, 1).halves.flat()).toEqual(["a"]);
  });
});

describe("placeAct • a drop-in", () => {
  const halves = [[M("m1"), L("l1"), M("m2")], [H("h1"), H("h2"), H("h3")]];
  test("nobody else moves and the closer stays the closer", () => {
    const r = lm.placeAct(halves, L("new"), "brew", 1);
    expect(r[0]).toEqual(["m1", "l1", "new", "m2"]);
    expect(r[1]).toEqual(["h1", "h2", "h3"]);
  });
  test("a wish for the second half is kept for an experienced act", () => {
    expect(lm.placeAct(halves, H("new", 2), "brew", 1)[1]).toEqual(["h1", "h2", "new", "h3"]);
  });
  test("a flexible experienced act goes to the shorter half", () => {
    expect(lm.placeAct(halves, H("new"), "brew", 1)[0]).toContain("new");
  });
  test("straight through: before the closer", () => {
    expect(lm.placeAct([[M("a"), M("b")]], M("new"), "even", 1)).toEqual([["a", "new", "b"]]);
  });
});

describe("URL helpers", () => {
  test("parseHHMM and fmtClock", () => {
    expect(lm.parseHHMM("1950")).toBe(1190);
    expect(lm.parseHHMM("19:50")).toBe(1190);
    expect(lm.parseHHMM("2500")).toBeNull();
    expect(lm.parseHHMM("")).toBeNull();
    expect(lm.fmtClock(1190)).toBe("19:50");
    expect(lm.fmtClock(1445)).toBe("00:05");
  });
  test("defaultWindow: the post's stage start wins over Eventfrog's (doors), the end comes from the calendar", () => {
    expect(lm.defaultWindow("19:50", "2026-12-03T19:30:00+01:00", "2026-12-03T22:00:00+01:00")).toEqual({ start: 1190, end: 1320, brk: 15, gap: 1 });
    expect(lm.defaultWindow("", "2026-12-03T19:30:00+01:00", "")).toEqual({ start: 1170, end: 1290, brk: 15, gap: 1 });
    expect(lm.defaultWindow(undefined, "", "")).toEqual({ start: 1200, end: 1320, brk: 15, gap: 1 });
  });
  test("a bill list round-trips with the minutes on each name, guests included", () => {
    const mins = { "@1": 12, woocash: 7, "guest:Bob Smith": 5, "j.doe": 7.5 };
    const keys = ["woocash", "guest:Bob Smith", "plain", "j.doe"];
    const s = lm.buildTimed(keys, mins);
    expect(s).toBe("woocash:7,guest%3ABob%20Smith:5,plain,j.doe:7.5");
    expect(lm.parseTimed(new URLSearchParams("first=" + s).get("first"))).toEqual({ keys, mins: { woocash: 7, "guest:Bob Smith": 5, "j.doe": 7.5 } });
    expect(lm.buildTimed(keys, null)).toBe("woocash,guest%3ABob%20Smith,plain,j.doe");
  });
  test("the minutes are optional, and only a number after the last colon counts", () => {
    expect(lm.parseTimed("a,b:5, c ,,d:x")).toEqual({ keys: ["a", "b", "c", "d:x"], mins: { b: 5 } });
    expect(lm.splitTimed("guest:007")).toEqual({ key: "guest:007", min: null });      // a guest called 007, not seven minutes
    expect(lm.splitTimed("guest:007:5")).toEqual({ key: "guest:007", min: 5 });
    expect(lm.splitTimed("b:999")).toEqual({ key: "b", min: null });
    expect(lm.parseTimed(null)).toEqual({ keys: [], mins: {} });
  });
  test("open= carries the two opening spots, either one may be blank", () => {
    expect(lm.buildOpen({ "@1": 13, "@2": 12, a: 5 })).toBe("13,12");
    expect(lm.buildOpen({ "@1": 13 })).toBe("13");
    expect(lm.buildOpen({ "@2": 12 })).toBe(",12");
    expect(lm.buildOpen({ a: 5 })).toBe("");
    expect(lm.parseOpen("13,12")).toEqual({ "@1": 13, "@2": 12 });
    expect(lm.parseOpen(",12")).toEqual({ "@2": 12 });
    expect(lm.parseOpen("x,-3,9")).toEqual({});
    expect(lm.parseOpen(null)).toEqual({});
  });
  test("priNum: guests and blanks count as Low", () => {
    expect([lm.priNum("High"), lm.priNum("medium"), lm.priNum("Low"), lm.priNum(null), lm.priNum("")]).toEqual([3, 2, 1, 1, 1]);
  });
});

describe("orderText", () => {
  const halves = [[{ name: "Aaa", min: 7 }, { name: "Bbb", min: 5 }], [{ name: "Ccc", star: true, min: 10 }]];
  test("without times it is the text the tool always made", () => {
    expect(lm.orderText({ title: "Comedy Brew", when: "Thu · 3 Dec", hostLine: "Host: Harry", split: true, halves, fit: null })).toBe(
      "🎤 Comedy Brew - Thu · 3 Dec\nHost: Harry\n\nFirst half:\n1. Aaa\n2. Bbb\n\nBREAK\n\nSecond half:\n3. Ccc ⭐ (headliner)",
    );
    expect(lm.orderText({ title: "Show", when: "", hostLine: "", split: false, halves: [halves[0]], fit: null })).toBe("🎤 Show\n\n1. Aaa\n2. Bbb");
  });
  test("with times: minutes per act, host spots, half starts and the end", () => {
    const fit = lm.fitTimes({ ...BREW, halves: [[M("a"), M("b")], [H("c")]], pins: { "@1": 12, "@2": 12, b: 5 } });
    const text = lm.orderText({ title: "Comedy Brew", when: "Thu · 3 Dec", hostLine: "Host: Harry", split: true, halves, fit });
    expect(text).toBe(
      [
        "🎤 Comedy Brew - Thu · 3 Dec", "Host: Harry", "",
        "First half, 19:50:", "Host: 12 min", "1. Aaa - 7 min", "2. Bbb - 5 min", "",
        "BREAK 15 min, about 20:16", "",
        "Second half, about 20:31:", "Host: 12 min", "3. Ccc ⭐ (headliner) - 10 min", "",
        "Ends about 20:54",
      ].join("\n"),
    );
  });
  test("a double headliner names who opens", () => {
    const fit = lm.fitTimes({ shape: "double", halves: [[{ id: "y", pri: 3, star: true }], [{ id: "x", pri: 3, star: true }]], start: 1200, end: 1320, brk: 15, gap: 1 });
    const text = lm.orderText({ title: "Double Shot", when: "", hostLine: "", split: true, halves: [[{ name: "Yyy", star: true, min: 30 }], [{ name: "Xxx", star: true, min: 30 }]], fit, spots: ["Xxx opens", "Yyy opens"] });
    expect(text).toContain("Xxx opens: 10 min\n1. Yyy ⭐ (headliner) - 30 min");
    expect(text).toContain("Yyy opens: 10 min\n2. Xxx");
  });
});
