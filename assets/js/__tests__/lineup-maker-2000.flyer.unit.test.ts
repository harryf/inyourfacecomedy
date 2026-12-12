// Pure-logic unit tests for the Flyer Maker helpers added to lineup-maker-2000.js.
// These cover the format spec, priority->size mapping, and the day-or-date label
// rule (weekday code if the show is within the coming 7 days, else the date) — the
// drawing/DOM code is exercised separately by the .dom.test and by Interceptor.
import { describe, expect, test } from "bun:test";

const lm = require("../lineup-maker-2000.js") as {
  dayLabel: (iso: string, nowMs?: number) => string;
  flyerDate: (iso: string, format: string, nowMs?: number) => string;
  faceScale: (priority: string) => number;
  flyerSpec: (format: string) => {
    w: number; h: number; safeTop: number; safeBottom: number;
    keyTop: number; keyBottom: number; keySide: number; format: string;
  };
  ticketSerial: (slug: string, iso: string) => string;
  ticketPalettes: () => Palette[];
  ticketPalette: (slug: string) => Palette;
  lavaSeeds: (slug: string, w: number, h: number, bands: { top: number; bottom: number }[]) => { x: number; y: number; r: number }[];
  caseNumber: (slug: string, iso: string) => string;
  showCode: (slug: string, iso: string) => string;
  chargeLines: () => string[];
  chargeLine: (slug: string, iso: string, acts?: string[]) => string;
  firstName: (name: string) => string;
  stubLines: () => string[];
  stubLine: (slug: string, iso: string) => string;
  contrastRatio: (a: string, b: string) => number;
  newStylePairs: () => { style: string; text: string; field: string; kind: string }[];
};
const { lavaSeeds, caseNumber, contrastRatio, newStylePairs, showCode, chargeLines, chargeLine } = lm;
type Palette = { name: string; paper: string; ink: string; accent: string; chip: string; chipText: string; host: string; hostText: string };

