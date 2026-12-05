#!/usr/bin/env ruby
# frozen_string_literal: true

# Force UTF-8 reads — cron defaults Ruby to US-ASCII, and venues.yml / posts hold
# non-ASCII bytes (Zürich, Español). See repo CLAUDE.md "Rules that bite".
Encoding.default_external = Encoding::UTF_8

#
# refresh-calendar-data.rb
#
# Builds _data/calendar.yml — the local, EventFrog-derived list of EVERY upcoming
# show instance — so the /calendar/ page can be generated accurately instead of
# hand-maintained.
#
# Why this exists separately from refresh-next-event-dates.rb:
#   - that script rolls each show's *next* date into its _posts front matter.
#   - this one captures *all* upcoming instances of *all* shows into one data file.
#
# How it works (EventFrog is now a client-rendered SPA, so the old `datecol`
# group-table scraping is dead — this uses the still-server-rendered pages):
#
#   1. For each _posts/*.md with an EventFrog `ticket_url`:
#   2. Resolve the URL (follow redirects, browser UA). EventFrog lands on either
#      a GROUP listing page (/p/{groups|gruppen|groupes}/…-{id}.html) or a single
#      INDIVIDUAL event page (/p/{category}/…-{id}.html with JSON-LD).
#   3. From a group page, collect every individual event page link.
#   4. Fetch each individual event page and parse its <script type=ld+json> Event
#      block: startDate, endDate, eventStatus, location, and first CHF price.
#   5. Keep future, non-cancelled events; attach the local show identity (slug,
#      title, on-site URL, venue) and write a sorted _data/calendar.yml.
#
# Non-EventFrog ticket URLs (eventbrite, etc.) are skipped on purpose.
# Ticket URLs that no longer resolve (dead vanity slugs) are recorded under
# `unresolved:` so they are visible, not silently dropped.
#
# Per-show city filter (opt-in):
#   A post may set `event_city_filter: Zürich` in its front matter. When present,
#   only events whose schema.org Place address city matches that value survive.
#   La Tarima's group mixes Zürich and Basel dates, and the calendar (plus
#   refresh-next-event-dates.rb, which rolls next_event_date / venue_slug /
#   price_chf back into the post) must only ever see the Zürich ones. Matching is
#   case AND diacritic insensitive, so Zürich, Zurich and zürich are one city.
#   Filtering runs before venue resolution, so a venue in an excluded city is
#   never minted into venues.yml. Posts without the key are untouched.
#
# Per-show venue filter (opt-in):
#   A post may set `event_venue_filter: robins` (a venues.yml slug). Only events
#   whose schema.org Place maps to that venue survive, so a show we run at one room
#   never appears on the site for a night somewhere else (Gratis Comedy Zum
#   Mitnehmen, 2026-12-05). It runs before venue resolution too, so nothing is
#   minted. A slug that is not in venues.yml drops every event of the show and says
#   so: this filter fails closed.
#
# EventFrog error page:
#   A deleted series redirects to /error404.html with HTTP 200, and that page lists
#   unrelated "you might like" events. It is treated as unresolved, never scraped
#   (from 3 to 5 Dec 2026 it put a poetry slam and a gala dinner on the calendar
#   under Gratis Comedy Zum Mitnehmen).
#
# Usage:
#   ruby script/refresh-calendar-data.rb              # fetch + write _data/calendar.yml
#   ruby script/refresh-calendar-data.rb --dry-run    # fetch + print, write nothing
#   ruby script/refresh-calendar-data.rb --verbose    # per-event detail
#   ruby script/refresh-calendar-data.rb --quiet       # errors + summary only

require "net/http"
require "uri"
require "time"
require "date"
require "json"
require "yaml"
require "optparse"

ROOT       = File.expand_path("..", __dir__)
POSTS_DIR  = File.join(ROOT, "_posts")
DATA_FILE  = File.join(ROOT, "_data", "calendar.yml")
PAST_FILE  = File.join(ROOT, "_data", "calendar_past.yml")
# Upcoming dates of every alternative Eventfrog listing declared under `ticket_variants:`
# on a post (a second group with its own flyer and description). Read ONLY by the /go/
# catalogs, the link builder and the traffic report; the calendar never sees it.
# docs/campaign-links.md, "Ticket variants".
VARIANTS_FILE = File.join(ROOT, "_data", "ticket_variants.yml")
VENUES     = File.join(ROOT, "_data", "venues.yml")
# Written on every real run, changed or not. The 09:00 job reverts a calendar.yml whose
# only difference is generated_at, so on a quiet day that stamp stays put; the email
# scripts read this file to tell "nothing changed" from "the job did not run". Gitignored.
STAMP_FILE = File.join(ROOT, "script", "refresh-out", "calendar-checked-at")
# EventFrog group pages only list UPCOMING instances, so a show that has happened
# can't be re-fetched. We accumulate recent-past events from our own daily
# snapshots instead: every run, events that have rolled into the past are carried
# into calendar_past.yml (kept separate so calendar.yml stays lean). Consumed by
# the crowdwork tool's `thanks` workflow to find the just-finished show.
PAST_WINDOW_DAYS = 35
# Every time is written as Zürich wall-clock time with the offset Zürich has on
# that day (+02:00 in summer, +01:00 in winter). Consumers read the clock time
# straight out of the string (home cards, /calendar/, Week Story, emails), so a
# fixed +02:00 would show winter shows one hour late. Setting TZ makes
# Time#getlocal use the Zürich rules wherever the script runs.
ENV["TZ"] = "Europe/Zurich"
USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " \
             "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
