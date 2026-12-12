import { describe, expect, test } from "bun:test";
import { COPY_FIELDS, EMBLEM_PATHS, EventfrogWriter, WRITE_PATHS, checkEmblem, copyBody, pngSize } from "../lib/eventfrog-write";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eventOn } from "../eventfrog-emblem";
import {
  COMEDY_BREW, HOOK_MAX, changedFields, checkSpecial, loadCopyPool, cleanQuote, essence, eventCopy, eventTitle, fmtDay, history, matchesBrew, pickHook, pickReview, planJobs, roundDown10, seriesCopy, utmLink, zurichDate,
  type Reviews,
  type EventLite,
} from "../eventfrog-content";

const KEY = "sk-eventfrog-secret-0123456789";
const response = (status: number, body: any) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the writer reaches three copy fields on two paths and nothing else", () => {
  test("paths outside the whitelist are refused before any fetch", async () => {
    let calls = 0;
    const w = new EventfrogWriter(KEY, { fetchFn: (async () => { calls++; return response(200, {}); }) as any });
    for (const p of ["/organizer/v1/events/1/ticketcategories", "/organizer/v1/events/1/embedsettings", "/organizer/v1/events", "/organizer/v1/addresses/1", "/organizer/v1/events/abc"]) {
      await expect(w.patchCopy(p, "de_CH", { title: "Comedy Brew: test" })).rejects.toThrow(/not in the write whitelist/);
    }
    expect(calls).toBe(0);
    expect(WRITE_PATHS.length).toBe(2);
  });

  test("a body cannot carry anything but title, shortDescription, description", () => {
    expect(COPY_FIELDS).toEqual(["title", "shortDescription", "description"]);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { title: "ok title", ticketing: { saleEndDate: "x" } } as any)).toThrow(/field not allowed: ticketing/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { visibility: { published: false } } as any)).toThrow(/field not allowed/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { beginDate: "2027-01-01" } as any)).toThrow(/field not allowed/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", {})).toThrow(/empty copy/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { title: "ab" })).toThrow(/3 to 60/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { title: "x".repeat(61) })).toThrow(/3 to 60/);
    expect(() => copyBody("/organizer/v1/events/1", "de_CH", { title: "with an em dash — no" })).toThrow(/em dash/);
    expect(() => copyBody("/organizer/v1/events/1", "../x", { title: "ok title" })).toThrow(/bad locale/);
  });

  test("events get localizedInfos (plural), groups get localizedInfo, keyed by the existing locale", () => {
    expect(copyBody("/organizer/v1/events/1", "de_CH", { title: "Comedy Brew: t" })).toEqual({ localizedInfos: { de_CH: { title: "Comedy Brew: t" } } });
    expect(copyBody("/organizer/v1/eventgroups/1", "en_CH", { title: "Series", description: "<p>x</p>" })).toEqual({ localizedInfo: { en_CH: { title: "Series", description: "<p>x</p>" } } });
  });

  test("a write is a PATCH with the key in the header only, and the cap stops a runaway run", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const w = new EventfrogWriter(KEY, { fetchFn: (async (u: any, init: any) => { seen.push({ url: String(u), init }); return response(200, { id: "1" }); }) as any, maxWrites: 2 });
    await w.patchCopy("/organizer/v1/events/1", "de_CH", { title: "Comedy Brew: one" });
    expect(seen[0].init.method).toBe("PATCH");
    expect((seen[0].init.headers as any).Authorization).toBe(`Bearer ${KEY}`);
    expect(seen[0].url).toBe("https://api.eventfrog.net/organizer/v1/events/1");
    expect(seen[0].url).not.toContain(KEY);
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ localizedInfos: { de_CH: { title: "Comedy Brew: one" } } });
    await w.patchCopy("/organizer/v1/events/2", "de_CH", { title: "Comedy Brew: two" });
    await expect(w.patchCopy("/organizer/v1/events/3", "de_CH", { title: "Comedy Brew: three" })).rejects.toThrow(/write cap/);
    expect(seen.length).toBe(2);
  });

  test("401 and 403 raise the auth error, other failures carry the status and never the key", async () => {
    const w = new EventfrogWriter(KEY, { fetchFn: (async () => new Response("denied", { status: 403 })) as any });
    await expect(w.patchCopy("/organizer/v1/events/1", "de_CH", { title: "Comedy Brew: t" })).rejects.toThrow(/key rejected/);
    const w2 = new EventfrogWriter(KEY, { fetchFn: (async () => new Response(`bad ${KEY}`, { status: 422 })) as any });
    const err = await w2.patchCopy("/organizer/v1/events/1", "de_CH", { title: "Comedy Brew: t" }).catch((e) => e);
    expect(String(err.message)).toContain("422");
    expect(String(err.message)).not.toContain(KEY);
  });
});

