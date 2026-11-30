// DOM tests for set times in the Lineup Maker wizard: half wishes on the pick screen, the
// proposed order, the order screen's times, and the links and text that leave the tool.
import { describe, expect, test, beforeEach } from "bun:test";
import { buildLineupDOM, runScript, loadScript, setURL, type ShowCat } from "./helpers";

const SRC = loadScript("lineup-maker-2000.js");
const SHOWS: ShowCat[] = [
  { slug: "brew", title: "Comedy Brew: Open Mic", next: "2030-06-06T19:30:00+02:00", start: "2030-06-06T19:30:00+02:00", end: "2030-06-06T22:00:00+02:00", shape: "brew", stage: "19:50", hosts: ["hosty", "cohost"] },
  { slug: "plain", title: "Plain Show", next: "2030-06-07T20:00:00+02:00", start: "2030-06-07T20:00:00+02:00", end: "2030-06-07T22:00:00+02:00" },
];
const P = (slug: string, priority: string) => ({ slug, name: slug.toUpperCase(), priority });
const ROSTER = [
  P("hosty", "High"), P("cohost", "High"),
  P("h1", "High"), P("h2", "High"), P("h3", "High"), P("h4", "High"),
  P("m1", "Medium"), P("m2", "Medium"), P("m3", "Medium"),
  P("l1", "Low"), P("l2", "Low"), P("l3", "Low"), P("l4", "Low"),
];
const BILL = "l1,h1,m1,l2,h2,m2,l3,h3,m3,l4,h4";

let copied = "";
function boot(search: string) {
  buildLineupDOM({ shows: SHOWS, comedians: ROSTER });
  setURL(search, "/lineup/");
  copied = "";
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t: string) => { copied = t; return Promise.resolve(); } } });
  runScript(SRC);
}
const $ = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const $$ = (sel: string) => Array.from(document.querySelectorAll(sel)) as HTMLElement[];
const lastURL = () => new URL("https://x" + (window as unknown as { __lineupMakerLastURL: string }).__lineupMakerLastURL);
const byText = (sel: string, re: RegExp) => $$(sel).find((b) => re.test(b.textContent || "")) as HTMLElement;
const time = (key: string) => $(`[data-time="${key}"]`)!.textContent;
const rowSlugs = () => $$(".lineup-lab__rows > li").map((li) => li.getAttribute("data-slug") || li.getAttribute("data-spot") || "BREAK");
const copyText = (re: RegExp) => { byText(".lineup-lab__copy", re).click(); return copied; };

beforeEach(() => { (window as unknown as { __lineupMakerLastURL?: string }).__lineupMakerLastURL = undefined; });

describe("format step • show shapes", () => {
  test("the show's usual shape comes first and is marked", () => {
    boot("?show=brew&stage=format");
    const cards = $$(".lineup-lab__format-card");
    expect(cards.length).toBe(5);
    expect(cards[0].getAttribute("data-shape")).toBe("brew");
    expect(cards[0].textContent).toContain("Usual for this show");
    cards[0].click();
    expect(lastURL().searchParams.get("shape")).toBe("brew");
    expect(lastURL().searchParams.get("type")).toBe("split");
  });
  test("a show without a usual shape marks none; straight through is still one tap", () => {
    boot("?show=plain&stage=format");
    expect($(".lineup-lab__format-usual")).toBeNull();
    byText(".lineup-lab__format-card", /Straight Through/).click();
    expect(lastURL().searchParams.get("type")).toBe("flat");
    expect(lastURL().searchParams.get("shape")).toBe("even");
  });
});