GROUP_PATH_RE = %r{/p/(?:groups|gruppen|groupes|groupes)/}i
# Individual EventFrog event page: /{lang}/p/{category}/…-{long-id}.html
EVENT_LINK_RE = %r{/[a-z]{2}/p/[a-z0-9-]+/[^"'<>]*-\d{10,}\.html}i

options = { dry_run: false, verbose: false, quiet: false }
OptionParser.new do |o|
  o.on("--dry-run") { options[:dry_run] = true }
  o.on("--verbose") { options[:verbose] = true }
  o.on("--quiet")   { options[:quiet]   = true }
end.parse!

def say(msg, options)  = (puts msg unless options[:quiet])
def vsay(msg, options) = (puts msg if options[:verbose] && !options[:quiet])

# ---------- HTTP ----------

# GET a URL following redirects. Returns [final_uri_string, http_code_int, body].
# Never raises on HTTP status — the caller decides what a 404 means.
def http_get(url, limit = 6)
  raise "too many redirects" if limit <= 0
  uri = URI(url)
  Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https",
                  open_timeout: 10, read_timeout: 20) do |http|
    req = Net::HTTP::Get.new(uri.request_uri)
    req["User-Agent"] = USER_AGENT
    req["Accept-Language"] = "en"
    res = http.request(req)
    case res
    when Net::HTTPRedirection
      http_get(URI.join(url, res["location"]).to_s, limit - 1)
    else
      [url, res.code.to_i, res.body.to_s]
    end
  end
end

# ---------- Front matter ----------

def front_matter(path)
  raw = File.read(path, encoding: "UTF-8")
  return {} unless raw.start_with?("---")
  fm = raw.split(/^---\s*$/, 3)[1]
  fm ? (YAML.safe_load(fm, permitted_classes: [Date, Time], aliases: true) || {}) : {}
rescue Psych::Exception
  {}
end

def venues
  @venues ||= (YAML.safe_load(File.read(VENUES)) || {} rescue {})
end

# ---------- Resolved ticket URL write-back ----------
# Some posts use an EventFrog vanity slug as their ticket_url (eventfrog.ch/pulpnonfiction/).
# That is what we WANT on the show pages (short, brandable), but the campaign-link layer
# (/go/ + /linkbuilder/ — see docs/campaign-links.md) prefers the real destination so the
# redirect skips EventFrog's extra vanity hop. Since extract_show already follows the
# redirects, we capture the landing URL here and mirror it into hidden front matter:
#
#   ticket_url_resolved: <final_url>    # only when it differs from ticket_url
#
# Nothing on the site renders this field except _includes/go-catalogs.liquid
# (`ticket_url_resolved | default: ticket_url`). Rules:
#   - written only when the resolved URL differs from ticket_url AND is on eventfrog.ch
#   - updated in place when the vanity slug starts landing somewhere new
#   - removed when ticket_url and its resolution converge (no stale hidden state)
#   - the edit is line surgery inside the front matter block; posts are hand-written
#     files and are never YAML-re-dumped (formatting and comments survive)
# The daily refresh-next-event-dates.rb run commits _posts wholesale afterwards, so
# these writes ride the existing "chore: refresh calendar data" commit.
def sync_resolved_ticket_url(show, final_url, options)
  return if final_url.to_s.empty?
  begin
    return unless URI(final_url).host.to_s.include?("eventfrog")
  rescue URI::Error
    return
  end

  desired = final_url == show[:ticket_url] ? nil : final_url
  path = File.join(POSTS_DIR, show[:file])
  raw = File.read(path, encoding: "UTF-8")
  m = raw.match(/\A---\n(.*?\n)---\n/m)
  return unless m
  fm = m[1]

  current = fm[/^ticket_url_resolved:\s*(\S+)\s*$/, 1]
  return if current == desired || (current.nil? && desired.nil?)

  new_fm =
    if desired && current
      fm.sub(/^ticket_url_resolved:.*$/, "ticket_url_resolved: #{desired}")
    elsif desired
      # Insert directly under ticket_url so the pairing is obvious to a human.
      fm.sub(/^(ticket_url:.*\n)/, "\\1ticket_url_resolved: #{desired}\n")
    else
      fm.sub(/^ticket_url_resolved:.*\n/, "")
    end
  return if new_fm == fm   # e.g. no ticket_url line matched — leave the post alone

  action = desired ? (current ? "updated" : "added") : "removed"
  if options[:dry_run]
    say("  [resolved]   #{show[:slug]} — would have #{action} ticket_url_resolved#{desired ? ": #{desired}" : ""}", options)
    return
  end
  File.write(path, raw.sub(m[1]) { new_fm })   # block form: no \1-interpretation in the replacement
  say("  [resolved]   #{show[:slug]} — #{action} ticket_url_resolved#{desired ? ": #{desired}" : ""}", options)
end

# ---------- Venue resolution (per-event, from EventFrog JSON-LD location) ----------
# Shows like La Tarima and Random Facts Exchange move venue per event, so the venue
# can't come from the post's static venue_slug — it's read from each event's
# schema.org Place. We map that Place back to a venues.yml slug (matching curated
# venues by name so "ROBIN's Coffee" → robins, "Amboss Rampe" → ambossrampe), and
# mint + queue a new slug for any venue we've never seen. Curated venues are never
# overwritten; new ones are appended with the address EventFrog gives us (website /
# google_maps_url left blank for a human to fill).

def new_venues = (@new_venues ||= {})

def alnum(s) = s.to_s.downcase.gsub(/[^a-z0-9]/, "")

# Case- and diacritic-insensitive comparison key. `alnum` alone cannot do this: it
# deletes every non a-z0-9 character outright, so "Zürich" collapses to "zrich"
# and would never equal "Zurich". NFD decomposes "ü" into "u" plus a combining
# diaeresis; dropping the combining marks (\p{Mn}) leaves plain ASCII for `alnum`
# to finish. The encode pass keeps this total: a stray invalid byte becomes U+FFFD
# instead of raising and taking a whole show down. UTF-8 is forced at the top of
# this file, so this behaves identically under cron's US-ASCII default.
def fold(s)
  utf8 = s.to_s.encode(Encoding::UTF_8, invalid: :replace, undef: :replace)
  alnum(utf8.unicode_normalize(:nfd).gsub(/\p{Mn}/, ""))
end

CH_NAMES = %w[switzerland schweiz suisse svizzera ch].freeze
def normalize_country(c)
  CH_NAMES.include?(c.to_s.downcase.strip) ? "CH" : c.to_s.strip
end

def venue_slugify(name)
  name.to_s.downcase.gsub(/[^a-z0-9]+/, "-").gsub(/\A-+|-+\z/, "")
end

# The known venue (curated or minted this run) a Place name maps to, or nil.
# Never mints, so the venue filter can ask without side effects.
def match_venue(loc_name)
  return nil if loc_name.to_s.empty?
  key = alnum(loc_name)
  venues.merge(new_venues).each do |slug, v|
    s = slug.to_s.gsub(/[^a-z0-9]/, "")
    n = alnum(v && v["name"])
    return slug if (s.length >= 4 && key.include?(s)) ||
                   (n.length >= 4 && (key.include?(n) || n.include?(key)))
  end
  nil
end

def resolve_venue(loc_name, addr)
  return nil if loc_name.to_s.empty?
  known = match_venue(loc_name)
  return known if known
  slug = venue_slugify(loc_name)
  return nil if slug.empty?
  new_venues[slug] = {
    "name"        => loc_name,
    "street"      => (addr && addr["street"].to_s.empty? ? nil : addr&.dig("street")),
    "postal_code" => (addr && addr["postal_code"].to_s.empty? ? nil : addr&.dig("postal_code")),
    "city"        => (addr && addr["city"].to_s.empty? ? nil : addr&.dig("city")),
    "country"     => (addr && normalize_country(addr["country"]).then { |c| c.empty? ? nil : c })
  }.compact
  slug
end

def venue_name_for(slug)
  v = venues[slug] || new_venues[slug]
  v && v["name"]
end

# Non-destructively append any newly-discovered venues to _data/venues.yml,
# preserving the existing curated file verbatim. Only slugs not already present
# are appended. Returns the slugs actually written.
def append_new_venues
  return [] if new_venues.empty?
  existing = File.read(VENUES)
  yq = ->(s) { '"' + s.to_s.gsub("\\", "\\\\").gsub('"', '\\"') + '"' }
  added = []
  blocks = new_venues.filter_map do |slug, v|
    next if existing =~ /^#{Regexp.escape(slug)}:\s*$/
    added << slug
    lines = ["", "#{slug}:", "  name: #{yq.call(v["name"])}"]
    lines << "  street: #{yq.call(v["street"])}"           if v["street"]
    lines << "  postal_code: #{yq.call(v["postal_code"])}" if v["postal_code"]
    lines << "  city: #{yq.call(v["city"])}"               if v["city"]
    lines << "  country: #{yq.call(v["country"])}"         if v["country"]
    lines << "  # website + google_maps_url: add by hand (not in EventFrog data)"
    lines.join("\n")
  end
  return [] if blocks.empty?
  File.write(VENUES, existing.rstrip + "\n" + blocks.join("\n") + "\n")
  added
end

# Every _posts show with a ticket_url → identity hash the calendar can link to.
def shows
  Dir[File.join(POSTS_DIR, "*.md")].sort.filter_map do |path|
    fm = front_matter(path)
    url = fm["ticket_url"].to_s
    next if url.empty?
    permalink = fm["permalink"].to_s
    slug = permalink.gsub(%r{^/|/$}, "")
    slug = File.basename(path, ".md").sub(/\A\d{4}-\d{2}-\d{2}-/, "") if slug.empty?
    {
      file: File.basename(path),
      slug: slug,
      title: fm["title"].to_s,
      name: short_name(fm["title"].to_s),
      url: permalink.empty? ? "/#{slug}/" : permalink,
      venue: fm["venue_slug"],
      city_filter: fm["event_city_filter"],   # optional; see "Per-show city filter" above
      venue_filter: fm["event_venue_filter"], # optional; see "Per-show venue filter" above
      ticket_url: url,
      variants: ticket_variants(fm, slug)
    }
  end
end

# `ticket_variants:` on a post: a list of {id, label, ticket_url}. Malformed entries are
# dropped with a warning rather than aborting the show (the calendar must still refresh).
def ticket_variants(fm, slug)
  list = fm["ticket_variants"]
  return [] unless list.is_a?(Array)
  list.filter_map do |v|
    next unless v.is_a?(Hash)
    id = v["id"].to_s.strip
    url = v["ticket_url"].to_s.strip
    if id !~ /\A[a-z0-9-]+\z/ || url !~ %r{\Ahttps://\S+\z}
      warn "  [variant]    #{slug}: skipped malformed ticket_variants entry #{v.inspect}"
      next
    end
    { id: id, label: v["label"].to_s.strip, ticket_url: url }
  end
end

# The show name: the title up to the first separator (" • ", " | ", " ‣ ", " · ", " - " (also an em or en dash with spaces), ": "). The show-name contract: _includes/title-parts.liquid, CLAUDE.md
# "Things that bite". A bare colon ("19:30") is not a separator.
def short_name(title)
  n = title.split(/\s[•|‣·]\s|\s[\u2014\u2013-]\s|:\s/).first.to_s.strip
  n.empty? ? title.strip : n
end

# ---------- EventFrog parsing ----------

# Parse the first JSON-LD <script> block on an event page and return the Event
# object (handles bare object, array, and @graph), or nil.
def event_jsonld(html)
  html.scan(%r{<script[^>]*application/ld\+json[^>]*>(.*?)</script>}m).each do |m|
    doc = JSON.parse(m[0]) rescue next
    candidates = doc.is_a?(Array) ? doc : (doc["@graph"] || [doc])
    candidates = [candidates] unless candidates.is_a?(Array)
    ev = candidates.find { |o| o.is_a?(Hash) && o["@type"].to_s == "Event" }
    return ev if ev
  end
  nil
end

# FIRST CHF price across schema.org offers (Offer | array | nil) → rounded int or nil.
# EventFrog lists offers in display order — the first CHF offer is the headline
# ticket type (e.g. "FREE SEATING"). We deliberately take the FIRST, not the
# cheapest: a `.min` would pick concession tiers like "Students" (CHF 5) or a
# "Flex" cancellation tier over the actual entry price (CHF 10). Order is
# preserved through JSON.parse → filter_map, so `.first` is the page's first price.
def first_chf_price(offers)
  list = offers.is_a?(Array) ? offers : [offers]
  prices = list.filter_map do |o|
    next unless o.is_a?(Hash) && o["priceCurrency"].to_s.upcase == "CHF"
    p = o["price"] || o["lowPrice"]   # an AggregateOffer carries lowPrice/highPrice, no price
    Float(p) rescue nil
  end
  prices.empty? ? nil : prices.first.round
end

# Parse an EventFrog Event JSON-LD into a normalized instance hash, or nil if it
# has no valid start. Times are normalized to ISO-8601 with the Zurich offset.
def parse_event(ev, ticket_url)
  start_t = (Time.parse(ev["startDate"].to_s) rescue nil)
  return nil unless start_t
  end_t = (Time.parse(ev["endDate"].to_s) rescue nil)
  loc = ev["location"]
  loc = loc.first if loc.is_a?(Array)
  addr = loc.is_a?(Hash) ? loc["address"] : nil
  addr = addr.first if addr.is_a?(Array)
  {
    "start"     => start_t,
    "end"       => end_t,
    "status"    => ev["eventStatus"].to_s.split("/").last,   # e.g. EventScheduled
    "location"  => (loc.is_a?(Hash) ? loc["name"].to_s : nil),
    "address"   => (addr.is_a?(Hash) ? {
      "street"      => addr["streetAddress"].to_s,
      "city"        => addr["addressLocality"].to_s,
      "postal_code" => addr["postalCode"].to_s,
      "country"     => addr["addressCountry"].to_s
    } : nil),
    "price_chf" => first_chf_price(ev["offers"]),
    "eventfrog_name" => ev["name"].to_s,
    "ticket_url"     => ticket_url
  }
end

# Given a resolved ticket page, return the list of individual event URLs to parse.
# Classification is by CONTENT, not URL path: EventFrog serves a recurring show's
# group id under BOTH /p/groups/{id} and /p/{category}/{id}, and a vanity slug may
# land on (or get redirected to) the category path — but either way the page's body
# lists the upcoming instances. So:
#   - if the page links to sibling event pages → return those instances
#   - else (a true one-off) → return just the page itself
# The page's own {id} self-links are excluded. For a non-group landing page we keep
# only siblings sharing the landing page's slug stem, so an unrelated "more events"
# link can't pull a different show in.
# A series page is recognised by CONTENT as well as by path: EventFrog redirects
# /p/groups/{id} to /p/{category}/{series-slug}-{id}, and the series slug is the
# series TITLE, which need not share a stem with the dates' titles (since
# 2026-10-14 eventfrog-content.ts titles the Comedy Brew series and its dates
# differently). Only a group page offers an event-group ICS feed for its own id
# (/stream/{lang}/eventgroup/{id}.ics); a date page offers /stream/{lang}/event/{id}.ics.
# Without this, the stem filter dropped every date, the fallback returned the group
# page itself, and its JSON-LD (ONE Event spanning the whole series, startDate = the
# next date, endDate = the last) became a ten-week "night" on the calendar and the
# staff calendar (Comedy Brew, 2026-10-15).
def group_page?(requested_url, final_url, own_id, html)
  return true if requested_url.to_s =~ GROUP_PATH_RE || final_url =~ GROUP_PATH_RE
  !own_id.nil? && html.include?("/eventgroup/#{own_id}.ics")
end

def event_urls_from(final_url, html, requested_url = nil)
  own_id = final_url[/-(\d{10,})\.html/, 1]
  stem   = final_url[%r{/([^/]+?)-\d{10,}\.html\z}, 1]
  is_group = group_page?(requested_url, final_url, own_id, html)

  kids = html.scan(EVENT_LINK_RE).map(&:strip).uniq
             .reject { |l| l =~ GROUP_PATH_RE }
             .reject { |l| own_id && l.include?(own_id) }
  kids = kids.select { |l| stem && l =~ %r{/#{Regexp.escape(stem)}[-/]} } unless is_group

  # A series page without date links has nothing upcoming; it is never a night itself.
  return [] if is_group && kids.empty?
  kids.empty? ? [final_url] : kids.map { |l| URI.join(final_url, l).to_s }
end

# A ticket_url that names ONE instance of a series lists no siblings: the page
# links to its group and nothing else, so the show drops off the calendar the day
# that instance passes (promessi-spassi, 2026-09-17). Returns the group page that
# a single event page belongs to, or nil for a true one-off or a group page.
def group_url_from(final_url, html)
  return nil if final_url =~ GROUP_PATH_RE
  link = html.scan(EVENT_LINK_RE).map(&:strip).find { |l| l =~ GROUP_PATH_RE }
  link && URI.join(final_url, link).to_s
end

# ---------- City filter ----------

# Keep only the events matching a show's `event_city_filter`. Returns
# [kept_events, dropped_count]. An absent or blank filter is a no-op, so every
# show without the key keeps its previous behaviour exactly.
#
# An event whose Place carries no city is DROPPED, not kept: the point of the
# filter is that downstream (calendar.yml, no_upcoming, venue minting) never sees
# another city, and "unknown" is not a match. Verbose mode names each dropped
# event so a wrong drop is diagnosable without re-running the scrape.
def apply_city_filter(events, show, options)
  city = show[:city_filter]
  return [events, 0] if city.to_s.strip.empty?

  want = fold(city)
  if want.empty?
    # e.g. `event_city_filter: "-"`. Filtering on nothing would silently drop the
    # entire show, so refuse the filter loudly and keep every event instead.
    say("  [filter]     #{show[:slug]}: event_city_filter #{city.inspect} has no comparable characters, ignoring", options)
    return [events, 0]
  end

  kept = events.select do |inst|
    got = inst.dig("address", "city")
    next true if fold(got) == want
    vsay("      - dropped #{inst["eventfrog_name"].to_s.strip} (city #{got.to_s.strip.empty? ? "missing" : got.strip.inspect})", options)
    false
  end
  [kept, events.size - kept.size]
end

# ---------- Venue filter ----------

# Keep only the events at a show's `event_venue_filter` venue. Returns
# [kept_events, dropped_count]. An absent or blank filter is a no-op. An event
# with no Place, or a Place that maps to another venue or to none, is dropped.
# Unlike the city filter this one fails closed: a slug missing from venues.yml
# drops everything, because its whole job is to keep foreign rooms off the site.
def apply_venue_filter(events, show, options)
  want = show[:venue_filter].to_s.strip
  return [events, 0] if want.empty?

  unless venues.key?(want)
    say("  [filter]     #{show[:slug]}: event_venue_filter #{want.inspect} is not a slug in venues.yml, dropping all #{events.size} event(s)", options)
    return [[], events.size]
  end

  kept = events.select do |inst|
    got = match_venue(inst["location"])
    next true if got == want
    vsay("      - dropped #{inst["eventfrog_name"].to_s.strip} (venue #{inst["location"].to_s.strip.empty? ? "missing" : inst["location"].strip.inspect})", options)
    false
  end
  [kept, events.size - kept.size]
end

# EventFrog answers a deleted event or series with a redirect to this page and
# HTTP 200. It carries links to unrelated events, so it must never be scraped.
ERROR_PAGE_RE = %r{/error\d{3}\.html}

# ---------- Per-show extraction ----------

# Fetch each event page and keep the parsed instances that are still to come.
def future_events(event_urls, now, options)
  events = []
  event_urls.each do |ev_url|
    _f, ev_code, ev_html = http_get(ev_url)
    next unless ev_code == 200
    ev = event_jsonld(ev_html)
    next unless ev
    inst = parse_event(ev, ev_url)
    next unless inst && inst["start"] > now             # ISC-9 / ISC-18: future only
    next if inst["status"] == "EventCancelled"
    # A night never spans more than a day. An Event whose end lies further out is a
    # series page's JSON-LD, and every consumer of calendar.yml treats an entry as
    # one night, so it must not get through (the second guard behind group_page?).
    if inst["end"] && inst["end"] - inst["start"] > 86_400
      say("  [series]     skipped #{ev_url}: spans #{((inst["end"] - inst["start"]) / 86_400.0).ceil} days, a series page not a night", options)
      next
    end
    events << inst
  rescue => e
    vsay("      ! #{ev_url} — #{e.class}: #{e.message}", options)
  end
  events
end

# Returns [events_array, error_string_or_nil, final_url]. events may be empty (no
# future instances). A non-nil error means the show could not be resolved at all.
def extract_show(show, now, options)
  url = show[:ticket_url]
  unless url.include?("eventfrog")
    return [[], "skipped — not EventFrog (#{URI(url).host rescue url})", nil]
  end

  final_url, code, html = http_get(url)
  unless code == 200
    return [[], "unresolved — HTTP #{code} at #{final_url} (vanity slug dead? update ticket_url to the canonical /p/groups/ URL)", final_url]
  end

  if final_url.to_s =~ ERROR_PAGE_RE
    return [[], "unresolved — EventFrog error page #{final_url} (event or series deleted? update ticket_url)", final_url]
  end

  event_urls = event_urls_from(final_url, html, url)
  return [[], "resolved but no event links found at #{final_url}", final_url] if event_urls.empty?
  vsay("    #{show[:slug]}: #{event_urls.size} candidate event page(s)", options)

  events = future_events(event_urls, now, options)

  # Nothing upcoming on a single event page: look in the series it belongs to.
  if events.empty? && (group_url = group_url_from(final_url, html))
    g_final, g_code, g_html = http_get(group_url)
    if g_code == 200 && g_final.to_s !~ ERROR_PAGE_RE
      events = future_events(event_urls_from(g_final, g_html, group_url), now, options)
      unless events.empty?
        say("  [group]      #{show[:slug]}: ticket_url is one past event, #{events.size} upcoming found via its group #{g_final} (point ticket_url at the group)", options)
      end
    end
  end

  # Applied here, before the caller records anything, so excluded events reach
  # neither calendar.yml nor the venue-minting path in to_record.
  total = events.size
  events, dropped = apply_city_filter(events, show, options)
  if dropped.positive?
    say("  [filter]     #{show[:slug]}: city filter '#{show[:city_filter]}' dropped #{dropped} of #{total} events", options)
  end
  total = events.size
  events, dropped = apply_venue_filter(events, show, options)
  if dropped.positive?
    say("  [filter]     #{show[:slug]}: venue filter '#{show[:venue_filter]}' dropped #{dropped} of #{total} events", options)
  end

  [events, nil, final_url]
end

# ---------- Serialization ----------

def iso(t) = t.is_a?(Time) ? t.getlocal.strftime("%Y-%m-%dT%H:%M:%S%:z") : nil

def to_record(show, inst)
  vslug = resolve_venue(inst["location"], inst["address"]) || show[:venue]
  {
    "show"           => show[:slug],
    "name"           => show[:name],
    "title"          => show[:title],
    "url"            => show[:url],
    "date"           => inst["start"].getlocal.strftime("%Y-%m-%d"),
    "start"          => iso(inst["start"]),
    "end"            => iso(inst["end"]),
    "venue"          => vslug,
    "venue_name"     => (venue_name_for(vslug) || (show[:venue] && venues.dig(show[:venue], "name"))),
    "location"       => inst["location"],
    "price_chf"      => inst["price_chf"],
    "status"         => inst["status"],
    "ticket_url"     => inst["ticket_url"],
    "eventfrog_name" => inst["eventfrog_name"]
  }.compact
end

def to_variant_record(show, variant, inst)
  {
    "show"           => show[:slug],
    "variant"        => variant[:id],
    "label"          => variant[:label],
    "date"           => inst["start"].getlocal.strftime("%Y-%m-%d"),
    "start"          => iso(inst["start"]),
    "end"            => iso(inst["end"]),
    "ticket_url"     => inst["ticket_url"],
    "eventfrog_name" => inst["eventfrog_name"]
  }.compact
end

def build_variants_yaml(records, now)
  header = <<~HDR
    # AUTO-GENERATED by script/refresh-calendar-data.rb. DO NOT EDIT BY HAND.
    # Upcoming dates of the alternative Eventfrog listings declared under
    # `ticket_variants:` on show posts (same show, a different flyer and description on
    # Eventfrog). Read ONLY by _includes/go-catalogs.liquid (so /go/?variant=<id> lands
    # on that listing's own date page), the link builder and the traffic report.
    # The calendar, the show pages and the staff calendar never read this file.
  HDR
  doc = {
    "generated_at" => now.utc.strftime("%Y-%m-%dT%H:%M:%S+00:00"),
    "event_count"  => records.size,
    "events"       => records
  }
  header + doc.to_yaml.sub(/\A---\n/, "")
end

def build_yaml(records, unresolved, no_upcoming, now)
  header = <<~HDR
    # AUTO-GENERATED by script/refresh-calendar-data.rb — DO NOT EDIT BY HAND.
    # Source of truth: EventFrog. Regenerate: ruby script/refresh-calendar-data.rb
    # Consumed by the /calendar/ page as site.data.calendar.events.
    #   events:      upcoming shows, sorted ascending by start.
    #   unresolved:  ticket_urls that 404 — fix the post's ticket_url.
    #   no_upcoming: ticket_url resolved but found 0 future events (often a
    #                ticket_url pointing at one past event instead of the series).
  HDR
  doc = {
    "generated_at" => now.utc.strftime("%Y-%m-%dT%H:%M:%S+00:00"),
    "event_count"  => records.size,
    "events"       => records,
    "unresolved"   => unresolved,
    "no_upcoming"  => no_upcoming
  }
  header + doc.to_yaml.sub(/\A---\n/, "")
end

# ---------- Past events (accumulated from snapshots) ----------

# Load the `events:` array out of a previously-written calendar*.yml, or [] if
# the file is absent/unreadable. `start`/`date` come back as quoted strings.
def load_records_from(file)
  return [] unless File.exist?(file)
  doc = YAML.safe_load(File.read(file, encoding: "UTF-8"),
                       permitted_classes: [Date, Time], aliases: true) || {}
  doc["events"] || []
rescue Psych::Exception
  []
end

# Pure: given this run's upcoming records and the union of prior snapshot records
# (yesterday's calendar.yml + calendar_past.yml), return the records whose start
# has passed but is still inside the window, newest-first, deduped by ticket_url.
def build_past_records(upcoming, prior, now, window_days)
  cutoff = now - (window_days * 86_400)
  by_url = {}
  (prior + upcoming).each { |r| by_url[r["ticket_url"]] = r }   # fresher wins
  by_url.values.select do |r|
    st = (Time.parse(r["start"].to_s) rescue nil)
    st && st <= now && st >= cutoff
  end.sort_by { |r| r["start"].to_s }.reverse
end

def build_past_yaml(records, now)
  header = <<~HDR
    # AUTO-GENERATED by script/refresh-calendar-data.rb — DO NOT EDIT BY HAND.
    # Recent PAST events, accumulated from daily snapshots (window: #{PAST_WINDOW_DAYS} days).
    # EventFrog group pages only list upcoming instances, so past shows can't be
    # re-fetched — they are carried here as they roll out of calendar.yml.
    # Consumed by the crowdwork tool's `thanks` workflow (most-recent-past show).
  HDR
  doc = {
    "generated_at" => now.utc.strftime("%Y-%m-%dT%H:%M:%S+00:00"),
    "past_count"   => records.size,
    "events"       => records
  }
  header + doc.to_yaml.sub(/\A---\n/, "")
end

# ---------- Main ----------

now = Time.now
all_records = []
unresolved  = []
no_upcoming = []
errors = 0

say("Fetching upcoming shows from EventFrog…\n", options)

shows.each do |show|
  events, err, final_url = extract_show(show, now, options)
  # Mirror the redirect-resolved destination into the post (vanity-slug shows only);
  # skip unresolved (HTTP error) so a flaky fetch never rewrites good state.
  sync_resolved_ticket_url(show, final_url, options) unless err&.start_with?("unresolved", "skipped")
  if err && err.start_with?("unresolved")
    unresolved << { "show" => show[:slug], "ticket_url" => show[:ticket_url], "reason" => err.sub("unresolved — ", "") }
    say("  [UNRESOLVED] #{show[:slug]} — #{err}", options)
    next
  elsif err && err.start_with?("skipped")
    say("  [skip]       #{show[:slug]} — #{err}", options)
    next
  elsif err
    # Resolved but no event links — flag for attention, don't drop silently.
    no_upcoming << { "show" => show[:slug], "ticket_url" => show[:ticket_url], "resolved_to" => final_url, "reason" => err }
    say("  [no-upcoming] #{show[:slug]} — #{err}", options)
    next
  end

  if events.empty?
    no_upcoming << { "show" => show[:slug], "ticket_url" => show[:ticket_url], "resolved_to" => final_url,
                     "reason" => "resolved but 0 future events — ticket_url may point at one past event instead of the series" }
    say("  [no-upcoming] #{show[:slug]} — resolved (#{final_url}) but 0 future events", options)
    next
  end

  events.each { |inst| all_records << to_record(show, inst) }
  say("  [ok]         #{show[:slug]} — #{events.size} upcoming", options)
rescue => e
  errors += 1
  say("  [ERROR]      #{show[:slug]} — #{e.class}: #{e.message}", options)
end

# dedupe by ticket URL, sort ascending by start
all_records.uniq! { |r| r["ticket_url"] }
all_records.sort_by! { |r| r["start"].to_s }

# Ticket variants: the same walk (group page → individual date pages) for every
# alternative listing, into their own file. Nothing here touches calendar.yml, the
# post's front matter (no sync_resolved_ticket_url) or venues.yml (no to_record).
variant_records = []
shows.each do |show|
  show[:variants].each do |variant|
    pseudo = show.merge(slug: "#{show[:slug]}/#{variant[:id]}", ticket_url: variant[:ticket_url])
    events, err, final_url = extract_show(pseudo, now, options)
    if err
      say("  [variant]    #{show[:slug]}/#{variant[:id]}: #{err}", options)
      next
    end
    events.each { |inst| variant_records << to_variant_record(show, variant, inst) }
    say("  [variant]    #{show[:slug]}/#{variant[:id]}: #{events.size} upcoming (#{final_url})", options)
  rescue => e
    errors += 1
    say("  [ERROR]      #{show[:slug]}/#{variant[:id]}: #{e.class}: #{e.message}", options)
  end
end
variant_records.uniq! { |r| r["ticket_url"] }
variant_records.sort_by! { |r| r["start"].to_s }
# Written once any post declares variants, and kept (emptied) after the last one is
# removed, so a stale date list never outlives its variant.
write_variants = shows.any? { |s| !s[:variants].empty? } || File.exist?(VARIANTS_FILE)

say("", options)
say("#{all_records.size} upcoming event(s) across #{shows.size} show(s); " \
    "#{unresolved.size} unresolved; #{no_upcoming.size} with no upcoming; #{errors} error(s).", options)

yaml = build_yaml(all_records, unresolved, no_upcoming, now)

# Read prior snapshots BEFORE calendar.yml is overwritten, then roll passed
# events into calendar_past.yml.
prior_records = load_records_from(DATA_FILE) + load_records_from(PAST_FILE)
past_records  = build_past_records(all_records, prior_records, now, PAST_WINDOW_DAYS)
past_yaml     = build_past_yaml(past_records, now)

if options[:dry_run]
  say("\n--- would write #{DATA_FILE} ---", options)
  puts yaml unless options[:quiet]
  say("\n--- would write #{PAST_FILE} (#{past_records.size} past event(s), #{PAST_WINDOW_DAYS}d window) ---", options)
  puts past_yaml unless options[:quiet]
  if write_variants
    say("\n--- would write #{VARIANTS_FILE} (#{variant_records.size} variant event(s)) ---", options)
    puts build_variants_yaml(variant_records, now) unless options[:quiet]
  end
  unless new_venues.empty?
    missing = new_venues.reject { |slug, _| File.read(VENUES) =~ /^#{Regexp.escape(slug)}:\s*$/ }
    say("\n[would append #{missing.size} new venue(s) to _data/venues.yml]:", options)
    missing.each { |slug, v| say("  + #{slug}: #{v["name"]} (#{[v["street"], v["postal_code"], v["city"]].compact.join(", ")})", options) }
  end
else
  File.write(DATA_FILE, yaml)
  say("Wrote #{DATA_FILE}", options)
  Dir.mkdir(File.dirname(STAMP_FILE)) unless Dir.exist?(File.dirname(STAMP_FILE))
  File.write(STAMP_FILE, now.utc.strftime("%Y-%m-%dT%H:%M:%S+00:00") + "\n")
  File.write(PAST_FILE, past_yaml)
  say("Wrote #{PAST_FILE} (#{past_records.size} past event(s))", options)
  if write_variants
    File.write(VARIANTS_FILE, build_variants_yaml(variant_records, now))
    say("Wrote #{VARIANTS_FILE} (#{variant_records.size} variant event(s))", options)
  end
  added = append_new_venues
  say("Added #{added.size} new venue(s) to _data/venues.yml: #{added.join(", ")}", options) unless added.empty?
end

exit(errors.zero? ? 0 : 1)