const REVIEWS: Reviews = { average: 4.8, total: 24, google_url: "https://search.google.com/local/reviews?placeid=ChIJtest", reviews: [
  { author: "Visual D.", excerpt: "IN YOUR FACE COMEDY: Best Comedy in town! Relaxed atmosphere at Robin's Bar & Coffee, refreshing humour." },
  { author: "Anton B.", excerpt: "The other day my sun was not shining \u2014 I felt a little blue", truncated: true },
  { author: "T.", excerpt: "They will make you feel welcome. Nicest people around. And funny too" },
  { author: "Pepijn C.", excerpt: "First time, and definitely not the last. Amazing atmosphere, great crowd work, and excellent jokes too." },
] };

const HOOKS = ["Fix your Thursday boredom", "Nobody will make you talk", "Bring the flatmates", "Where Thursday goes", "Thursday, sorted", "Half the room came alone", "Have you actually been?"];

describe("hooks and titles", () => {
  test("a date always gets the same hook, consecutive Thursdays walk the pool without a repeat", () => {
    expect(pickHook("2026-10-15", HOOKS)).toBe(pickHook("2026-10-15", HOOKS));
    const thursdays: string[] = [];
    for (let i = 0; i < HOOKS.length; i++) { const d = new Date(Date.UTC(2026, 9, 15 + 7 * i)); thursdays.push(d.toISOString().slice(0, 10)); }
    const picked = thursdays.map((d) => pickHook(d, HOOKS));
    expect(new Set(picked).size).toBe(HOOKS.length);
    for (const d of thursdays) expect(HOOKS).toContain(pickHook(d, HOOKS));
    expect(pickHook("2022-02-27", HOOKS)).toBe(HOOKS[0]);   // the first night starts the walk
    expect(HOOKS).toContain(pickHook("2021-01-01", HOOKS));  // a date before it still resolves
  });

  test("the title keeps the fixed prefix, says Comedy Brew, leaves the city to Eventfrog", () => {
    const t = eventTitle("Fix your Thursday boredom");
    expect(t).toBe("Comedy Brew, English Stand-Up: Fix your Thursday boredom");
    expect(t.startsWith(COMEDY_BREW.prefix)).toBe(true);
    expect(t).toContain("Comedy Brew");                 // the thank-you email matches the Mailchimp tag on it
    expect(/z[uü]rich/i.test(t)).toBe(false);          // Eventfrog appends "in Zürich" itself
    expect(t.length).toBeLessThanOrEqual(60);
    expect(() => eventTitle("x".repeat(30))).toThrow(/over 60/);
    expect(HOOK_MAX).toBe(29);
    expect(COMEDY_BREW.groupTitle.length).toBeLessThanOrEqual(60);
  });
});

describe("history from the organiser's event list", () => {
  const ev = (title: string, beginDate: string, cancelled = false): EventLite => ({ id: beginDate, beginDate, cancelled, localizedInfo: [{ locale: "de_CH", title }] });
  const EVENTS = [
    ev("IN YOUR FACE Stand-Up Comedy Open Mic", "2022-02-27T19:00:00+01:00"),
    ev("IN YOUR FACE Comedy Brew at ROBIN's coffee", "2023-05-04T19:30:00+02:00"),
    ev("IN YOUR FACE Comedy Brew - English Stand-Up Comedy Open Mic ", "2026-10-08T19:30:00+02:00"),
    ev("IN YOUR FACE Comedy Brew - English Stand-Up Comedy Open Mic", "2026-10-15T19:30:00+02:00"),
    ev("Comedy Brew, English Stand-Up: Thursday, sorted", "2026-10-22T19:30:00+02:00"),
    ev("TALL ORDER: english stand-up comedy open mic", "2026-10-20T20:00:00+02:00"),
    ev("Pulp Non-Fiction Storytelling Open Mic Zurich", "2026-11-01T19:00:00+01:00"),
    ev("IN YOUR FACE Comedy Brew - English Stand-Up Comedy Open Mic", "2024-01-11T19:30:00+01:00", true),
  ];

  test("matchesBrew knows the four historical names and the new one, and rejects the other open mics", () => {
    for (const e of EVENTS.slice(0, 5)) expect(matchesBrew(e.localizedInfo![0].title)).toBe(true);
    expect(matchesBrew("TALL ORDER: english stand-up comedy open mic")).toBe(false);
    expect(matchesBrew("Pulp Non-Fiction Storytelling Open Mic Zurich")).toBe(false);
    expect(matchesBrew(undefined)).toBe(false);
  });

  test("nights counts past, non-cancelled Brew nights; since is the first night's month", () => {
    const h = history(EVENTS, "2026-10-14T12:00:00.000Z");
    expect(h).toEqual({ nights: 3, since: "February 2022" });
    expect(roundDown10(153)).toBe(150);
    expect(roundDown10(9)).toBe(0);
  });
});

