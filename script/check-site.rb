#!/usr/bin/env ruby
# frozen_string_literal: true

# Force UTF-8 reads — cron/CI may default Ruby to US-ASCII, and the pages, posts,
# and built HTML hold non-ASCII bytes (Zürich, Español, "•", emoji). See CLAUDE.md.
Encoding.default_external = Encoding::UTF_8

# check-site.rb — post-build health smoke test for inyourfacecomedy.ch
#
# One command to assert the invariants that keep the site working as its surface
# area grows: build integrity, every show + comedian page present, sitemap
# correctness, SEO/analytics tags, Event JSON-LD, the /comedians/ promo feature,
# the Lineup Maker 2000, script + data health, date staleness, and (via
# html-proofer) internal link + image integrity.
#
# Usage:
#   ruby script/check-site.rb              # build, then run all checks
#   ruby script/check-site.rb --no-build   # check the existing _site/ as-is
#   ruby script/check-site.rb --no-proofer # skip the html-proofer pass (faster)
#
# Exit 0 = all checks passed. Exit 1 = at least one failure.
#
# Sources of truth are DERIVED, never hardcoded:
#   shows     = _posts/*.md whose front-matter has a ticket_url
#   comedians = _comedians/*.md (slug from front-matter, fallback to filename)
# so adding a show or comedian needs no edit here — the harness expands itself.

require "json"
require "yaml"
require "date"
require "time"
require "rexml/document"
require "open3"
require "rbconfig"

ROOT  = File.expand_path("..", __dir__)
# Use the interpreter running this script for child ruby spawns, not a bare
# "ruby" — so the `ruby -c` checks below validate the scripts under the same
# (rbenv 3.2.4) interpreter cron runs them with, not whatever a minimal PATH
# resolves to (macOS /usr/bin/ruby 2.6 can't parse their 3.0+ endless defs).
RUBY  = RbConfig.ruby
SITE  = File.join(ROOT, "_site")
POSTS = File.join(ROOT, "_posts")
COMS  = File.join(ROOT, "_comedians")

NO_BUILD   = ARGV.include?("--no-build")
NO_PROOFER = ARGV.include?("--no-proofer")

# ── tiny test harness ──────────────────────────────────────────────────────
$pass = 0
$fail = 0
$failed_names = []

def check(name)
  ok, detail =
    begin
      yield
    rescue => e
      [false, "raised #{e.class}: #{e.message}"]
    end
  if ok
    $pass += 1
    puts "  \e[32mPASS\e[0m  #{name}"
  else
    $fail += 1
    $failed_names << name
    puts "  \e[31mFAIL\e[0m  #{name}#{detail ? " — #{detail}" : ""}"
  end
end

def section(title)
  puts "\n\e[1m#{title}\e[0m"
end

# ── helpers ────────────────────────────────────────────────────────────────

# Front-matter (YAML between the first two `---` lines) of a markdown file.
def front_matter(path)
  raw = File.read(path)
  return {} unless raw.start_with?("---")

  fm = raw.split(/^---\s*$/, 3)[1]
  return {} unless fm

  YAML.safe_load(fm, permitted_classes: [Date, Time], aliases: true) || {}
rescue Psych::Exception
  {}
end

# Every _posts entry with a ticket_url → {file, fm, dir}. dir is the built output
# directory derived from the post's permalink front-matter.
def shows
  @shows ||= Dir[File.join(POSTS, "*.md")].filter_map do |f|
    fm = front_matter(f)
    next unless fm["ticket_url"] && !fm["ticket_url"].to_s.empty?

    permalink = fm["permalink"].to_s
    dir = permalink.empty? ? nil : permalink.gsub(%r{^/|/$}, "")
    { file: f, fm: fm, dir: dir, permalink: permalink }
  end
end

# The shows the "related shows" row is allowed to link: every show whose
# next_event_date parses to today or later. A post with no next_event_date is NOT
# eligible (it is dormant, or the refresh cron never gave it a date), which is the
# same reading the staleness check below applies, so the date parsing matches it.
def eligible_shows
  @eligible_shows ||= begin
    today = Date.today
    shows.select do |s|
      d = s[:fm]["next_event_date"]
      next false unless d

      date = (d.respond_to?(:to_date) ? d.to_date : Date.parse(d.to_s)) rescue nil
      date ? date >= today : false
    end
  end
end

# Jekyll's default slugify: lowercase, every non-alphanumeric run → single "-",
# trim leading/trailing "-". This is what the `:name` permalink placeholder applies,
# so the built dir for `slug: "harryf.cks"` is `/comedians/harryf-cks/`.
def jekyll_slugify(str)
  str.to_s.downcase.gsub(/[^a-z0-9]+/, "-").gsub(/\A-+|-+\z/, "")
end

# Every comedian → built-page slug (front-matter slug, fallback to filename),
# slugified the way Jekyll's permalink does it.
def comedian_slugs
  @comedian_slugs ||= Dir[File.join(COMS, "*.md")].map do |f|
    slug = front_matter(f)["slug"].to_s
    jekyll_slugify(slug.empty? ? File.basename(f, ".md") : slug)
  end
end

def read_site(rel)
  File.read(File.join(SITE, rel))
end