describe("pick step • half wishes and the proposed order", () => {
  function pick(slugs: string[]) {
    for (const s of slugs) byText(".lineup-lab__result-btn", new RegExp("^" + s.toUpperCase() + "$")).click();
  }
  test("one tap cycles either, 1st half, 2nd half; a straight-through show does not ask", () => {
    boot("?show=brew&type=split&shape=brew&stage=pick");
    pick(["h1"]);
    const pref = () => $(".lineup-lab__chip-pref")!;
    expect(pref().textContent).toBe("either");
    pref().click();
    expect(pref().textContent).toBe("1st half");
    pref().click();
    expect(pref().textContent).toBe("2nd half");
    pref().click();
    expect(pref().textContent).toBe("either");
    boot("?show=plain&type=flat&shape=even&stage=pick");
    pick(["h1"]);
    expect($(".lineup-lab__chip-pref")).toBeNull();
  });

  test("Continue lands on a proposed order: Low acts first, strong acts after the break, the regular host in the host slot", () => {
    boot("?show=brew&type=split&shape=brew&stage=pick");
    pick(["hosty", ...BILL.split(",")]);
    byText("button.btn-ticket", /Continue/).click();
    const q = lastURL().searchParams;
    expect(q.get("host")).toBe("hosty");
    expect(q.get("first")).toBe("m1,l1,l2,m2,l3,l4,m3");
    expect(q.get("second")!.split(",").sort()).toEqual(["h1", "h2", "h3", "h4"]);
    expect(q.get("stage")).toBe("order");
  });

  test("two regular hosts on the bill: nobody is made host for you", () => {
    boot("?show=brew&type=split&shape=brew&stage=pick");
    pick(["hosty", "cohost", "l1"]);
    byText("button.btn-ticket", /Continue/).click();
    expect(lastURL().searchParams.get("host")).toBeNull();
  });

  test("a wish rides in the link and decides the half", () => {
    boot("?show=brew&type=split&shape=brew&stage=pick");
    pick(["h1", "h2", "m1", "l1"]);
    const chip = $$(".lineup-lab__chip").find((c) => /^H1/.test(c.textContent || ""))!;
    (chip.querySelector(".lineup-lab__chip-pref") as HTMLElement).click();   // 1st half
    byText("button.btn-ticket", /Continue/).click();
    const q = lastURL().searchParams;
    expect(q.get("want1")).toBe("h1");
    expect(q.get("first")!.split(",")).toContain("h1");
  });

  test("back from the order screen, one more act: the order is kept and the new act slots in before the closer", () => {
    boot("?show=brew&type=split&shape=brew&host=hosty&first=m1,l1,m2&second=h1,h2,h3&stage=pick");
    pick(["l2"]);
    byText("button.btn-ticket", /Continue/).click();
    const q = lastURL().searchParams;
    expect(q.get("first")).toBe("m1,l1,l2,m2");
    expect(q.get("second")).toBe("h1,h2,h3");
    expect(q.get("host")).toBe("hosty");
  });
});