describe("the copy", () => {
  const ev = { beginDate: "2026-10-15T19:30:00+02:00" };

  test("dates render in Zürich time", () => {
    expect(fmtDay(ev.beginDate)).toBe("Thursday 15 October");
    expect(zurichDate("2026-10-15T23:30:00Z")).toBe("2026-10-16");   // 01:30 local the next day
    expect(zurichDate(ev.beginDate)).toBe("2026-10-15");
  });

  test("the site links carry the UTM tags, source eventfrog, medium referral", () => {
    expect(utmLink("/calendar/", "event-2026-10-15")).toBe("https://inyourfacecomedy.ch/calendar/?utm_source=eventfrog&utm_medium=referral&utm_campaign=comedybrew&utm_content=event-2026-10-15");
  });

  test("an event page: hook first, the night, buy now, the calendar link, the FAQ link, the contact address", () => {
    const c = eventCopy(ev, "Nobody will make you talk", REVIEWS);
    expect(c.title).toBe("Comedy Brew, English Stand-Up: Nobody will make you talk");
    expect(c.shortDescription!.startsWith("Nobody will make you talk. ")).toBe(true);
    expect(c.shortDescription!.length).toBeLessThanOrEqual(255);
    const d = c.description!;
    expect(d.startsWith("<p><strong>Nobody will make you talk.</strong>")).toBe(true);
    expect(d).toContain("Thursday 15 October");
    expect(d).toContain("Grab your ticket above");
    expect(d).toContain("60 seats");
    expect(d).toContain('href="https://inyourfacecomedy.ch/calendar/?utm_source=eventfrog&amp;utm_medium=referral&amp;utm_campaign=comedybrew&amp;utm_content=event-2026-10-15"'.replace(/&amp;/g, "&"));
    expect(d).toContain("/faq/?utm_source=eventfrog");
    expect(d).toContain("harry@inyourfacecomedy.ch");
    expect(d).not.toContain("hfuecks");
    expect(d).not.toMatch(/CHF/);
    expect(d).not.toContain("—");
    expect(d).not.toMatch(/tonight|tomorrow/i);
  });

  test("the series page names the start month and a rounded-down night count", () => {
    const c = seriesCopy({ nights: 153, since: "February 2022" }, REVIEWS);
    expect(c.title).toBe(COMEDY_BREW.groupTitle);
    expect(c.description).toContain("Running since February 2022: more than 150 Thursdays");
    expect(c.description).toContain("Pick a Thursday below for tickets");
    expect(c.description).toContain("utm_content=series");
    expect(c.description).toContain("harry@inyourfacecomedy.ch");
    expect(c.shortDescription).toBeUndefined();        // groups have no short description
  });

  test("a hook with an ampersand is escaped in the HTML, not in the title", () => {
    const c = eventCopy(ev, "Jokes & drinks", REVIEWS);
    expect(c.description).toContain("<strong>Jokes &amp; drinks.</strong>");
    expect(c.title).toContain("Jokes & drinks");
  });
});

describe("comparison survives Eventfrog's editor", () => {
  test("entities, added rel/target attributes and whitespace do not count as a change; words and links do", () => {
    const wanted = `<p>Can't make it? <a href="https://inyourfacecomedy.ch/calendar/?a=1&b=2">the calendar</a>.</p>`;
    const stored = `<p>Can&#39;t make it?&nbsp;<a href="https://inyourfacecomedy.ch/calendar/?a=1&amp;b=2" target="_blank" rel="nofollow">the calendar</a>.</p>\n`;
    expect(essence(stored)).toBe(essence(wanted));
    expect(changedFields({ description: stored }, { description: wanted })).toEqual([]);
    expect(changedFields({ description: stored }, { description: wanted.replace("calendar", "calender") })).toEqual(["description"]);
    expect(changedFields({ description: stored }, { description: wanted.replace("b=2", "b=3") })).toEqual(["description"]);
    expect(changedFields({ title: "A", description: "" }, { title: "A", description: "<p>x</p>" })).toEqual(["description"]);
  });
});