# All <script type="application/ld+json"> payloads parsed as JSON, in an HTML string.
def ld_json_blocks(html)
  html.scan(%r{<script[^>]*type=["']application/ld\+json["'][^>]*>(.*?)</script>}m)
      .filter_map { |m| JSON.parse(m[0]) rescue nil }
end

# Find the Event object inside a parsed ld+json doc (handles bare object,
# @graph arrays, and arrays of objects).
def find_event(blocks)
  blocks.each do |b|
    candidates = b.is_a?(Array) ? b : (b["@graph"] || [b])
    candidates = [candidates] unless candidates.is_a?(Array)
    ev = candidates.find { |o| o.is_a?(Hash) && o["@type"].to_s == "Event" }
    return ev if ev
  end
  nil
end

# Extract a <script type="application/json" id="..."> payload as parsed JSON.
def inline_json(html, id)
  m = html.match(%r{<script[^>]*id=["']#{Regexp.escape(id)}["'][^>]*>(.*?)</script>}m)
  m && JSON.parse(m[1])
end

# The card hrefs of the "related shows" row: the page slice from the first
# `class="iyf-related"` to the following `</section>`, scanned for card links.
# Attribute order inside the <a> is not fixed, so the class and the href are
# matched within the same tag rather than in sequence. [] when there is no row.
def related_hrefs(html)
  text = html.to_s
  start = text.index('class="iyf-related"')
  return [] unless start

  stop = text.index("</section>", start)
  row = stop ? text[start...stop] : text[start..]
  row.scan(/<a\b[^>]*>/).filter_map do |tag|
    next unless tag.include?('class="iyf-related__card"')

    m = tag.match(/href=["']([^"']*)["']/)
    m && m[1]
  end
end

def sitemap_text
  @sitemap_text ||= read_site("sitemap.xml")
end

# ── build ──────────────────────────────────────────────────────────────────
section "Build"
if NO_BUILD
  puts "  (skipped — checking existing _site/)"
  check("_site/ exists") { [Dir.exist?(SITE), "run a build first or drop --no-build"] }
else
  out, status = Open3.capture2e("bundle", "exec", "jekyll", "build", "--quiet", chdir: ROOT)
  check("jekyll build exits 0") { [status.success?, status.success? ? nil : out.lines.last(8).join.strip] }
  check("build is clean (no Liquid/template errors)") do
    # Sass @import / slash-div DEPRECATION warnings are pre-existing theme debt — they
    # don't change the generated HTML, so they're not a build-output failure. Flag only
    # genuine Liquid/Jekyll errors that mean a page rendered wrong or a layout is missing.
    issues = out.lines.grep(/liquid (exception|warning|error|syntax)|build warning|conversion error|requested .* (does not|doesn't) exist/i)
    [issues.empty?, issues.first&.strip]
  end
end

# ── page presence ─────────────────────────────────────────────────────────
section "Page presence"
%w[index.html calendar/index.html comedians/index.html follow/index.html
   perform/index.html host/index.html switzerland/index.html 404.html].each do |p|
  check("page exists: #{p}") { [File.exist?(File.join(SITE, p)), "missing"] }
end

check("every show with a ticket_url has a built page") do
  missing = shows.reject { |s| s[:dir] && File.exist?(File.join(SITE, s[:dir], "index.html")) }
  [missing.empty?, missing.map { |s| File.basename(s[:file]) }.join(", ")]
end

check("every comedian has a built page") do
  missing = comedian_slugs.reject { |slug| File.exist?(File.join(SITE, "comedians", slug, "index.html")) }
  [missing.empty?, "missing: #{missing.join(", ")}"]
end

check("Lineup Maker 2000 page exists (/lineup/)") do
  [File.exist?(File.join(SITE, "lineup/index.html")), "missing"]
end

# ── sitemap ─────────────────────────────────────────────────────────────────
section "Sitemap"
check("sitemap.xml exists and is well-formed XML") do
  REXML::Document.new(sitemap_text)
  [true, nil]
end
check("sitemap lists /comedians/") { [sitemap_text.include?("/comedians/</loc>") || sitemap_text.include?("/comedians/<"), nil] }
check("sitemap lists every show page") do
  missing = shows.select { |s| s[:dir] }.reject { |s| sitemap_text.include?("/#{s[:dir]}/") }
  [missing.empty?, missing.map { |s| s[:dir] }.join(", ")]
end
check("sitemap lists every comedian page") do
  missing = comedian_slugs.reject { |slug| sitemap_text.include?("/comedians/#{slug}/") }
  [missing.empty?, "missing: #{missing.join(", ")}"]
end
check("Anti: sitemap does NOT list /lineup/") { [!sitemap_text.include?("/lineup/"), "leaked into sitemap"] }
check("Anti: sitemap does NOT list ski-resort-comedy-tour") { [!sitemap_text.include?("ski-resort"), "leaked into sitemap"] }
check("Anti: sitemap does NOT list /reports/ (show traffic reports are unlisted)") { [!sitemap_text.include?("/reports/"), "leaked into sitemap"] }
check("Anti: sitemap does NOT list /go/ or /linkbuilder/ (campaign tools are unlisted)") do
  leaked = %w[/go/ /linkbuilder/].select { |p| sitemap_text.include?("#{p}</loc>") || sitemap_text.include?("#{p}<") }
  [leaked.empty?, "leaked into sitemap: #{leaked.join(", ")}"]
end
check("robots.txt disallows /reports/") { [read_site("robots.txt").include?("Disallow: /reports/"), "missing Disallow"] }
check("/reports/ index carries noindex") do
  f = File.join(SITE, "reports", "index.html")
  [File.exist?(f) && File.read(f) =~ /name=["']robots["'][^>]*noindex/i ? true : false, "no noindex meta"]
end

# ── SEO / analytics / robots ─────────────────────────────────────────────────
section "SEO / analytics / robots"
home = read_site("index.html")
check("robots.txt exists with Sitemap + Disallows") do
  r = read_site("robots.txt")
  [r.include?("Sitemap:") && r.include?("/lineup/") && r.include?("ski-resort"), r.gsub("\n", " ")]
end
check("homepage has GA tag G-JZBDD4CQWV")        { [home.include?("G-JZBDD4CQWV"), "missing GA"] }
check("homepage has GTM container GTM-M7Z9D4Z")  { [home.include?("GTM-M7Z9D4Z"), "missing GTM"] }
check("homepage has Clarity id qbtk7v2ls4")      { [home.include?("qbtk7v2ls4"), "missing Clarity"] }
check("homepage has Meta Pixel 5349931195130820"){ [home.include?("5349931195130820"), "missing Pixel"] }
check("/go/ has the Meta Pixel and fires TicketRedirect (campaign clicks reach Meta)") do
  g = read_site("go/index.html")
  [g.include?("5349931195130820") && g.include?("TicketRedirect"), "pixel or event missing on /go/"]
end
check("homepage emits Organization JSON-LD with sameAs") do
  org = ld_json_blocks(home).flat_map { |b| b.is_a?(Array) ? b : (b["@graph"] || [b]) }
                            .find { |o| o.is_a?(Hash) && o["@type"].to_s == "Organization" }
  [org && org.key?("sameAs"), org ? "no sameAs" : "no Organization block"]
end
check("IndexNow key file lands in _site (and the stale key is gone)") do
  valid = "4b04fa2d03884c6794d4ece40fb41a29.txt"
  stale = "4428d17dabee4ceb92c215e99a3dec6e.txt"
  present = File.exist?(File.join(SITE, valid))
  stale_gone = !File.exist?(File.join(SITE, stale))
  msg = []
  msg << "missing #{valid}" unless present
  msg << "stale key #{stale} still present" unless stale_gone
  [present && stale_gone, msg.join("; ")]
end
check("Anti: ski page carries noindex robots meta") do
  ski = read_site("ski-resort-comedy-tour.html")
  [ski =~ /name=["']robots["']\s+content=["']noindex/i ? true : false, "no noindex meta"]
end

# ── catastrophic-failure guards ───────────────────────────────────────────────
# The mirror of the positive checks above: a single bad layout default could
# deindex the whole site or block crawlers while every positive check stays green.
section "Catastrophic-failure guards"
check("Anti: no money page carries noindex (homepage / shows / comedians / core)") do
  money = %w[index.html comedians/index.html calendar/index.html]
  money += shows.select { |s| s[:dir] }.map { |s| File.join(s[:dir], "index.html") }
  money += comedian_slugs.map { |slug| File.join("comedians", slug, "index.html") }
  bad = money.select do |p|
    f = File.join(SITE, p)
    File.exist?(f) && File.read(f) =~ /name=["']robots["'][^>]*content=["'][^"']*noindex/i
  end
  [bad.empty?, "NOINDEXED: #{bad.first(5).join(", ")}#{bad.size > 5 ? " (+#{bad.size - 5} more)" : ""}"]
end
check("Anti: robots.txt has no site-wide 'Disallow: /'") do
  r = read_site("robots.txt")
  [r !~ %r{^\s*Disallow:\s*/\s*$}, "GLOBAL DISALLOW present — whole site blocked from crawlers"]
end
check("homepage has canonical + og:title + og:image") do
  miss = %w[rel="canonical" property="og:title" property="og:image"].reject { |t| home.include?(t) }
  [miss.empty?, "missing: #{miss.join(", ")}"]
end
check("a show page has canonical + og:title + og:image") do
  s = shows.find { |x| x[:dir] }
  h = s ? read_site(File.join(s[:dir], "index.html")) : ""
  miss = %w[rel="canonical" property="og:title" property="og:image"].reject { |t| h.include?(t) }
  [miss.empty?, "missing on #{s && s[:dir]}: #{miss.join(", ")}"]
end
check("every show has a well-formed https ticket_url that renders into its page") do
  bad = shows.filter_map do |s|
    url = s[:fm]["ticket_url"].to_s
    name = File.basename(s[:file])
    next "#{name} (empty/non-https)" unless url =~ %r{\Ahttps://\S+\z}

    page = s[:dir] && (read_site(File.join(s[:dir], "index.html")) rescue nil)
    page&.include?(url) ? nil : "#{name} (not rendered into page)"
  end
  [bad.empty?, bad.join(", ")]
end

# ── Event JSON-LD ─────────────────────────────────────────────────────────────
section "Show titles"
# The show-name contract (_includes/title-parts.liquid, CLAUDE.md "Things that bite"):
# the text before the first separator is the show name every generator prints (the h1,
# the cards, the flyers, the Week Story, /go/, the reports, the Google event post). It
# has to fit a flyer line, so it is capped; the rest of the title can say what it likes.
TITLE_SEP = /\s[•|‣·]\s|\s[\u2014\u2013-]\s|:\s/
SHOW_NAME_MAX = 30
check("every show name (the title before the first separator) is at most #{SHOW_NAME_MAX} characters") do
  long = shows.filter_map do |s|
    name = s[:fm]["title"].to_s.split(TITLE_SEP).first.to_s.strip
    "#{File.basename(s[:file])}: #{name.inspect} (#{name.length})" if name.length > SHOW_NAME_MAX
  end
  [long.empty?, long.join("; ")]
end
check("no show title carries an em dash") do
  bad = shows.filter_map { |s| File.basename(s[:file]) if s[:fm]["title"].to_s.include?("\u2014") }
  [bad.empty?, bad.join(", ")]
end

section "Event JSON-LD (rich results)"
check("all show pages: every ld+json block is valid JSON") do
  bad = shows.select { |s| s[:dir] }.flat_map do |s|
    h = (read_site(File.join(s[:dir], "index.html")) rescue "")
    h.scan(%r{<script[^>]*application/ld\+json[^>]*>(.*?)</script>}m).map { |m| [s[:dir], m[0]] }
  end.reject { |(_d, b)| (JSON.parse(b); true) rescue false }
  [bad.empty?, "invalid ld+json on: #{bad.map(&:first).uniq.join(", ")}"]
end
check("all active shows: Event startDate parses as ISO-8601") do
  bad = shows.select { |s| s[:dir] }.filter_map do |s|
    h = (read_site(File.join(s[:dir], "index.html")) rescue nil)
    ev = h && find_event(ld_json_blocks(h))
    next unless ev

    (DateTime.iso8601(ev["startDate"].to_s); nil) rescue "#{s[:dir]} (#{ev["startDate"].inspect})"
  end
  [bad.empty?, bad.join(", ")]
end
shows.select { |s| s[:dir] }.each do |s|
  name = s[:dir]
  html = (read_site(File.join(name, "index.html")) rescue nil)
  ev   = html && find_event(ld_json_blocks(html))
  # A show with no next_event_date is between dates (the refresh job gives it one
  # again when Eventfrog has a night): its page rightly carries no Event block.
  next if ev.nil? && s[:fm]["next_event_date"].nil?

  check("#{name}: emits Event JSON-LD")        { [!ev.nil?, "no Event block"] }
  next unless ev

  check("#{name}: Event has startDate")        { [!ev["startDate"].to_s.empty?, "no startDate"] }
  check("#{name}: Event has offers")           { [!(ev["offers"].nil?), "no offers"] }
  if s[:fm]["venue_slug"] && !s[:fm]["venue_slug"].to_s.empty?
    check("#{name}: Event has location (has venue)") { [!(ev["location"].nil?), "venue set but no location"] }
  end
end

# ── Comedian ProfilePage JSON-LD ──────────────────────────────────────────────
# Guards the fix for the Search Console error "Invalid object type for field
# '<parent_node>'", which hit every comedian page until 2026-07-28.
#
# Google requires ProfilePage to be a ROOT type and merges JSON-LD nodes by @id.
# jekyll-seo-tag emits, for any page it types BlogPosting, a stub
# `"mainEntityOfPage": {"@type":"WebPage","@id": <page url>}` — the same @id our
# ProfilePage uses — so the two merged and our ProfilePage became a CHILD of a
# BlogPosting. Comedian pages are collection documents, so Jekyll gives them a
# `date`, so seo-tag typed them BlogPosting. `_config.yml` now sets
# `seo.type: WebPage` for the comedians collection, which suppresses the stub.
#
# Both halves are asserted: the stub must be absent AND the ProfilePage present.
# Either one alone can regress silently on a theme bump or gem upgrade.
section "Comedian ProfilePage JSON-LD (rich results)"
comedian_pages = Dir[File.join(SITE, "comedians", "*", "index.html")].sort
check("comedian profile pages were built") do
  [!comedian_pages.empty?, "no _site/comedians/*/index.html found"]
end
check("no comedian page emits mainEntityOfPage (@id collision guard)") do
  bad = comedian_pages.select { |f| File.read(f, encoding: "UTF-8").include?("mainEntityOfPage") }
       .map { |f| File.basename(File.dirname(f)) }
  [bad.empty?, "seo.type override lost for: #{bad.join(", ")}"]
end
check("every comedian page emits a root ProfilePage with a Person mainEntity") do
  bad = comedian_pages.reject do |f|
    blocks = ld_json_blocks(File.read(f, encoding: "UTF-8"))
    pp = blocks.find { |b| b.is_a?(Hash) && b["@type"] == "ProfilePage" }
    pp && pp.dig("mainEntity", "@type") == "Person" && !pp.dig("mainEntity", "name").to_s.empty?
  end.map { |f| File.basename(File.dirname(f)) }
  [bad.empty?, "no ProfilePage/Person on: #{bad.join(", ")}"]
end

# ── /comedians/ show-promo feature ────────────────────────────────────────────
section "Show-promo feature (/comedians/)"
com_html = read_site("comedians/index.html")
check("/comedians/ contains #iyf-shows catalog") { [com_html.include?('id="iyf-shows"'), "missing catalog"] }
check("/comedians/ #iyf-shows is valid JSON, one entry per show") do
  data = inline_json(com_html, "iyf-shows")
  [data.is_a?(Array) && data.length == shows.length, "got #{data&.length.inspect} vs #{shows.length} shows"]
end
check("comedian-lineup.js asset present") { [File.exist?(File.join(SITE, "assets/js/comedian-lineup.js")), "missing"] }

# ── Lineup Maker 2000 ─────────────────────────────────────────────────────────
section "Lineup Maker 2000"
lin_html = read_site("lineup/index.html")
check("/lineup/ contains #iyf-shows + #iyf-comedians") do
  [lin_html.include?('id="iyf-shows"') && lin_html.include?('id="iyf-comedians"'), "missing a catalog"]
end
check("/lineup/ #iyf-shows is valid JSON") { [inline_json(lin_html, "iyf-shows").is_a?(Array), "bad JSON"] }
check("/lineup/ #iyf-comedians valid JSON, count == roster") do
  data = inline_json(lin_html, "iyf-comedians")
  [data.is_a?(Array) && data.length == comedian_slugs.length, "got #{data&.length.inspect} vs #{comedian_slugs.length}"]
end
check("lineup-maker-2000.js asset present") { [File.exist?(File.join(SITE, "assets/js/lineup-maker-2000.js")), "missing"] }
check("Anti: /lineup/ carries noindex robots meta") do
  [lin_html =~ /name=["']robots["']\s+content=["']noindex/i ? true : false, "no noindex meta"]
end

# ── Week Story ────────────────────────────────────────────────────────────────
section "Week Story"
week_html = read_site("week/index.html")
check("Week Story page exists (/week/)") { [File.exist?(File.join(SITE, "week/index.html")), "missing"] }
check("/week/ contains #iyf-shows + #iyf-comedians + #iyf-week-events") do
  [%w[iyf-shows iyf-comedians iyf-week-events].all? { |id| week_html.include?(%(id="#{id}")) }, "missing a catalog"]
end
check("/week/ #iyf-week-events valid JSON, count == calendar events") do
  data = inline_json(week_html, "iyf-week-events")
  n = (YAML.load_file(File.join(ROOT, "_data/calendar.yml"))["events"] || []).length
  [data.is_a?(Array) && data.length == n, "got #{data&.length.inspect} vs #{n}"]
end
check("/week/ #iyf-week-info count == assigned Info lines in _data/calendar-copy.json") do
  data = inline_json(week_html, "iyf-week-info")
  pools = JSON.parse(File.read(File.join(__dir__, "..", "_data", "calendar-copy.json")))
  want = pools["show_info"].values.sum { |v| (v["assigned"] || {}).size }
  got = data.is_a?(Array) ? data.count { |r| r["show"].to_s != "" } : -1
  [got == want && want > 0, "got #{got}, want #{want}"]
end
# The copy pools moved from script/ to _data/ (round eight of the Week Story): the refresh
# script, the add-event hint and the docs must all point at the one file, or a cron run
# would recreate the old one and the calendar and the week story would drift apart.
check("Anti: nothing references the old script/ path of calendar-copy.json (pools live in _data/)") do
  root = File.expand_path("..", __dir__)
  files = Dir.glob(File.join(root, "{script,pages,_includes,_layouts,docs}/**/*.{rb,ts,md,liquid,html}")) + Dir.glob(File.join(root, "*.md"))
  hits = files.select { |f| File.read(f).include?("script/" + "calendar-copy.json") }.map { |f| f.sub(root + "/", "") }
  [hits.empty?, "still referenced by #{hits.join(', ')}"]
end
check("refresh-calendar-page.rb reads and git-adds _data/calendar-copy.json") do
  src = File.read(File.join(__dir__, "refresh-calendar-page.rb"))
  [src.include?('File.join(ROOT, "_data", "calendar-copy.json")') && src.include?('"_data/calendar-copy.json"'), "path mismatch"]
end
check("/week/ #iyf-shows carries hosts + thumb per show") do
  data = inline_json(week_html, "iyf-shows")
  [data.is_a?(Array) && data.all? { |sh| sh.key?("hosts") && sh.key?("thumb") }, "hosts/thumb missing"]
end
check("Anti: /week/ carries noindex robots meta") do
  [week_html =~ /name=["']robots["']\s+content=["']noindex/i ? true : false, "no noindex meta"]
end
check("Anti: sitemap does NOT list /week/") { [!sitemap_text.include?("/week/"), "leaked into sitemap"] }
check("robots.txt disallows /week/") { [read_site("robots.txt").include?("Disallow: /week/"), "missing Disallow"] }

# /produce/ is the page shared by hand with comedians and promoters who want a night at
# ROBIN's (docs/producer-page.md). Unlisted like the tools, and it must never carry a price.
produce_html = (read_site("produce/index.html") rescue "")
check("/produce/ builds and carries noindex robots meta") do
  [produce_html =~ /name=["']robots["']\s+content=["']noindex/i ? true : false, "page missing or no noindex meta"]
end
check("Anti: sitemap does NOT list /produce/") { [!sitemap_text.include?("/produce/"), "leaked into sitemap"] }
check("robots.txt disallows /produce/") { [read_site("robots.txt").include?("Disallow: /produce/"), "missing Disallow"] }
check("Anti: /produce/ is off the nav and names no price") do
  nav = (read_site("index.html") rescue "")[/<nav.*?<\/nav>/m].to_s
  body = produce_html[/<section class="post-content">.*?<\/section>/m].to_s
  [!nav.include?("/produce/") && body !~ /\bCHF\b|\bFr\.\s*\d|\d+\s*(francs?|Franken)\b/i, "nav link or a price on the page"]
end
check("/week/ script carries the ten week painters") do
  js = File.read(File.join(SITE, "assets/js/lineup-maker-2000.js"))
  missing = %w[paintWeekPolaroid paintWeekTicket paintWeekSwiss paintWeekType paintWeekLava paintWeekComic paintWeekFlap paintWeekStation paintWeekChalk paintWeekMenu].reject { |fn| js.include?("function #{fn}(") }
  [missing.empty?, "missing #{missing.join(', ')}"]
end

# ── script + data health ──────────────────────────────────────────────────────
section "Script + data health"
%w[sync-comedians.rb refresh-next-event-dates.rb validate-calendar.rb refresh-calendar-data.rb add-event.rb].each do |s|
  check("ruby -c clean: #{s}") do
    out, st = Open3.capture2e(RUBY, "-c", File.join(ROOT, "script", s))
    [st.success?, out.strip]
  end
end
# GitHub Pages still builds every push with its own Jekyll 3.10, and that one
# cannot read `and` / `or` inside a where_exp (Jekyll 4 can). One such line kept
# the Pages build red from September to December 2026. Chain two where_exp.
check("templates: no and/or inside where_exp (GitHub Pages builds with Jekyll 3)") do
  dirs  = %w[_includes _layouts pages _posts _comedians]
  files = dirs.flat_map { |d| Dir.glob(File.join(ROOT, d, "**", "*.{html,liquid,md,xml,json,txt}")) } +
          Dir.glob(File.join(ROOT, "*.{html,md,xml,json,txt}"))
  bad = files.filter_map do |f|
    n = File.read(f).lines.index { |l| l =~ /where_exp:\s*"[^"]*",\s*"[^"]*\s(and|or)\s[^"]*"/ }
    n && "#{f.sub(ROOT + "/", "")}:#{n + 1}"
  end
  [bad.empty?, bad.join(", ")]
end
check("comedians-state.json is valid JSON") do
  JSON.parse(File.read(File.join(ROOT, "script", "comedians-state.json")))
  [true, nil]
end

# ── data integrity / staleness ────────────────────────────────────────────────
section "Data integrity"
check("no active show advertises a past next_event_date (cron health)") do
  today = Date.today
  stale = shows.filter_map do |s|
    d = s[:fm]["next_event_date"]
    next unless d

    date = (d.respond_to?(:to_date) ? d.to_date : Date.parse(d.to_s)) rescue nil
    (date && date < today) ? "#{File.basename(s[:file])} (#{date})" : nil
  end
  [stale.empty?, "stale: #{stale.join(", ")}"]
end

# _data/calendar.yml is the EventFrog-derived list of upcoming shows the /calendar/
# page builds from (script/refresh-calendar-data.rb writes it). We validate the
# COMMITTED artifact here — we do NOT fetch from EventFrog (network + side effects
# don't belong in a health check; the cron that regenerates it does the fetching).
CALENDAR_DATA = File.join(ROOT, "_data", "calendar.yml")
cal = (YAML.safe_load(File.read(CALENDAR_DATA), permitted_classes: [Date, Time], aliases: true) rescue nil) if File.exist?(CALENDAR_DATA)
cal_events = cal.is_a?(Hash) && cal["events"].is_a?(Array) ? cal["events"] : []

check("_data/calendar.yml is valid YAML with upcoming events") do
  [cal.is_a?(Hash) && !cal_events.empty?,
   File.exist?(CALENDAR_DATA) ? "bad shape / no events — run script/refresh-calendar-data.rb" : "missing — run script/refresh-calendar-data.rb"]
end
check("_data/calendar.yml: event_count matches events length") do
  [cal && cal["event_count"] == cal_events.length, "count=#{cal && cal["event_count"]} vs #{cal_events.length}"]
end
check("_data/calendar.yml: every event has an EventFrog individual (non-group) ticket link") do
  bad = cal_events.reject do |e|
    u = e["ticket_url"].to_s
    u.include?("eventfrog") && u !~ %r{/p/(?:groups|gruppen|groupes)/}
  end
  [bad.empty?, bad.first(3).map { |e| "#{e["show"]} → #{e["ticket_url"]}" }.join(", ")]
end
check("_data/calendar.yml: events sorted ascending by start") do
  starts = cal_events.map { |e| e["start"].to_s }
  [starts == starts.sort, "out of order"]
end
check("_data/calendar.yml: no past-dated events (refresh cron health)") do
  today = Date.today
  past = cal_events.select { |e| (Date.parse(e["date"].to_s) < today rescue false) }
  [past.empty?, "stale: #{past.first(3).map { |e| "#{e["show"]} #{e["date"]}" }.join(", ")} — re-run script/refresh-calendar-data.rb"]
end

# Start times are read as text out of the `start` string (home cards, /calendar/,
# Week Story, emails), so the string must carry Zürich wall-clock time with the
# offset Zürich has on that day. A fixed +02:00 shows winter shows an hour late.
check("_data/calendar.yml: every start carries the real Zürich offset for its date") do
  old_tz = ENV["TZ"]
  ENV["TZ"] = "Europe/Zurich"
  bad = cal_events.reject do |e|
    t = (Time.parse(e["start"].to_s) rescue nil)
    t && t.getlocal.strftime("%Y-%m-%dT%H:%M:%S%:z") == e["start"].to_s
  end
  ENV["TZ"] = old_tz
  [bad.empty?, bad.first(3).map { |e| "#{e["show"]} #{e["start"]}" }.join(", ") + " — re-run script/refresh-calendar-data.rb"]
end
# The home cards once printed the post's hand-typed recurrence_time (Pulp
# Non-Fiction at 19:30 for a 19:00 show). The time on a card must be the start
# time of that show's next event in calendar.yml.
check("home upcoming cards show the Eventfrog start time of the show's next event") do
  cards = home.scan(%r{<article class="iyf-event-card[^"]*" data-show="([^"]+)">(.*?)</article>}m)
  bad = cards.filter_map do |slug, html|
    shown = html[%r{iyf-event-card__weekday-time">\s*\w+ · (\d{2}:\d{2})}m, 1]
    ev = cal_events.find { |e| e["url"].to_s == "/#{slug}/" }
    want = ev && ev["start"].to_s[11, 5]
    (shown == want) ? nil : "#{slug}: card #{shown.inspect}, calendar #{want.inspect}"
  end
  [!cards.empty? && bad.empty?, cards.empty? ? "no cards found on the home page" : bad.join(", ")]
end

# ── ticket variants ───────────────────────────────────────────────────────────
# A post may declare `ticket_variants:` (alternative Eventfrog listings of the same
# show, a different flyer and description, nothing on the site). The daily refresh
# writes their dates to _data/ticket_variants.yml; only the /go/ catalogs, the link
# builder and the traffic report read any of it. docs/campaign-links.md, "Ticket
# variants". What must hold: the front matter is well-formed, the variant never
# reaches the calendar or the show page, and /go/ knows every variant and its dates.
section "Ticket variants"
VARIANTS_DATA = File.join(ROOT, "_data", "ticket_variants.yml")
variant_doc = (YAML.safe_load(File.read(VARIANTS_DATA), permitted_classes: [Date, Time], aliases: true) rescue nil) if File.exist?(VARIANTS_DATA)
variant_events = variant_doc.is_a?(Hash) && variant_doc["events"].is_a?(Array) ? variant_doc["events"] : []
declared_variants = shows.flat_map do |s|
  list = s[:fm]["ticket_variants"]
  (list.is_a?(Array) ? list : []).map { |v| [s, v] }
end
check("ticket_variants: every entry has a slug id (unique per show), a label and an https Eventfrog ticket_url that is not the show's own") do
  bad = declared_variants.filter_map do |s, v|
    name = File.basename(s[:file])
    next "#{name}: not a map" unless v.is_a?(Hash)
    id = v["id"].to_s
    next "#{name}: id #{id.inspect}" unless id =~ /\A[a-z0-9-]+\z/
    next "#{name}/#{id}: no label" if v["label"].to_s.strip.empty?
    url = v["ticket_url"].to_s
    next "#{name}/#{id}: ticket_url #{url.inspect}" unless url =~ %r{\Ahttps://(www\.)?eventfrog\.ch/\S+\z}
    next "#{name}/#{id}: same ticket_url as the show" if url == s[:fm]["ticket_url"].to_s || url == s[:fm]["ticket_url_resolved"].to_s
    nil
  end
  dupes = declared_variants.group_by { |s, v| [s[:file], v.is_a?(Hash) ? v["id"].to_s : ""] }.select { |_, l| l.size > 1 }.keys
  [bad.empty? && dupes.empty?, (bad + dupes.map { |f, id| "#{File.basename(f)}: id #{id} twice" }).join(", ")]
end
check("_data/ticket_variants.yml: present and well-formed whenever a post declares ticket_variants") do
  if declared_variants.empty?
    [true, ""]
  else
    ok = variant_doc.is_a?(Hash) && variant_doc["event_count"] == variant_events.length &&
      variant_events.all? { |e| e["show"].to_s != "" && e["variant"].to_s =~ /\A[a-z0-9-]+\z/ && e["ticket_url"].to_s.include?("eventfrog") && e["ticket_url"].to_s !~ %r{/p/(?:groups|gruppen|groupes)/} }
    [ok, File.exist?(VARIANTS_DATA) ? "bad shape: run script/refresh-calendar-data.rb" : "missing: run script/refresh-calendar-data.rb"]
  end
end
check("_data/ticket_variants.yml: every event belongs to a declared variant of its show") do
  known = declared_variants.filter_map { |s, v| v.is_a?(Hash) && s[:dir] ? [s[:dir], v["id"].to_s] : nil }
  orphans = variant_events.reject { |e| known.include?([e["show"].to_s, e["variant"].to_s]) }
  [orphans.empty?, orphans.first(3).map { |e| "#{e["show"]}/#{e["variant"]}" }.join(", ") + ": removed from the post? re-run script/refresh-calendar-data.rb"]
end
check("Anti: a ticket variant never reaches the calendar (calendar.yml, /calendar/, the home page, the show page)") do
  variant_urls = declared_variants.filter_map { |_, v| v.is_a?(Hash) ? v["ticket_url"].to_s : nil } + variant_events.map { |e| e["ticket_url"].to_s }
  variant_urls.reject!(&:empty?)
  leaks = []
  leaks << "calendar.yml" if cal_events.any? { |e| variant_urls.include?(e["ticket_url"].to_s) }
  { "/calendar/" => read_site("calendar/index.html"), "home" => home }.each { |name, h| leaks << name if variant_urls.any? { |u| h.include?(u) } }
  declared_variants.each do |s, v|
    next unless v.is_a?(Hash) && s[:dir]
    page = (read_site(File.join(s[:dir], "index.html")) rescue "")
    leaks << "/#{s[:dir]}/" if page.include?(v["ticket_url"].to_s)
  end
  [leaks.empty?, "variant ticket links found in: #{leaks.uniq.join(", ")}"]
end
check("/go/ and /linkbuilder/ catalogs carry every ticket variant and its dates") do
  missing = []
  %w[go linkbuilder].each do |page|
    h = read_site("#{page}/index.html")
    declared_variants.each do |s, v|
      next unless v.is_a?(Hash)
      missing << "#{page}: #{s[:dir]}/#{v["id"]}" unless h.include?(%("id":#{v["id"].to_s.to_json})) && h.include?(%("tickets":#{v["ticket_url"].to_s.to_json}))
    end
    variant_events.each do |e|
      missing << "#{page}: #{e["show"]}/#{e["variant"]} #{e["date"]}" unless h.include?(%("variant":#{e["variant"].to_s.to_json},"date":#{e["date"].to_s.to_json}))
    end
  end
  [missing.empty?, missing.first(4).join(", ")]
end

# ── related shows row ─────────────────────────────────────────────────────────
# Every show page and every comedian page ends with a row of up to three cards
# pointing at OTHER shows that are still running. The row is generated, so the
# thing worth asserting is not the markup alone but the selection rule: only
# eligible shows (next_event_date today or later) get linked, never the page's
# own show, never the same show twice, and the ring is wired densely enough that
# no eligible show is an orphan. The inbound checks are skipped when the pool is
# too small for the rule to mean anything, so a quiet month is not a failure.
section "Related shows row"

# A show with no permalink has no page to link to, so it is not a candidate even
# when its date is in the future.
related_eligible_paths = eligible_shows.filter_map { |s| s[:dir] && "/#{s[:dir]}/" }
related_anchor_path = "/comedybrew/"
related_ring_paths = related_eligible_paths - [related_anchor_path]

related_show_pages = shows.select { |s| s[:dir] }.map do |s|
  { dir: s[:dir], path: "/#{s[:dir]}/", html: (read_site(File.join(s[:dir], "index.html")) rescue nil) }
end
related_comedian_pages = comedian_slugs.map do |slug|
  { slug: slug, html: (read_site(File.join("comedians", slug, "index.html")) rescue nil) }
end

check("related row: every show page has the row") do
  bad = related_show_pages.reject do |p|
    p[:html].to_s.include?('class="iyf-related"') && p[:html].to_s.include?('data-related="show"')
  end.map { |p| p[:dir] }
  [bad.empty?, "no row on: #{bad.first(5).join(", ")}#{bad.size > 5 ? " (+#{bad.size - 5} more)" : ""}"]
end

check("related row: every comedian page has the row") do
  bad = related_comedian_pages.reject do |p|
    p[:html].to_s.include?('class="iyf-related"') && p[:html].to_s.include?('data-related="comedian"')
  end.map { |p| p[:slug] }
  [bad.empty?, "no row on: #{bad.first(5).join(", ")}#{bad.size > 5 ? " (+#{bad.size - 5} more)" : ""}"]
end

check("related row: exactly three links when three or more candidates exist") do
  pool = related_eligible_paths.length
  bad = []
  related_show_pages.each do |p|
    want = [3, pool - (related_eligible_paths.include?(p[:path]) ? 1 : 0)].min
    got = related_hrefs(p[:html]).length
    bad << "#{p[:dir]}: #{got} links, want #{want}" unless got == want
  end
  related_comedian_pages.each do |p|
    want = [3, pool].min
    got = related_hrefs(p[:html]).length
    bad << "comedians/#{p[:slug]}: #{got} links, want #{want}" unless got == want
  end
  [bad.empty?, bad.first(5).join("; ")]
end

check("related row: no page links to itself") do
  bad = related_show_pages.select { |p| related_hrefs(p[:html]).include?(p[:path]) }.map { |p| p[:dir] }
  [bad.empty?, "self-link on: #{bad.join(", ")}"]
end

check("related row: no duplicate links in a row") do
  bad = []
  related_show_pages.each do |p|
    hrefs = related_hrefs(p[:html])
    bad << "#{p[:dir]} (#{hrefs.join(" ")})" if hrefs.uniq.length != hrefs.length
  end
  related_comedian_pages.each do |p|
    hrefs = related_hrefs(p[:html])
    bad << "comedians/#{p[:slug]} (#{hrefs.join(" ")})" if hrefs.uniq.length != hrefs.length
  end
  [bad.empty?, "duplicates on: #{bad.first(5).join("; ")}"]
end

check("related row: only eligible shows are linked") do
  bad = []
  related_show_pages.each do |p|
    (related_hrefs(p[:html]) - related_eligible_paths).each { |h| bad << "#{p[:dir]} → #{h}" }
  end
  related_comedian_pages.each do |p|
    (related_hrefs(p[:html]) - related_eligible_paths).each { |h| bad << "comedians/#{p[:slug]} → #{h}" }
  end
  [bad.empty?, "not eligible: #{bad.uniq.first(5).join(", ")}"]
end

check("related row: every ring show has at least two inbound links from show pages") do
  if related_ring_paths.length < 3
    [true, "skipped: ring too small"]
  else
    inbound = Hash.new(0)
    related_show_pages.each { |p| related_hrefs(p[:html]).each { |h| inbound[h] += 1 } }
    thin = related_ring_paths.reject { |path| inbound[path] >= 2 }
    [thin.empty?, thin.map { |path| "#{path} (#{inbound[path]} inbound)" }.join(", ")]
  end
end

check("related row: every eligible show has at least one inbound link from comedian pages") do
  if comedian_slugs.length < related_ring_paths.length
    [true, "skipped"]
  else
    inbound = Hash.new(0)
    related_comedian_pages.each { |p| related_hrefs(p[:html]).each { |h| inbound[h] += 1 } }
    orphans = related_eligible_paths.reject { |path| inbound[path] >= 1 }
    [orphans.empty?, "no inbound comedian link: #{orphans.join(", ")}"]
  end
end

check("related row: the anchor show is linked from every other show page") do
  if !related_eligible_paths.include?(related_anchor_path)
    [true, "skipped: anchor not eligible"]
  else
    bad = related_show_pages.reject do |p|
      p[:path] == related_anchor_path || related_hrefs(p[:html]).include?(related_anchor_path)
    end.map { |p| p[:dir] }
    [bad.empty?, "anchor missing from: #{bad.first(5).join(", ")}#{bad.size > 5 ? " (+#{bad.size - 5} more)" : ""}"]
  end
end

# ── calendar structure ──────────────────────────────────────────────────────
# The /calendar/ page's CSS and "Jump to Next Show" JS are coupled to the exact
# markdown structure of pages/1_calendar.md (column order, wrapper divs, heading
# markup, date string format). validate-calendar.rb enforces that contract —
# see docs/calendar-structure.md. Source-level, so it runs even with --no-build.
# Its rule 12 is advisory (warning, exit 0), so it won't fail this harness.
section "Calendar structure"
check("pages/1_calendar.md passes validate-calendar.rb") do
  out, st = Open3.capture2e(RUBY, File.join(ROOT, "script", "validate-calendar.rb"),
                            "--no-color", "--quiet", chdir: ROOT)
  detail = out.lines.grep(/(^\s*•)|FAIL/).first(6).join(" ").gsub(/\s+/, " ").strip
  [st.success?, st.success? ? nil : (detail.empty? ? out.strip[0, 200] : detail)]
end

# Calendar Info copy must name comedians by their REAL name, never by their slug.
# Slugs are Instagram-style handles (harryf.cks, martinadoescomedy, sussmancomedy),
# and the Info lines are LLM-generated, so a regenerated pool can silently reintroduce
# a handle. refresh-calendar-page.rb resolves hosts via _comedians/ `title:` and its
# prompt bans handles, but a prompt is guidance, not enforcement — this is the
# enforcement. Also catches accent-stripping ("Andrea Ramirez" for Andrea Ramírez),
# which LLMs do routinely regardless of instruction.
check("calendar Info copy uses real comedian names, not slugs") do
  page = File.read(File.join(ROOT, "pages", "1_calendar.md"), encoding: "UTF-8")
  info_cells = page.lines.filter_map do |l|
    next unless l.start_with?("|")
    cells = l.split("|").map(&:strip)
    cells[4] if cells.size >= 6      # leading empty cell + 5 columns
  end
  haystack = info_cells.join("\n")

  bad = []
  Dir[File.join(COMS, "*.md")].each do |f|
    fm = front_matter(f)
    slug = fm["slug"].to_s
    slug = File.basename(f, ".md") if slug.empty?
    name = fm["title"].to_s
    next if name.empty?

    # The label the old slug-title-casing bug produced. Only flag it when it is
    # UNAMBIGUOUSLY a handle: it carries a dot/underscore/digit, or it is a long
    # run-on with no space. A bare common word cannot be told apart from prose —
    # slug "free" (Free Chamizo) legitimately appears in "Free entry, priceless
    # stories", and slug "don" in "don't". Flagging those is worse than missing them.
    derived = slug.split("-").map(&:capitalize).join(" ")
    handle_shaped = derived =~ /[._0-9]/ || (derived.length >= 12 && !derived.include?(" "))
    if derived != name && handle_shaped && haystack =~ /\b#{Regexp.escape(derived)}\b/
      bad << "#{derived.inspect} (should be #{name.inspect})"
    end

    # an @-prefixed handle
    bad << "@#{slug}" if haystack =~ /@#{Regexp.escape(slug)}\b/i

    # accent-stripped form of a name that genuinely carries diacritics
    folded = name.unicode_normalize(:nfd).gsub(/\p{Mn}/, "")
    bad << "#{folded.inspect} (should be #{name.inspect})" if folded != name && haystack.include?(folded)
  end

  [bad.empty?, bad.uniq.first(4).join(", ")]
end

# ── review quotes ─────────────────────────────────────────────────────────────
# "What people are saying": five-star Google reviews from _data/reviews.yml
# (script/reviews-from-google.rb). One quote on the home page, the calendar and the
# Comedy Brew page, every one linking to /reviews/. Only five-star, non-performer
# reviews ever reach the file, so the built pages may only carry ids from it. No
# Review or AggregateRating structured data: Google calls a business's own reviews
# self-serving.
section "Review quotes"

reviews_data = (YAML.safe_load(File.read(File.join(ROOT, "_data", "reviews.yml")), permitted_classes: [Date, Time]) rescue nil)
review_ids = reviews_data ? reviews_data["reviews"].map { |r| r["id"][0, 12] } : []
review_home = (read_site("index.html") rescue "")
review_cal  = (read_site(File.join("calendar", "index.html")) rescue "")
review_brew = (read_site(File.join("comedybrew", "index.html")) rescue "")
review_page = (read_site(File.join("reviews", "index.html")) rescue "")
quote_id = ->(html) { html[/<figure class="iyf-review" data-review="([^"]+)"/, 1] }

check("reviews data: file present with reviews, average and total") do
  ok = reviews_data && review_ids.any? && reviews_data["average"].is_a?(Numeric) && reviews_data["total"].to_i >= review_ids.size
  [ok ? true : false, "missing or incomplete _data/reviews.yml"]
end

check("review quote on home, calendar and Comedy Brew, one each") do
  counts = { home: review_home, calendar: review_cal, comedybrew: review_brew }
           .transform_values { |h| h.scan(/<figure class="iyf-review"/).size }
  [counts.values.all?(1), counts.inspect]
end

check("home and calendar show different reviews") do
  a = quote_id.(review_home)
  b = quote_id.(review_cal)
  [review_ids.size < 2 || (a && b && a != b) ? true : false, "both show #{a}"]
end

check("home quote sits between the upcoming shows and All Our Shows") do
  i_grid = review_home.index("iyf-event-grid")
  i_q    = review_home.index('<figure class="iyf-review"')
  i_all  = review_home.index("all-shows-heading")
  [i_grid && i_q && i_all && i_grid < i_q && i_q < i_all ? true : false, "order grid #{i_grid} quote #{i_q} all #{i_all}"]
end

check("calendar quote sits after the first month and is not a code block") do
  first_table_end = review_cal.index("</table>")
  i_q = review_cal.index('<figure class="iyf-review"')
  first_month = review_cal.index("iyf-month-heading")
  second_month = first_month && review_cal.index("iyf-month-heading", first_month + 1)
  escaped = review_cal.include?("&lt;figure class=")
  ok = first_table_end && i_q && second_month && first_table_end < i_q && i_q < second_month && !escaped
  [ok ? true : false, "position or escaping wrong"]
end

check("every quote links to /reviews/ with an anchor that exists there") do
  bad = [review_home, review_cal, review_brew].filter_map do |h|
    id = quote_id.(h)
    next "none" unless id
    id unless h.include?(%(href="/reviews/#review-#{id}")) && review_page.include?(%(id="review-#{id}"))
  end
  [bad.empty?, "broken anchors: #{bad.join(", ")}"]
end

check("/reviews/ lists every review in the data file") do
  shown = review_page.scan(/id="review-([^"]+)"/).flatten
  [shown.sort == review_ids.sort, "page #{shown.size}, data #{review_ids.size}"]
end

check("/reviews/ states the true average and count") do
  line = reviews_data && "#{reviews_data["average"]} out of 5 from #{reviews_data["total"]} reviews on Google"
  [line && review_page.include?(line) ? true : false, "score line missing"]
end

check("/reviews/ is off the nav but indexable and in the sitemap") do
  nav = review_home[%r{<nav.*?</nav>}m].to_s
  sitemap = (read_site("sitemap.xml") rescue "")
  noindex = review_page =~ /name=["']robots["'][^>]*noindex/i
  [!nav.include?("/reviews/") && sitemap.include?("/reviews/") && !noindex ? true : false, "nav, sitemap or robots wrong"]
end

check("/faq/ is off the nav but indexable and in the sitemap (Eventfrog pages link to it)") do
  faq = (read_site(File.join("faq", "index.html")) rescue "")
  nav = review_home[%r{<nav.*?</nav>}m].to_s
  sitemap = (read_site("sitemap.xml") rescue "")
  noindex = faq =~ /name=["']robots["'][^>]*noindex/i
  [faq.include?("harry@inyourfacecomedy.ch") && faq.include?('id="filming"') && !nav.include?("/faq/") && sitemap.include?("/faq/") && !noindex ? true : false, "faq page, nav, sitemap or robots wrong"]
end

check("Comedy Brew page links to /faq/ and carries no FAQ block of its own") do
  [review_brew.include?('href="/faq/"') && !review_brew.include?("Frequently Asked Questions") && !review_brew.include?("Legal Disclaimer"), "FAQ link or leftover block"]
end

check("Anti: only ids from the data file appear in built pages") do
  stray = [review_home, review_cal, review_brew].filter_map { |h| quote_id.(h) } - review_ids
  [stray.empty?, "stray ids: #{stray.join(", ")}"]
end

check("Anti: no Review or AggregateRating structured data anywhere") do
  hits = Dir[File.join(SITE, "**", "*.html")].select { |f| File.read(f) =~ /"@type"\s*:\s*"(Review|AggregateRating)"/ }
  [hits.empty?, "found in: #{hits.first(3).map { |f| f.sub(SITE + "/", "") }.join(", ")}"]
end

# ── html-proofer ──────────────────────────────────────────────────────────────
section "Link + image integrity (html-proofer)"
if NO_PROOFER
  puts "  (skipped — --no-proofer)"
else
  check("html-proofer: internal links + image refs resolve") do
    # --disable-external: don't hit the network. Ignore the third-party analytics/
    # tracking endpoints (their pixel/script markup is theirs, not ours to lint).
    # What remains is real: broken INTERNAL links, missing local images, bad <img>/<script>.
    cmd = ["bundle", "exec", "htmlproofer", SITE,
           "--disable-external",
           "--allow-missing-href",
           "--ignore-empty-alt",
           "--no-enforce-https",
           "--ignore-urls",
           '/facebook\.com/,/googletagmanager\.com/,/google-analytics\.com/,/clarity\.ms/,/connect\.facebook\.net/']
    out, st = Open3.capture2e(*cmd, chdir: ROOT)
    detail = out.lines.grep(/^\s*\*|does not exist|protocol-relative|no src/i).first(8).join(" ").gsub(/\s+/, " ").strip
    [st.success?, st.success? ? nil : detail]
  end
end

# ── summary ───────────────────────────────────────────────────────────────────
total = $pass + $fail
puts "\n" + ("─" * 60)
if $fail.zero?
  puts "\e[32m✓ #{$pass}/#{total} checks passed — site is healthy.\e[0m"
  exit 0
else
  puts "\e[31m✗ #{$fail}/#{total} checks FAILED:\e[0m"
  $failed_names.each { |n| puts "    - #{n}" }
  exit 1
end