describe("order step • set times", () => {
  const ORDER = "?show=brew&type=split&shape=brew&host=hosty&first=m1,l1,l2,m2,l3,l4,m3&second=h1,h2,h3,h4&stage=order";

  test("every act and host spot shows its minutes, the clock runs from the stage start, and the show ends on time", () => {
    boot(ORDER);
    expect(rowSlugs()).toEqual(["@1", "m1", "l1", "l2", "m2", "l3", "l4", "m3", "BREAK", "@2", "h1", "h2", "h3", "h4"]);
    expect(time("m1")).toBe("7 min");
    expect(time("l1")).toBe("5 min");
    expect(time("m2")).toBe("5 min");
    expect(time("m3")).toBe("7 min");
    expect(time("h1")).toBe("10 min");
    expect(time("@1")).toBe("13 min");
    expect(time("@2")).toBe("12 min");
    expect($('[data-spot="@1"] .lineup-lab__at')!.textContent).toBe("19:50");
    expect($(".lineup-lab__fit")!.className).toContain("is-ok");
    expect($(".lineup-lab__fit")!.textContent).toContain("Ends 22:00, right on time.");
    expect($(".lineup-lab__interval-label")!.textContent).toBe("BREAK · 15 min");
  });

  test("a time set by hand is pinned, survives other edits, and Auto hands it back", () => {
    boot(ORDER);
    $('[data-time="l1"]')!.click();
    byText('[data-timebox="l1"] .lineup-lab__timebtn', /^10$/).click();
    expect(time("l1")).toBe("10 min");
    expect($('[data-time="l1"]')!.className).toContain("is-pinned");
    expect(time("@1")).toBe("10 min");                       // the host gives the minutes back first
    (document.querySelector('[data-slug="l4"] .lineup-lab__tag--rm') as HTMLElement).click();
    expect(time("l1")).toBe("10 min");
    byText('[data-timebox="l1"] .lineup-lab__timebtn', /^Auto$/).click();
    expect(time("l1")).toBe("5 min");
    expect($('[data-time="l1"]')!.className).not.toContain("is-pinned");
  });

  test("a drop-out stretches the host; too many acts turn the line red with the minutes over", () => {
    boot(ORDER);
    (document.querySelector('[data-slug="h4"] .lineup-lab__tag--rm') as HTMLElement).click();
    expect(time("@1")).toBe("15 min");
    expect($(".lineup-lab__fit")!.textContent).toContain("to spare");
    boot("?show=brew&type=split&shape=brew&start=2100&end=2200&first=l1,l2,l3,l4&second=h1,h2,h3,h4&stage=order");
    expect($(".lineup-lab__fit")!.className).toContain("is-over");
    expect($(".lineup-lab__fit")!.textContent).toMatch(/\d+ min over/);
  });

  test("an act in the half it did not ask for is flagged", () => {
    boot("?show=brew&type=split&shape=brew&first=l1,m1&second=h1&want2=l1&want1=m1&stage=order");
    expect($('[data-slug="l1"] .lineup-lab__want')!.className).toContain("is-miss");
    expect($('[data-slug="m1"] .lineup-lab__want')!.className).not.toContain("is-miss");
  });

  test("the saved link names every time and the pins, and reopens to the same times", () => {
    boot(ORDER);
    $('[data-time="h4"]')!.click();
    byText('[data-timebox="h4"] .lineup-lab__timebtn', /^15$/).click();
    const link = copyText(/Save lineup/);
    const q = new URL(link).searchParams;
    expect(q.get("shape")).toBe("brew");
    expect(q.get("start")).toBe("1950");
    expect(q.get("end")).toBe("2200");
    expect(q.get("brk")).toBe("15");
    expect(q.get("pin")).toBe("h4");
    // each name is written once, with its minutes; the host spots ride in open=
    expect(q.get("first")).toBe("m1:7,l1:5,l2:5,m2:5,l3:5,l4:5,m3:7");
    expect(q.get("second")).toBe("h1:10,h2:10,h3:10,h4:15");
    expect(q.get("open")).toBe("10,10");
    expect(q.has("mins")).toBe(false);
    expect(new URL(copyText(/promo/i)).search).not.toMatch(/%3A|:\d|open=/);
    expect(copyText(/Stage Timer link/)).toBe(link);
    boot(new URL(link).search);
    expect(time("h4")).toBe("15 min");
    expect($('[data-time="h4"]')!.className).toContain("is-pinned");
    expect(time("@1")).toBe("10 min");
  });

  test("a link that names every time is shown as it is, even where the solver would differ", () => {
    boot("?show=brew&type=split&shape=brew&start=1950&end=2200&brk=15&gap=1&first=m1:6,l1:4&second=h1:9&open=11,11&stage=order");
    expect([time("@1"), time("m1"), time("l1"), time("h1")]).toEqual(["11 min", "6 min", "4 min", "9 min"]);
    expect($('[data-time="m1"]')!.className).not.toContain("is-pinned");
  });

  test("the running order text carries minutes, host spots, half starts and the end", () => {
    boot(ORDER);
    const text = copyText(/running order/);
    expect(text).toContain("First half, 19:50:\nHost: 13 min\n1. M1 - 7 min\n2. L1 - 5 min");
    expect(text).toContain("BREAK 15 min, about 20:49");
    expect(text).toContain("Second half, about 21:04:\nHost: 12 min\n8. H1 - 10 min");
    expect(text.endsWith("Ends about 22:00")).toBe(true);
  });

  test("Suggest order rearranges by the shape and Undo puts it back", () => {
    boot("?show=brew&type=split&shape=brew&first=h1,h2,l1&second=l2,m1&stage=order");
    byText(".lineup-lab__linkbtn", /Suggest order/).click();
    expect(rowSlugs()).toEqual(["@1", "m1", "l1", "l2", "BREAK", "@2", "h1", "h2"]);
    byText(".lineup-lab__linkbtn", /Undo/).click();
    expect(rowSlugs()).toEqual(["@1", "h1", "h2", "l1", "BREAK", "@2", "l2", "m1"]);
  });

  test("the show times panel changes the window", () => {
    boot(ORDER);
    const end = $('[data-field="end"]') as HTMLInputElement;
    end.value = "21:30";
    end.dispatchEvent(new Event("change"));
    expect($(".lineup-lab__fit")!.className).toContain("is-over");     // half an hour less cannot fit
    expect($(".lineup-lab__fit")!.textContent).toContain("9 min over");
    expect(time("@1")).toBe("10 min");
    expect(new URL(copyText(/Save lineup/)).searchParams.get("end")).toBe("2130");
  });
});

describe("anti • times off and promo links", () => {
  const OFF = "?show=brew&type=split&host=hosty&first=m1,l1&second=h1&times=0&stage=order";
  test("times=0: no time chips, no spot rows, the old text, and the switch to bring them back", () => {
    boot(OFF);
    expect($$("[data-time]").length).toBe(0);
    expect($$("[data-spot]").length).toBe(0);
    expect($(".lineup-lab__fit")).toBeNull();
    expect($(".lineup-lab__interval-label")!.textContent).toBe("BREAK");
    expect(copyText(/running order/)).toBe("🎤 Comedy Brew - Thu · 6 Jun\nHost: HOSTY\n\nFirst half:\n1. M1\n2. L1\n\nBREAK\n\nSecond half:\n3. H1");
    const link = new URL(copyText(/Save lineup/)).searchParams;
    expect(link.get("times")).toBe("0");
    expect(link.get("mins")).toBeNull();
    byText(".lineup-lab__linkbtn", /Add set times/).click();
    expect($$("[data-time]").length).toBe(5);
  });
  test("promo, thank-you and ticket links never carry timing params", () => {
    boot("?show=brew&type=split&shape=brew&host=hosty&first=m1,l1&second=h1&want1=m1&stage=order");
    for (const re of [/promo link/, /thank-you link/, /direct ticket link/]) {
      const q = new URL(copyText(re)).searchParams;
      for (const k of ["shape", "mins", "pin", "start", "end", "brk", "gap", "want1", "want2", "times"]) expect(q.has(k)).toBe(false);
    }
  });
});