describe("planning a run", () => {
  const group = { id: "7132091334890862636", localizedInfo: [{ locale: "en_CH", title: "old", description: "<p>old</p>" }] };
  const events: EventLite[] = [
    { id: "2", beginDate: "2026-10-22T19:30:00+02:00", endDate: "2026-10-22T22:00:00+02:00", visibility: { published: true }, localizedInfo: [{ locale: "de_CH", title: "old", shortDescription: "old", description: "<p>old</p>" }] },
    { id: "1", beginDate: "2026-10-15T19:30:00+02:00", endDate: "2026-10-15T22:00:00+02:00", visibility: { published: true }, localizedInfo: [{ locale: "de_CH", title: "old", shortDescription: "old", description: "<p>old</p>" }] },
    { id: "0", beginDate: "2026-10-08T19:30:00+02:00", endDate: "2026-10-08T22:00:00+02:00", visibility: { published: true }, localizedInfo: [{ locale: "de_CH", title: "past", description: "" }] },
    { id: "9", beginDate: "2026-10-29T19:30:00+02:00", endDate: "2026-10-29T22:00:00+02:00", cancelled: true, localizedInfo: [{ locale: "de_CH", title: "cancelled", description: "" }] },
  ];
  const hist = { nights: 153, since: "February 2022" };

  test("the series page first, then upcoming dates in order; past and cancelled dates are left alone", () => {
    const jobs = planJobs(group, events, hist, HOOKS, REVIEWS, "2026-10-14T12:00:00.000Z");
    expect(jobs.map((j) => j.label)).toEqual(["series page", "2026-10-15", "2026-10-22"]);
    expect(jobs[0].path).toBe("/organizer/v1/eventgroups/7132091334890862636");
    expect(jobs[0].locale).toBe("en_CH");
    expect(jobs[1].path).toBe("/organizer/v1/events/1");
    expect(jobs[1].locale).toBe("de_CH");
    expect(jobs[1].changed).toEqual(["title", "shortDescription", "description"]);
  });

  test("a page already in the wanted state is in sync and is not written", () => {
    const jobs = planJobs(group, events, hist, HOOKS, REVIEWS, "2026-10-14T12:00:00.000Z");
    const synced = events.map((e) => e.id === "1" ? { ...e, localizedInfo: [{ locale: "de_CH", ...jobs[1].wanted }] } : e);
    const again = planJobs(group, synced, hist, HOOKS, REVIEWS, "2026-10-14T12:00:00.000Z");
    expect(again[1].changed).toEqual([]);
    expect(again[2].changed.length).toBe(3);
  });
});

describe("the write key is its own variable", () => {
  test("without EVENTFROG_ORGANIZER_WRITE the writer refuses to start, even with the read key set", async () => {
    const { eventfrogWriterFromEnv, WRITE_KEY_ENV } = await import("../lib/eventfrog-write");
    expect(WRITE_KEY_ENV).toBe("EVENTFROG_ORGANIZER_WRITE");
    const saved = process.env[WRITE_KEY_ENV];
    process.env[WRITE_KEY_ENV] = "";                 // defined but empty: loadEnv() leaves it alone, so .env cannot fill it in
    process.env.EVENTFROG_ORGANIZER = "sk-read-only";
    try { expect(() => eventfrogWriterFromEnv()).toThrow(/EVENTFROG_ORGANIZER_WRITE is not set/); }
    finally { if (saved !== undefined) process.env[WRITE_KEY_ENV] = saved; else delete process.env[WRITE_KEY_ENV]; }
  });
});