// WCAG 2.x relative luminance + contrast ratio, so the palette readability floors are
// pinned here rather than eyeballed.
function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrast(a: string, b: string): number {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// Fixed "now" so the relative-date logic is deterministic: 2026-06-01T12:00:00Z.
const NOW = Date.parse("2026-06-01T12:00:00+00:00");

describe("flyer • flyerSpec", () => {
  test("post is 1080x1350 (4:5)", () => {
    const s = lm.flyerSpec("post");
    expect(s.w).toBe(1080);
    expect(s.h).toBe(1350);
    expect(s.format).toBe("post");
  });
  test("story is 1080x1920 (9:16) with a UI-safe top/bottom inset", () => {
    const s = lm.flyerSpec("story");
    expect(s.w).toBe(1080);
    expect(s.h).toBe(1920);
    expect(s.safeTop).toBeGreaterThanOrEqual(250);
    expect(s.safeBottom).toBeGreaterThanOrEqual(250);
  });
  test("unknown/empty format falls back to post dimensions", () => {
    expect(lm.flyerSpec("")).toMatchObject({ w: 1080, h: 1350 });
    expect(lm.flyerSpec("whatever")).toMatchObject({ w: 1080, h: 1350 });
  });
  // The Instagram key-content requirement (see the flyerSpec comment + docs/flyer-design.md §1):
  // story keeps ~250px top / ~340px bottom / ~60px sides clear; post treats the central
  // 1080x1080 as safe with ~50px side margins. New styles position against these.
  test("story key-content area is y 250..1580 with 60px side margins", () => {
    const s = lm.flyerSpec("story");
    expect(s.keyTop).toBe(250);
    expect(s.keyBottom).toBe(340);
    expect(s.keySide).toBe(60);
    expect(s.h - s.keyTop - s.keyBottom).toBe(1330);
  });
  test("post key-content area is the central 1080x1080 with 50px side margins", () => {
    const s = lm.flyerSpec("post");
    expect(s.keyTop).toBe(135);
    expect(s.keyBottom).toBe(135);
    expect(s.keySide).toBe(50);
    expect(s.h - s.keyTop - s.keyBottom).toBe(1080);
  });
  test("legacy safe insets the classic painter positions against are unchanged", () => {
    expect(lm.flyerSpec("story")).toMatchObject({ safeTop: 250, safeBottom: 320 });
    expect(lm.flyerSpec("post")).toMatchObject({ safeTop: 70, safeBottom: 70 });
  });
});

describe("flyer • showCode (the show date, jumbled)", () => {
  const ISO = "2026-10-02T20:00:00+02:00";
  test("is six digits, deterministic, and a permutation of YYMMDD", () => {
    const a = showCode("double-shot", ISO);
    expect(a).toMatch(/^\d{6}$/);
    expect(showCode("double-shot", ISO)).toBe(a);
    expect(a.split("").sort().join("")).toBe("261002".split("").sort().join(""));
  });
  test("is never the plain date in either order", () => {
    for (const slug of ["double-shot", "comedy-brew", "la-tarima", "promessi-spassi", "x", "y", "z"]) {
      const c = showCode(slug, ISO);
      expect(c).not.toBe("261002");
      expect(c).not.toBe("021026");
    }
  });
  test("changes with the show and with the date", () => {
    expect(showCode("double-shot", ISO)).not.toBe(showCode("comedy-brew", ISO));
    expect(showCode("double-shot", ISO)).not.toBe(showCode("double-shot", "2026-11-06T20:00:00+01:00"));
  });
  test("a show without a date still gets six digits", () => {
    expect(showCode("double-shot", "")).toMatch(/^\d{6}$/);
    expect(showCode(undefined as any, undefined as any)).toMatch(/^\d{6}$/);
  });
});

describe("flyer • ticketSerial (stable per show + date)", () => {
  test("is deterministic and formatted as 'Nº dddddd' from the jumbled date", () => {
    const a = lm.ticketSerial("double-shot", "2026-10-02T20:00:00+02:00");
    expect(a).toMatch(/^Nº \d{6}$/);
    expect(a).toBe("Nº " + showCode("double-shot", "2026-10-02T20:00:00+02:00"));
    expect(lm.ticketSerial("double-shot", "2026-10-02T20:00:00+02:00")).toBe(a);
  });
  test("changes with the date and with the show", () => {
    const a = lm.ticketSerial("double-shot", "2026-10-02T20:00:00+02:00");
    expect(lm.ticketSerial("double-shot", "2026-11-06T20:00:00+01:00")).not.toBe(a);
    expect(lm.ticketSerial("promessi-spassi", "2026-10-02T20:00:00+02:00")).not.toBe(a);
  });
  test("tolerates a missing slug or date", () => {
    expect(lm.ticketSerial("", "")).toMatch(/^Nº \d{6}$/);
  });
});

describe("flyer • lavaSeeds (deterministic blobs kept out of the text bands)", () => {
  const bands = [{ top: 230, bottom: 484 }, { top: 1200, bottom: 1600 }];
  test("the same show always gets the same lava", () => {
    const a = lavaSeeds("comedy-brew", 1080, 1920, bands), b = lavaSeeds("comedy-brew", 1080, 1920, bands);
    expect(a.length).toBeGreaterThan(3);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  test("different shows get different lava", () => {
    expect(JSON.stringify(lavaSeeds("comedy-brew", 1080, 1920, bands))).not.toBe(JSON.stringify(lavaSeeds("double-shot", 1080, 1920, bands)));
  });
  test("no blob intersects an excluded band", () => {
    for (const slug of ["comedy-brew", "double-shot", "la-tarima", "x"]) {
      for (const b of lavaSeeds(slug, 1080, 1920, bands)) {
        for (const band of bands) expect(b.y + b.r <= band.top || b.y - b.r >= band.bottom).toBe(true);
      }
    }
  });
  test("tolerates a missing slug and no bands", () => {
    expect(lavaSeeds(undefined as any, 1080, 1350, undefined as any).length).toBeGreaterThan(0);
  });
});

describe("flyer • caseNumber and chargeLine (police lineup, per show + date)", () => {
  const ISO = "2026-10-02T20:00:00+02:00";
  test("case number is the jumbled show date behind an IYF prefix", () => {
    expect(caseNumber("double-shot", ISO)).toBe("IYF " + showCode("double-shot", ISO));
    expect(caseNumber(undefined as any, undefined as any)).toMatch(/^IYF \d{6}$/);
  });
  test("there are several charge lines and the same night always gets the same one", () => {
    expect(chargeLines().length).toBeGreaterThanOrEqual(8);
    expect(chargeLines()).toContain("wanted for crimes against seriousness");
    expect(chargeLine("double-shot", ISO)).toBe(chargeLine("double-shot", ISO));
    expect(chargeLines()).toContain(chargeLine("double-shot", ISO));
  });
  test("the bill is part of the seed, in any order, and a changed bill can change the line", () => {
    const a = chargeLine("double-shot", ISO, ["benjamin", "adonis", "damir"]);
    expect(chargeLine("double-shot", ISO, ["damir", "Benjamin", "adonis"])).toBe(a);
    const seen = new Set<string>();
    for (let k = 0; k < 12; k++) seen.add(chargeLine("double-shot", ISO, ["benjamin", "act-" + k]));
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });
  test("different shows and dates spread across several lines", () => {
    const seen = new Set<string>();
    for (const slug of ["double-shot", "comedy-brew", "la-tarima", "promessi-spassi", "open-mic", "late-show"]) {
      for (const iso of [ISO, "2026-11-06T20:00:00+01:00", "2026-12-04T20:00:00+01:00"]) seen.add(chargeLine(slug, iso));
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("flyer • new style legibility (WCAG contrast is a gate, not a hope)", () => {
  test("contrastRatio matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 3);
  });
  test("every text / field pair the lava, swiss and lineup painters use clears its floor", () => {
    const pairs = newStylePairs();
    expect(pairs.length).toBeGreaterThan(6);
    for (const p of pairs) {
      const floor = p.kind === "small" ? 4.5 : 3.0;
      expect(contrastRatio(p.text, p.field), p.style + " " + p.text + " on " + p.field).toBeGreaterThanOrEqual(floor);
    }
  });
});

describe("flyer • stubLine (the ticket's small print, per show + date)", () => {
  const ISO = "2026-10-02T20:00:00+02:00";
  test("there are several lines, none of them a warning, and the same night always gets the same one", () => {
    expect(lm.stubLines().length).toBeGreaterThanOrEqual(8);
    for (const l of lm.stubLines()) expect(l.toLowerCase()).not.toMatch(/no heckling/);
    expect(lm.stubLine("double-shot", ISO)).toBe(lm.stubLine("double-shot", ISO));
    expect(lm.stubLines()).toContain(lm.stubLine("double-shot", ISO));
  });
  test("different shows and dates spread across several lines", () => {
    const seen = new Set<string>();
    for (const slug of ["double-shot", "comedy-brew", "la-tarima", "promessi-spassi", "open-mic", "late-show"]) {
      for (const iso of [ISO, "2026-11-06T20:00:00+01:00", "2026-12-04T20:00:00+01:00"]) seen.add(lm.stubLine(slug, iso));
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  });
});

describe("flyer • firstName (caption under a face)", () => {
  test("a short full name is kept whole, so Dr Val is not just Dr", () => {
    expect(lm.firstName("Dr Val")).toBe("Dr Val");
    expect(lm.firstName("Jo Kim")).toBe("Jo Kim");
    expect(lm.firstName("Benjamin")).toBe("Benjamin");
  });
  test("a longer name falls back to the first word", () => {
    expect(lm.firstName("Martina Rossi")).toBe("Martina");
    expect(lm.firstName("Ahmet Bilge Kaya")).toBe("Ahmet");
  });
  test("tolerates blanks and extra whitespace", () => {
    expect(lm.firstName("")).toBe("");
    expect(lm.firstName(undefined as any)).toBe("");
    expect(lm.firstName("  Dr Val  ")).toBe("Dr Val");
  });
});

describe("flyer • faceScale (priority -> size)", () => {
  test("High > Medium > Low, all strictly positive and visible", () => {
    const hi = lm.faceScale("High");
    const md = lm.faceScale("Medium");
    const lo = lm.faceScale("Low");
    expect(hi).toBeGreaterThan(md);
    expect(md).toBeGreaterThan(lo);
    expect(lo).toBeGreaterThan(0);
  });
  test("is case/whitespace-insensitive and defaults unknown to Medium", () => {
    expect(lm.faceScale("high")).toBe(lm.faceScale("High"));
    expect(lm.faceScale("")).toBe(lm.faceScale("Medium"));
    expect(lm.faceScale(undefined as unknown as string)).toBe(lm.faceScale("Medium"));
    expect(lm.faceScale("bogus")).toBe(lm.faceScale("Medium"));
  });
});

describe("flyer • dayLabel (weekday code if ≤7 days out, else date)", () => {
  test("a show within the coming week renders the weekday code", () => {
    // 2026-06-04 is a Thursday, 3 days after NOW
    expect(lm.dayLabel("2026-06-04T20:00:00+00:00", NOW)).toBe("THU");
    // exactly 7 days out is still inside the window
    expect(lm.dayLabel("2026-06-08T20:00:00+00:00", NOW)).toBe("MON");
  });
  test("a show further out renders the date as 'D MON'", () => {
    // 2026-10-02 is well beyond 7 days
    expect(lm.dayLabel("2026-10-02T20:00:00+00:00", NOW)).toBe("2 OCT");
  });
  test("a show happening TODAY still renders its weekday, not the date (calendar-day math)", () => {
    // Same calendar day as NOW but an evening start — a raw ms delta would call this past
    // and drop the badge; calendar-day comparison keeps it a weekday code.
    const today = lm.dayLabel("2026-06-01T20:00:00+00:00", NOW);
    expect(today).toMatch(/^[A-Z]{3}$/);
    expect(today).not.toMatch(/[0-9]/);
  });
  test("empty / unparseable input yields an empty label", () => {
    expect(lm.dayLabel("", NOW)).toBe("");
    expect(lm.dayLabel("not-a-date", NOW)).toBe("");
  });
});

describe("flyer • flyerDate (format-aware: post = history, story = ephemeral)", () => {
  // 2026-06-04 is a Thursday; use noon UTC so the weekday can't drift across timezones.
  test("post shows the full date as history: 'WD D MON'", () => {
    expect(lm.flyerDate("2026-06-04T12:00:00+00:00", "post", NOW)).toBe("THU 4 JUN");
  });
  test("story shows just the upcoming weekday", () => {
    expect(lm.flyerDate("2026-06-04T12:00:00+00:00", "story", NOW)).toBe("THU");
  });
  test("empty / unparseable input yields an empty label in both formats", () => {
    expect(lm.flyerDate("", "post", NOW)).toBe("");
    expect(lm.flyerDate("nope", "story", NOW)).toBe("");
  });
});

describe("flyer • ticketPalette (per-show paper, readable by construction)", () => {
  const all = lm.ticketPalettes();
  test("there are several palettes and each has every role filled with a hex colour", () => {
    expect(all.length).toBeGreaterThanOrEqual(7);
    for (const p of all) {
      for (const k of ["paper", "ink", "accent", "chip", "chipText", "host", "hostText"] as const) {
        expect(p[k]).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
  });
  test("every palette clears the contrast floors (ink 4.5, accent / chips / host 3.0)", () => {
    for (const p of all) {
      expect(contrast(p.ink, p.paper)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(p.accent, p.paper)).toBeGreaterThanOrEqual(3.0);
      expect(contrast(p.chipText, p.chip)).toBeGreaterThanOrEqual(3.0);
      expect(contrast(p.hostText, p.host)).toBeGreaterThanOrEqual(3.0);
    }
  });
  test("no paper is cream or yellow: every paper is dark (relative luminance under 0.25)", () => {
    for (const p of all) expect(lum(p.paper)).toBeLessThan(0.25);
  });
  test("the papers cover the red, blue, charcoal and brown families", () => {
    const names = all.map((p) => p.name).join(" ");
    expect(names).toMatch(/red|brick|wine/);
    expect(names).toMatch(/blue/);
    expect(names).toMatch(/charcoal/);
    expect(names).toMatch(/brown/);
  });
  test("the same show always gets the same palette", () => {
    expect(lm.ticketPalette("double-shot")).toEqual(lm.ticketPalette("double-shot"));
    expect(lm.ticketPalette("double-shot").name).toBe(lm.ticketPalette("double-shot").name);
  });
  test("different shows spread across several palettes (no show names in the code)", () => {
    const slugs = ["double-shot", "gratis-zum-mitnehmen", "nerdycomedyshow", "filippo-spreafico", "promessi-spassi", "randomfactsexchange", "pulpnonfiction", "latarima", "comedybrew", "jokesjokesjokes"];
    const names = new Set(slugs.map((s) => lm.ticketPalette(s).name));
    expect(names.size).toBeGreaterThanOrEqual(3);
  });
  test("a missing slug still yields a valid palette", () => {
    expect(all).toContainEqual(lm.ticketPalette(""));
    expect(all).toContainEqual(lm.ticketPalette(undefined as unknown as string));
  });
});

describe("flyer • toonPixels (the Vice style's cel-shade kernel)", () => {
  const { toonPixels } = require("../lineup-maker-2000.js") as {
    toonPixels: (d: Uint8ClampedArray, w: number, h: number, opts?: { levels?: number }) => Uint8ClampedArray;
  };
  // A 12 x 12 image: the left half a mid grey-blue, the right half a warm skin tone.
  function sample(): Uint8ClampedArray {
    const w = 12, h = 12, d = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, left = x < 6;
      d[i] = left ? 90 : 230; d[i + 1] = left ? 110 : 170; d[i + 2] = left ? 160 : 140; d[i + 3] = 255;
    }
    return d;
  }
  test("flat regions come out as flat fills on the posterize steps, alpha untouched", () => {
    const d = toonPixels(sample(), 12, 12, { levels: 5 });
    const step = 255 / 4;
    // a pixel well inside the left half, away from the edge and the border blur
    const i = (6 * 12 + 1) * 4;
    for (const c of [0, 1, 2]) expect(Math.abs(d[i + c] / step - Math.round(d[i + c] / step))).toBeLessThan(0.02);
    expect(d[i + 3]).toBe(255);
    // every pixel in the same flat column agrees (no noise introduced)
    for (let y = 1; y < 11; y++) expect(d[(y * 12 + 1) * 4]).toBe(d[i]);
  });
  test("the boundary between the two halves is pulled towards ink", () => {
    const d = toonPixels(sample(), 12, 12);
    const row = 6;
    const edge = (row * 12 + 6) * 4, inside = (row * 12 + 2) * 4, insideR = (row * 12 + 10) * 4;
    const lum = (i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    expect(lum(edge)).toBeLessThan(lum(inside) * 0.6);
    expect(lum(edge)).toBeLessThan(lum(insideR) * 0.6);
  });
  test("a uniform image has no edges, so nothing darkens", () => {
    const w = 8, h = 8, d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < d.length; i += 4) { d[i] = 200; d[i + 1] = 120; d[i + 2] = 60; d[i + 3] = 255; }
    const out = toonPixels(d, w, h);
    const lum = 0.299 * out[0] + 0.587 * out[1] + 0.114 * out[2];
    expect(lum).toBeGreaterThan(100);
    for (let i = 4; i < out.length; i += 4) { expect(out[i]).toBe(out[0]); expect(out[i + 1]).toBe(out[1]); expect(out[i + 2]).toBe(out[2]); }
  });
});

describe("flyer • sinned (the Christmas Special's confession wall)", () => {
  const sn = lm as unknown as {
    sinnedGrid: (n: number, bandW: number, bandH: number, ratio: number, cap: number) => { cols: number; rows: number; w: number };
    sinnedPlan: (n: number, bandW: number, hOne: number, hTwo: number, ratio: number, cap: number) => { two: boolean; cols: number; rows: number; w: number };
    sinnedLines: (name: string) => string[];
    sinnedScale: (priority: string) => number;
  };
  const GAP = 16, RATIO = 1.2;
  test("the style lists its text and field pairs, and each clears its WCAG floor", () => {
    const pairs = newStylePairs().filter((p) => p.style === "sinned");
    expect(pairs.length).toBeGreaterThanOrEqual(6);
    for (const p of pairs) {
      const floor = p.kind === "small" ? 4.5 : 3.0;
      expect(contrastRatio(p.text, p.field), p.text + " on " + p.field).toBeGreaterThanOrEqual(floor);
    }
  });
  test("every bill from one note to sixteen fits its band, no note left out", () => {
    for (const [bw, bh, cap] of [[960, 565, 240], [960, 350, 240], [940, 800, 260], [940, 550, 260]]) {
      for (let n = 1; n <= 16; n++) {
        const g = sn.sinnedGrid(n, bw, bh, RATIO, cap);
        expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
        expect((g.rows - 1) * g.cols).toBeLessThan(n);             // no empty row
        expect(g.w).toBeGreaterThan(0);
        expect(g.w).toBeLessThanOrEqual(cap);
        expect(g.cols * g.w + (g.cols - 1) * GAP).toBeLessThanOrEqual(bw + 0.001);
        expect(g.rows * g.w * RATIO + (g.rows - 1) * GAP).toBeLessThanOrEqual(bh + 0.001);
      }
    }
  });
  test("near ties go to the fuller wall: four notes in a tall band stand two by two", () => {
    const g = sn.sinnedGrid(4, 960, 565, RATIO, 240);
    expect([g.cols, g.rows]).toEqual([2, 2]);
    const seven = sn.sinnedGrid(7, 960, 565, RATIO, 240);
    expect([seven.cols, seven.rows]).toEqual([4, 2]);
    expect(sn.sinnedGrid(0, 960, 565, RATIO, 240).w).toBe(0);
  });
  test("the name goes on two lines only when the notes stay big", () => {
    // post: seven notes need the room (one line), four do not (two lines)
    expect(sn.sinnedPlan(7, 960, 565, 350, RATIO, 240).two).toBe(false);
    expect(sn.sinnedPlan(4, 960, 565, 350, RATIO, 240).two).toBe(true);
    // story: seven notes still stand 200 px wide under a two-line name, fourteen do not
    const s7 = sn.sinnedPlan(7, 940, 800, 550, RATIO, 260);
    expect(s7.two).toBe(true);
    expect(s7.w).toBeGreaterThanOrEqual(200);
    expect(sn.sinnedPlan(14, 940, 800, 550, RATIO, 260).two).toBe(false);
    // the plan carries the grid of the band it chose
    expect(sn.sinnedPlan(7, 960, 565, 350, RATIO, 240).w).toBe(sn.sinnedGrid(7, 960, 565, RATIO, 240).w);
  });
  test("the name breaks after its comma, and a name without one stays whole", () => {
    expect(sn.sinnedLines("SANTA, I HAVE SINNED")).toEqual(["SANTA,", "I HAVE SINNED"]);
    expect(sn.sinnedLines("NO COMMA HERE")).toEqual(["NO COMMA HERE"]);
  });
  test("priority still sets the size of a note, gently", () => {
    expect(sn.sinnedScale("High")).toBe(1);
    expect(sn.sinnedScale("Medium")).toBeLessThan(1);
    expect(sn.sinnedScale("Low")).toBeLessThan(sn.sinnedScale("Medium"));
    expect(sn.sinnedScale("Low")).toBeGreaterThanOrEqual(0.8);
    expect(sn.sinnedScale("")).toBe(sn.sinnedScale("Medium"));
  });
});

describe("ad card • xmas season and the post-it", () => {
  const ad = lm as unknown as {
    adcardSeasons: () => string[];
    adFocusPoint: (iw: number, ih: number, W: number, H: number, focus: number[] | null) => number[] | null;
    adPostitBox: (spec: { w: number; h: number; keyTop: number; keySide: number }, face: number[] | null, logoBottom: number, limitY: number, want: number) => { x: number; y: number; s: number; right: boolean; tight: boolean };
  };
  const POST = { w: 1080, h: 1350, keyTop: 135, keySide: 50 }, STORY = { w: 1080, h: 1920, keyTop: 270, keySide: 60 };
  test("winter stays, xmas joins it", () => {
    expect(ad.adcardSeasons()).toEqual(["winter", "xmas"]);
  });
  test("the two pairs the xmas card adds clear their floors", () => {
    const pairs = newStylePairs().filter((p) => p.style === "adcard-xmas");
    expect(pairs.length).toBe(2);
    for (const p of pairs) expect(contrastRatio(p.text, p.field)).toBeGreaterThanOrEqual(p.kind === "small" ? 4.5 : 3.0);
  });
  test("the focus point lands where drawCover puts it", () => {
    expect(ad.adFocusPoint(1000, 1250, 1080, 1350, [0.3, 0.4])).toEqual([324, 540]);      // same ratio: no crop
    const wide = ad.adFocusPoint(3000, 2000, 1080, 1350, [0.5, 0.25])!;                    // sides cut, centred
    expect(wide[0]).toBeCloseTo(540, 5); expect(wide[1]).toBeCloseTo(337.5, 5);
    expect(ad.adFocusPoint(3000, 2000, 1080, 1350, [0, 0.5])![0]).toBeCloseTo(0, 5);       // focus on the left edge stays on it
    expect(ad.adFocusPoint(3000, 2000, 1080, 1350, [1, 0.5])![0]).toBeCloseTo(1080, 5);
    const tall = ad.adFocusPoint(1000, 3000, 1080, 1350, [0.5, 0.5])!;                     // top and bottom cut
    expect(tall[1]).toBeCloseTo(675, 5);
    expect(ad.adFocusPoint(3000, 2000, 1080, 1350, null)).toBeNull();
  });
  test("the note goes to the side away from the face, inside the key area, above the words", () => {
    for (const spec of [POST, STORY]) {
      for (const fx of [150, 300, 420, 660, 800, 950]) {
        for (const fy of [spec.keyTop + 60, spec.keyTop + 250, spec.keyTop + 420]) {
          const limit = spec.keyTop + 560, logoBottom = spec.keyTop + 140;
          const b = ad.adPostitBox(spec, [fx, fy], logoBottom, limit, 400);
          expect(b.right).toBe(fx < spec.w / 2);
          expect(b.x).toBeGreaterThanOrEqual(spec.keySide);
          expect(b.x + b.s).toBeLessThanOrEqual(spec.w - spec.keySide);
          expect(b.y).toBeGreaterThanOrEqual(b.right ? spec.keyTop : logoBottom);
          expect(b.y + b.s).toBeLessThanOrEqual(limit);
          // the face point is never under the paper unless the box says the fit is tight
          const inside = fx > b.x && fx < b.x + b.s && fy > b.y && fy < b.y + b.s;
          if (!b.tight) expect(inside).toBe(false);
        }
      }
    }
  });
  test("without a focus the note sits top right at the size asked for", () => {
    const b = ad.adPostitBox(POST, null, 275, 800, 400);
    expect(b.right).toBe(true); expect(b.s).toBe(400); expect(b.tight).toBe(false);
  });
});
