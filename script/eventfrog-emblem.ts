// Puts a flyer on ONE Comedy Brew date on Eventfrog, for a one-off night (first use: the
// Christmas special of 17 December 2026). Every date normally shows the standing Comedy Brew
// flyer it was copied with; this replaces the image of one date and nothing else.
//
//   bun script/eventfrog-emblem.ts --date 2026-12-17 --file <flyer.png>            # dry run: the event, its flyer now, the file's size
//   bun script/eventfrog-emblem.ts --date 2026-12-17 --file <flyer.png> --apply    # upload, read back
//   ... --credits "IN YOUR FACE Comedy"                                            # the credits line (default: the one on the page now)
//
// The file is a PNG in the 784 x 479 ratio (Eventfrog resizes a larger one). To go back,
// run it again with the standing flyer. Needs EVENTFROG_ORGANIZER_WRITE, like the copy script.
import { existsSync, readFileSync } from "node:fs";
import { eventfrogFromEnv } from "./lib/eventfrog-api";
import { checkEmblem, eventfrogWriterFromEnv } from "./lib/eventfrog-write";
import { COMEDY_BREW, groupIdFromPost, zurichDate, type EventLite } from "./eventfrog-content";
import { fail, flagBool, flagString, log, parseArgs } from "./lib/email/cli";

interface Emblem { url?: string; credits?: string; width?: number; height?: number }
type WithEmblem = EventLite & { localizedInfo?: { locale: string; title?: string; emblem?: Emblem }[] };

/** The one upcoming, uncancelled event of the group on that Zürich date. Pure. */
export function eventOn(events: EventLite[], date: string): EventLite {
  const hits = events.filter((e) => !e.cancelled && zurichDate(e.beginDate) === date);
  if (hits.length !== 1) throw new Error(`${hits.length} events on ${date}, wanted exactly one`);
  return hits[0];
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (flagBool(args, "help")) { console.log(readFileSync(import.meta.path, "utf8").split("\n").slice(0, 11).join("\n")); return; }
  const date = flagString(args, "date");
  const file = flagString(args, "file");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("--date wants YYYY-MM-DD");
  if (!file || !existsSync(file)) fail("--file wants a PNG that exists");
  const size = checkEmblem(readFileSync(file!));

  const ef = eventfrogFromEnv();
  const groupId = groupIdFromPost(COMEDY_BREW.slug);
  const events = (await ef.getAll<EventLite>("/organizer/v1/events", { groupId })).data;
  const ev = eventOn(events, date!);
  const path = `/organizer/v1/events/${ev.id}`;
  const before = (await ef.get<WithEmblem>(path)).localizedInfo?.[0];
  if (!before?.locale) fail("event has no localized info");
  const credits = flagString(args, "credits") || before!.emblem?.credits || "IN YOUR FACE Comedy";
  log(`${date}: event ${ev.id}, "${before!.title}"`);
  log(`  flyer now: ${before!.emblem?.url || "none"} (${before!.emblem?.width} x ${before!.emblem?.height})`);
  log(`  new file:  ${file} (${size.w} x ${size.h}), credits "${credits}"`);
  if (!flagBool(args, "apply")) { log("\nDry run. Add --apply to upload."); return; }

  await eventfrogWriterFromEnv().putEmblem(ev.id, before!.locale, file!, credits);
  const after = (await ef.get<WithEmblem>(path)).localizedInfo?.[0]?.emblem;
  log(`  flyer after: ${after?.url || "none"} (${after?.width} x ${after?.height})`);
  if (!after?.url || after.url === before!.emblem?.url) fail("uploaded, but the page still names the old image");
}

if (import.meta.main) {
  main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
}