describe("Google reviews in the copy", () => {
  const ev = { beginDate: "2026-10-15T19:30:00+02:00" };

  test("cleanQuote drops the shouted prefix, turns an em dash into a comma, marks a cut excerpt", () => {
    expect(cleanQuote(REVIEWS.reviews[0])).toBe("Best Comedy in town! Relaxed atmosphere at Robin's Bar & Coffee, refreshing humour.");
    expect(cleanQuote(REVIEWS.reviews[1])).toBe("The other day my sun was not shining, I felt a little blue...");
    expect(cleanQuote(REVIEWS.reviews[2])).toBe("They will make you feel welcome. Nicest people around. And funny too");
  });

  test("a date always gets the same review, and neighbouring Thursdays get different ones", () => {
    expect(pickReview("2026-10-15", REVIEWS.reviews)).toBe(pickReview("2026-10-15", REVIEWS.reviews));
    expect(pickReview("2026-10-15", REVIEWS.reviews)).not.toBe(pickReview("2026-10-22", REVIEWS.reviews));
  });

  test("an event page quotes one review with the author, links all reviews on Google, and links the Comedy Brew page", () => {
    const d = eventCopy(ev, "Thursday, sorted", REVIEWS).description!;
    const r = pickReview("2026-10-15", REVIEWS.reviews);
    expect(d).toContain(`"${cleanQuote(r).replace(/&/g, "&amp;")}" <em>${r.author}, on Google.</em>`);
    expect(d).toContain('<a href="https://search.google.com/local/reviews?placeid=ChIJtest">4.8 stars from 24 Google reviews</a>');
    expect(d).toContain('href="https://inyourfacecomedy.ch/comedybrew/?utm_source=eventfrog&utm_medium=referral&utm_campaign=comedybrew&utm_content=event-2026-10-15"');
    expect(d).not.toContain("—");
    expect(d.indexOf("Grab your ticket above")).toBeLessThan(d.indexOf("on Google"));   // the quote follows the buy line
  });

  test("the series page quotes the two newest reviews and links the Comedy Brew page", () => {
    const d = seriesCopy({ nights: 153, since: "February 2022" }, REVIEWS).description!;
    expect(d).toContain("Visual D., on Google.");
    expect(d).toContain("Anton B., on Google.");
    expect(d).not.toContain("T., on Google.");
    expect(d).toContain("/comedybrew/?utm_source=eventfrog&utm_medium=referral&utm_campaign=comedybrew&utm_content=series");
  });
});

// A PNG header with the given size and nothing behind it: enough for the size check.
function png(w: number, h: number): Uint8Array {
  const b = new Uint8Array(33);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const v = new DataView(b.buffer); v.setUint32(16, w); v.setUint32(20, h);
  return b;
}

describe("a one-off night: its own opening, the template for the rest", () => {
  const ev = { beginDate: "2026-12-17T19:30:00+01:00" };
  const special = { short: "Santa, I Have Sinned. Confess a 2026 sin on a post-it.", lead: [["Santa, I Have Sinned.", "The Christmas Special."], ["Confess a 2026 sin.", "On a post-it & no names."]] as [string, string][] };

  test("the special replaces the open mic opening and the short description, nothing else", () => {
    const plain = eventCopy(ev, "Santa, I Have Sinned", REVIEWS);
    const c = eventCopy(ev, "Santa, I Have Sinned", REVIEWS, COMEDY_BREW, special);
    expect(c.title).toBe("Comedy Brew, English Stand-Up: Santa, I Have Sinned");
    expect(c.shortDescription).toBe(special.short);
    const d = c.description!;
    expect(d.startsWith("<p><strong>Santa, I Have Sinned.</strong> The Christmas Special.</p>\n<p><strong>Confess a 2026 sin.</strong> On a post-it &amp; no names.</p>\n")).toBe(true);
    expect(d).not.toContain("open mic:");
    expect(d.split("\n").slice(2)).toEqual(plain.description!.split("\n").slice(1));
    expect(d).toContain("Thursday 17 December");
    expect(d).toContain("60 seats");
    expect(eventCopy(ev, "Santa, I Have Sinned", REVIEWS, COMEDY_BREW, { ...special, seats: 30 }).description).toContain("30 seats, first come");
    expect(() => checkSpecial("2026-12-17", { ...special, seats: "30" }, { "2026-12-17": "x" })).toThrow(/whole number/);
  });

  test("the plan gives the special to its date only", () => {
    const group = { id: "7", localizedInfo: [{ locale: "en_CH", title: "x", description: "" }] };
    const events: EventLite[] = ["2026-12-17", "2026-12-24"].map((d, i) => ({ id: String(i + 1), beginDate: d + "T19:30:00+01:00", endDate: d + "T22:00:00+01:00", visibility: { published: true }, localizedInfo: [{ locale: "de_CH", title: "old", description: "" }] }));
    const jobs = planJobs(group, events, { nights: 160, since: "February 2022" }, HOOKS, REVIEWS, "2026-12-12T12:00:00.000Z", COMEDY_BREW, { "2026-12-17": "Santa, I Have Sinned" }, { "2026-12-17": special });
    expect(jobs[1].wanted.shortDescription).toBe(special.short);
    expect(jobs[2].wanted.description).toContain("open mic:");
  });

  test("the pool file refuses a special without a pinned hook, an em dash, a long short text or a bad pair", () => {
    const dates = { "2026-12-17": "Santa, I Have Sinned" };
    expect(checkSpecial("2026-12-17", special, dates)).toEqual(special);
    expect(() => checkSpecial("2026-12-24", special, dates)).toThrow(/pin its hook/);
    expect(() => checkSpecial("2026-12-17", { ...special, short: "x".repeat(256) }, dates)).toThrow(/over 255/);
    expect(() => checkSpecial("2026-12-17", { ...special, short: "a \u2014 b" }, dates)).toThrow(/em dash/);
    expect(() => checkSpecial("2026-12-17", { ...special, lead: [["only one"]] }, dates)).toThrow(/pair/);
    expect(() => checkSpecial("2026-12-17", { short: "fine text" }, dates)).toThrow(/lead paragraphs/);
    const real = loadCopyPool();
    for (const d of Object.keys(real.specials)) expect(real.dates[d]).toBeTruthy();
  });
});

describe("the flyer verb: one event, a PNG in the right ratio, the key in the header", () => {
  const dir = mkdtempSync(join(tmpdir(), "emblem-"));
  const good = join(dir, "good.png"); writeFileSync(good, png(1568, 958));

  test("the size check: PNG only, 784 x 479 ratio, not smaller", () => {
    expect(pngSize(png(1568, 958))).toEqual({ w: 1568, h: 958 });
    expect(checkEmblem(png(784, 479))).toEqual({ w: 784, h: 479 });
    expect(() => checkEmblem(png(1920, 1005))).toThrow(/ratio/);
    expect(() => checkEmblem(png(392, 240))).toThrow(/smaller/);
    expect(() => checkEmblem(new Uint8Array(40))).toThrow(/not a PNG/);
  });

  test("a PUT of a form with file and credits to the event's emblem path, nothing else reachable", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const w = new EventfrogWriter(KEY, { fetchFn: (async (u: any, init: any) => { seen.push({ url: String(u), init }); return new Response(null, { status: 204 }); }) as any, maxWrites: 1 });
    await w.putEmblem("123", "de_CH", good, "IN YOUR FACE Comedy");
    expect(seen[0].init.method).toBe("PUT");
    expect(seen[0].url).toBe("https://api.eventfrog.net/organizer/v1/events/123/localizedinfos/de_CH/emblem");
    expect(seen[0].url).not.toContain(KEY);
    expect((seen[0].init.headers as any).Authorization).toBe(`Bearer ${KEY}`);
    const form = seen[0].init.body as FormData;
    expect([...form.keys()].sort()).toEqual(["credits", "file"]);
    expect(form.get("credits")).toBe("IN YOUR FACE Comedy");
    await expect(w.putEmblem("124", "de_CH", good, "IN YOUR FACE Comedy")).rejects.toThrow(/write cap/);
    expect(EMBLEM_PATHS.length).toBe(1);
    expect(EMBLEM_PATHS[0].test("/organizer/v1/eventgroups/1/localizedinfos/en_CH/emblem")).toBe(false);
  });

  test("bad ids, locales, credits and files are refused before any fetch", async () => {
    let calls = 0;
    const w = new EventfrogWriter(KEY, { fetchFn: (async () => { calls++; return new Response(null, { status: 204 }); }) as any });
    const bad = join(dir, "bad.png"); writeFileSync(bad, png(1920, 1005));
    await expect(w.putEmblem("1/../2", "de_CH", good, "c")).rejects.toThrow(/bad event id/);
    await expect(w.putEmblem("1", "../x", good, "c")).rejects.toThrow(/bad locale/);
    await expect(w.putEmblem("1", "de_CH", good, " ")).rejects.toThrow(/credits/);
    await expect(w.putEmblem("1", "de_CH", bad, "c")).rejects.toThrow(/ratio/);
    expect(calls).toBe(0);
  });

  test("the date picks exactly one live event", () => {
    const evs: EventLite[] = [
      { id: "1", beginDate: "2026-12-17T19:30:00+01:00" },
      { id: "2", beginDate: "2026-12-24T19:30:00+01:00" },
      { id: "3", beginDate: "2026-12-24T19:30:00+01:00", cancelled: true },
    ];
    expect(eventOn(evs, "2026-12-17").id).toBe("1");
    expect(eventOn(evs, "2026-12-24").id).toBe("2");
    expect(() => eventOn(evs, "2026-12-31")).toThrow(/0 events/);
  });
});
