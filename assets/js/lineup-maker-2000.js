/** Lineup Maker 2000 - a URL-state power tool for IN YOUR FACE show organizers.
 *
 *  Everything lives in the query string (no auth, no storage). The state vocabulary is the
 *  SAME one the /comedians/ show-promo links use, so a Lineup Maker 2000 URL and a promo URL are the
 *  same data at two paths:
 *
 *    show=slug        the show (resolved against the build-time #iyf-shows catalog)
 *    type=flat|split  one set, or two halves with an interval        (Lab-only helper)
 *    stage=show|format|pick|order   which wizard step to render      (Lab-only helper)
 *    shape, start, end, brk, gap, mins, pin, want1, want2, times   set times (Lab-only;
 *                     docs/show-promo-links.md, "Set times")
 *    host=slug[,slug] the MC or MCs (their own slot - never numbered in the running order)
 *    headliner=slug   the closer (kept IN the running order, just flagged)
 *    lineup=slug,…    running order for a one-set show
 *    first=slug,…     } running order for a two-half show
 *    second=slug,…    }
 *
 *  Comedians and shows come ONLY from the two embedded JSON catalogs, so a crafted link can
 *  never invent a comedian or a show (same anti-spam invariant as the promo page). Every
 *  stage transition reloads the page and rehydrates from the URL - the rendered state can
 *  never disagree with the link you'd share.
 */
(function () {
  'use strict';

  var INTERVAL = '::interval::';
  var GUEST_PREFIX = 'guest:';   // off-catalog "guest" acts ride in the URL as guest:Their Name
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // Every handle list ends with our own account: other organisers use these tools too.
  var IYF_IG = 'inyourfacecomedy';
  // Instagram only tags a pasted handle once it shows underlined; a space after it makes it re-read.
  var IG_PASTE_HINT = 'On Instagram, check every handle is underlined: if one is not, it tags nobody. Put the cursor at the end of that line and type one space.';
  // Where the week story sends people: the calendar, tagged so the reports see the story traffic
  // (docs/campaign-links.md vocabulary). Defined above the test seam because exported helpers read it.
  var WEEK_CAL_LINK = 'https://inyourfacecomedy.ch/calendar/?utm_source=instagram&utm_medium=social&utm_campaign=week';
  var MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // UTM tags for every link the Lineup Maker hands out (docs/campaign-links.md vocabulary).
  // Source instagram: that is where these links get posted most (Harry, 2026-10-04). The
  // campaign is the Link Builder's per-night `{show}-{yyyymmdd}`
  // (just `{show}` when there is no upcoming date), and utm_content says which link it was:
  // tickets, promo or thankyou. Pure; exported. `today` is YYYY-MM-DD, injected for tests.
  function nextYmd(nextIso, today) {
    var d = String(nextIso || '').slice(0, 10);
    return (/^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today) ? d : '';
  }
  function lineupUtm(slug, nextIso, content, today) {
    var d = nextYmd(nextIso, today);
    var campaign = String(slug || '').toLowerCase() + (d ? '-' + d.replace(/-/g, '') : '');
    return 'utm_source=instagram&utm_medium=social&utm_campaign=' + encodeURIComponent(campaign) +
      '&utm_content=' + encodeURIComponent(content);
  }
  // The /go/ query for the Direct ticket link: the show, its next date when it is still ahead
  // (/go/ then lands on that night's Eventfrog page), and the tags. Pure; exported.
  function ticketQuery(slug, nextIso, today) {
    var d = nextYmd(nextIso, today);
    return 'show=' + encodeURIComponent(slug) + (d ? '&date=' + d : '') + '&' + lineupUtm(slug, nextIso, 'tickets', today);
  }
  function todayYmd() {
    var n = new Date();
    return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
  }

  // =========================================================================
  // Set times - the solver (pure; exported through the seam below)
  //
  // A show has a SHAPE (how the time is shared out), a window (start, end, break,
  // changeover per act) and a running order. fitTimes() gives every act and every
  // host spot its minutes; arrange() proposes the running order for a fresh bill;
  // placeAct() slots a late addition into an order somebody already made.
  // The person always wins: a time set by hand (a pin) is never changed here.
  // docs/show-promo-links.md, "Set times", has the rules in words.
  // =========================================================================
  var HOST_KEYS = ['@1', '@2'];   // the host spot that opens half 1 / half 2, as keys in pin= (their minutes ride in open=)

  // host: [min, max] minutes for the spot that opens each half; the solver flexes inside it.
  function shapeDef(name) {
    var defs = {
      brew: { name: 'brew', label: 'Open mic, two halves', host: [[10, 15], [10, 15]],
        desc: 'e.g. Comedy Brew. Short spots before the break, longer spots for the experienced acts after it.' },
      even: { name: 'even', label: 'Everyone gets the same', host: [[5, 10], [5, 10]],
        desc: 'e.g. Jokes, Jokes, Jokes. Equal spots for every act.' },
      bill: { name: 'bill', label: 'Headliner show', host: [[5, 10], [3, 5]],
        desc: 'Openers, a break, then the headliner with the long set.' },
      double: { name: 'double', label: 'Double headliner', host: [[5, 10], [5, 10]],
        desc: 'Two long sets with a break between. Each headliner does a short opener for the other.' }
    };
    return defs[name] || null;
  }
  function shapeNames() { return ['brew', 'even', 'bill', 'double']; }

  // Comedian priority (Grist: High, Medium, Low) as a number. Guests and blanks count as Low:
  // somebody we do not know gets a short spot until a person says otherwise.
  function priNum(p) {
    var s = String(p || '').toLowerCase();
    return s === 'high' ? 3 : s === 'medium' ? 2 : 1;
  }

  // What one act may get: `steps` from the wished minutes down to the least the solver will
  // give by itself, and `rank` (low = shortened first). Acts sharing a `group` step together.
  // ctx: { shape, split, half (0|1), idx, n (acts in that half), pri, star }
  function setLadder(ctx) {
    var edge = ctx.idx === 0 || ctx.idx === ctx.n - 1;
    if (ctx.shape === 'brew') {
      if (ctx.star) return { steps: [15, 10], rank: 30 };
      if (ctx.pri <= 1) return { steps: [5], rank: 0 };
      if (ctx.split && ctx.half === 0) {
        // closer before opener: the top of the show is the last place to lose minutes
        return edge ? { steps: [7, 5], rank: ctx.idx === 0 ? 2 : 1 } : { steps: [5], rank: 0 };
      }
      return { steps: [10, 7], rank: (ctx.pri >= 3 ? 20 : 10) + (ctx.idx === ctx.n - 1 ? 2 : ctx.idx === 0 ? 1 : 0) };
    }
    if (ctx.shape === 'bill') {
      if (ctx.star) return { steps: [30, 25, 20], rank: 30 };
      return { steps: [15, 12, 10, 8, 7, 5], rank: 1, group: 'u' };
    }
    if (ctx.shape === 'double') {
      if (ctx.star || ctx.n === 1) return { steps: [30, 25, 20], rank: 30, group: 's' };
      return { steps: [10, 7, 5], rank: 1, group: 'u' };
    }
    if (ctx.star) return { steps: [20, 15, 10], rank: 30 };
    return { steps: [15, 12, 10, 8, 7, 6, 5], rank: 1, group: 'u' };
  }

  // plan: { shape, halves: [[{id, pri, star}], ...] (one array = straight through),
  //         start, end (minutes since midnight), brk, gap, pins: {key: minutes} }
  // Returns { mins: {key: minutes}, rows: the timeline, endAt, over (minutes past the end,
  // negative = spare), squeezed (acts given less than the shape's wish) }.
  function fitTimes(plan) {
    var def = shapeDef(plan.shape) || shapeDef('even');
    var halves = plan.halves || [], split = halves.length > 1, pins = plan.pins || {};
    var gap = Math.max(0, plan.gap || 0), brk = split ? Math.max(0, plan.brk || 0) : 0;
    var windowLen = plan.end - plan.start;
    if (windowLen <= 0) windowLen += 1440;   // a show that runs past midnight
    var items = [];
    halves.forEach(function (acts, h) {
      acts.forEach(function (a, i) {
        var it = { id: a.id, half: h, level: 0 };
        if (pins[a.id] != null) { it.steps = [pins[a.id]]; it.rank = 0; it.pinned = true; }
        else {
          var l = setLadder({ shape: def.name, split: split, half: h, idx: i, n: acts.length, pri: a.pri, star: !!a.star });
          it.steps = l.steps; it.rank = l.rank; it.group = l.group;
        }
        items.push(it);
      });
    });
    var hosts = halves.map(function (_, h) {
      var key = HOST_KEYS[h], r = def.host[h] || def.host[0];
      if (pins[key] != null) return { key: key, min: pins[key], max: pins[key], pinned: true };
      return { key: key, min: r[0], max: r[1] };
    });
    var fixed = brk + gap * items.length;
    hosts.forEach(function (h) { fixed += h.min; });
    function over() {
      var t = fixed;
      items.forEach(function (it) { t += it.steps[it.level]; });
      return t - windowLen;
    }
    // Too long with the host already at the least: shorten acts one step at a time,
    // lowest rank first, until it fits or nobody has a step left.
    var guard = 0;
    while (over() > 0 && guard++ < 200) {
      var units = {}, list = [];
      items.forEach(function (it, n) {
        if (it.level >= it.steps.length - 1) return;
        var k = it.group ? 'g:' + it.group : 'i:' + n;
        if (!units[k]) { units[k] = { rank: it.rank, level: it.level, items: [] }; list.push(units[k]); }
        units[k].items.push(it);
      });
      if (!list.length) break;
      list.sort(function (a, b) { return a.level - b.level || a.rank - b.rank; });
      list[0].items.forEach(function (it) { it.level++; });
    }
    // Spare minutes go to the host, a minute at a time, half 1 first, up to the most.
    var spare = -over(), moved = true;
    hosts.forEach(function (h) { h.val = h.min; });
    while (spare > 0 && moved) {
      moved = false;
      hosts.forEach(function (h) { if (spare > 0 && h.val < h.max) { h.val++; spare--; moved = true; } });
    }
    var t = plan.start, rows = [], mins = {}, squeezed = 0;
    halves.forEach(function (_, h) {
      if (h > 0) { rows.push({ kind: 'break', at: t, min: brk }); t += brk; }
      rows.push({ kind: 'host', key: hosts[h].key, half: h, at: t, min: hosts[h].val, pinned: !!hosts[h].pinned });
      mins[hosts[h].key] = hosts[h].val;
      t += hosts[h].val;
      items.forEach(function (it) {
        if (it.half !== h) return;
        var m = it.steps[it.level];
        if (it.level > 0) squeezed++;
        rows.push({ kind: 'act', id: it.id, half: h, at: t, min: m, pinned: !!it.pinned, squeezed: it.level > 0 });
        mins[it.id] = m;
        t += m + gap;
      });
    });
    return { mins: mins, rows: rows, start: plan.start, endAt: t, over: t - (plan.start + windowLen), squeezed: squeezed };
  }

  // Strongest first; equal strength keeps the order the acts were picked in.
  function byStrength(list) {
    return list.map(function (a, i) { return { a: a, i: i }; })
      .sort(function (x, y) { return y.a.pri - x.a.pri || x.i - y.i; })
      .map(function (x) { return x.a; });
  }
  // The strongest act in a list; among equals the first picked, or the last picked when `late`.
  function strongest(list, late) {
    var best = null;
    list.forEach(function (a) { if (!best || a.pri > best.pri || (late && a.pri === best.pri)) best = a; });
    return best;
  }
  // One half (or a whole straight-through show) in stage order, from a list in picked order.
  // Starred acts close. Without a star the strongest act closes the final section and the
  // next strongest opens it; an earlier section opens on its strongest and closes on its
  // next strongest. Equal acts stay in the order they were picked.
  function orderSection(acts, isFinal) {
    var stars = acts.filter(function (a) { return a.star; });
    var rest = acts.filter(function (a) { return !a.star; });
    if (rest.length < 2) return rest.concat(stars);
    var opener, closer = null;
    function without(x) { return rest.filter(function (a) { return a !== x; }); }
    if (isFinal && !stars.length) { closer = strongest(rest, true); opener = strongest(without(closer), false); }
    else { opener = strongest(rest, false); if (!isFinal) closer = strongest(without(opener), true); }
    var mid = rest.filter(function (a) { return a !== opener && a !== closer; });
    return [opener].concat(mid, closer ? [closer] : [], stars);
  }
  // How long each half runs when nobody is squeezed (for balancing the halves).
  function halfLengths(shape, halves, gap) {
    var fit = fitTimes({ shape: shape, halves: halves, start: 0, end: 1439, brk: 0, gap: gap, pins: {} });
    var br = 0;
    fit.rows.forEach(function (r) { if (r.kind === 'break') br = r.at; });
    return [br, fit.endAt - br];
  }

  // The proposed running order for a fresh bill.
  // acts: [{id, pri (1-3), want (0 either | 1 | 2), star}] in the order they were picked.
  // Returns { halves: [[id, ...], ...], stars: [id, ...] } (one half = straight through).
  function arrange(acts, shape, split, gap) {
    var list = acts.map(function (a, i) { return { id: a.id, i: i, pri: a.pri || 1, want: a.want || 0, star: !!a.star }; });
    function picked(l) { return l.slice().sort(function (x, y) { return x.i - y.i; }); }
    var ranked = byStrength(list);
    if (shape === 'bill' && list.length > 1 && !list.some(function (a) { return a.star; })) ranked[0].star = true;
    if (shape === 'double' && list.length > 1) {
      var tops = byStrength(list.filter(function (a) { return a.star; })).concat(ranked.filter(function (a) { return !a.star; })).slice(0, 2);
      list.forEach(function (a) { a.star = tops.indexOf(a) >= 0; });
    }
    function out(halves) {
      return {
        halves: halves.map(function (h) { return h.map(function (a) { return a.id; }); }),
        stars: list.filter(function (a) { return a.star; }).map(function (a) { return a.id; })
      };
    }
    if (!split) return out([orderSection(list, true)]);

    var h1 = [], h2 = [], flex = [];
    if (shape === 'double') {
      var two = byStrength(list.filter(function (a) { return a.star; }));
      list.forEach(function (a) {
        if (a.star) (a === two[0] ? h2 : h1).push(a);   // the stronger of the two closes the night
        else (a.want === 2 ? h2 : h1).push(a);
      });
    } else if (shape === 'bill') {
      list.forEach(function (a) { (a.star || a.want === 2 ? h2 : h1).push(a); });
    } else {
      list.forEach(function (a) {
        if (a.star) h2.push(a);
        else if (shape === 'brew' && a.pri <= 1) h1.push(a);   // new acts go before the break, whatever they asked
        else if (a.want === 1) h1.push(a);
        else if (a.want === 2) h2.push(a);
        else flex.push(a);
      });
      if (shape === 'brew') {
        // The strongest flexible acts go after the break (among equals, the later picks);
        // how many is whatever makes the two halves closest in length, with a nudge against
        // a first half with no strong act.
        var pool = flex.slice().sort(function (x, y) { return y.pri - x.pri || y.i - x.i; });
        var anyStrong = list.some(function (a) { return a.pri >= 2; });
        var best = null;
        for (var k = 0; k <= pool.length; k++) {
          var a1 = picked(h1.concat(pool.slice(k))), a2 = picked(h2.concat(pool.slice(0, k)));
          var len = halfLengths(shape, [orderSection(a1, false), orderSection(a2, true)], gap);
          var cost = Math.abs(len[0] - len[1]);
          if (anyStrong && a1.length && !a1.some(function (a) { return a.pri >= 2; })) cost += 10;
          if (!best || cost < best.cost) best = { cost: cost, a1: a1, a2: a2 };
        }
        h1 = best.a1; h2 = best.a2;
      } else {
        // Equal spots: each strength tier is shared between the halves (earlier picks first),
        // so both halves get strong acts and equal acts stay in the order they were picked.
        [3, 2, 1].forEach(function (tier) {
          var members = flex.filter(function (a) { return a.pri === tier; });
          var toSecond = Math.min(members.length, Math.max(0, Math.ceil((h1.length + members.length - h2.length) / 2)));
          members.forEach(function (a, n) { (n < members.length - toSecond ? h1 : h2).push(a); });
        });
      }
    }
    h1 = picked(h1); h2 = picked(h2);
    return out([orderSection(h1, false), orderSection(h2, true)]);
  }

  // A late addition into an order somebody already made: nobody else moves.
  // halves: [[{id, pri, star}], ...]; act: {id, pri, want, star}. Returns new halves of ids.
  function placeAct(halves, act, shape, gap) {
    var hs = halves.map(function (h) { return h.slice(); });
    var a = { id: act.id, pri: act.pri || 1, want: act.want || 0, star: !!act.star };
    var h = 0;
    if (hs.length > 1) {
      if (shape === 'brew' && a.pri <= 1) h = 0;
      else if (a.want === 1) h = 0;
      else if (a.want === 2 || a.star) h = 1;
      else if (shape === 'bill') h = 0;
      else { var len = halfLengths(shape, hs, gap); h = len[1] < len[0] ? 1 : 0; }
    }
    // before the closer, so the end of the half stays as it was; a short half just grows
    var at = (a.star || hs[h].length < 2) ? hs[h].length : hs[h].length - 1;
    hs[h].splice(at, 0, a);
    return hs.map(function (x) { return x.map(function (y) { return y.id; }); });
  }

  // "19:50" or "1950" as minutes since midnight; null when it is not a time.
  function parseHHMM(s) {
    var m = /^(\d{1,2}):?(\d{2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var h = +m[1], mi = +m[2];
    return (h < 24 && mi < 60) ? h * 60 + mi : null;
  }
  function fmtClock(min) {
    var m = ((Math.round(min) % 1440) + 1440) % 1440;
    return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  }
  // The clock time written in an ISO stamp, read as text so no time zone can move it.
  function clockOf(iso) {
    var m = /T(\d{2}):(\d{2})/.exec(String(iso || ''));
    return m ? +m[1] * 60 + +m[2] : null;
  }
  // Start, end, break and changeover for a show when the link does not say. stageStart is
  // the post's lineup_start ("19:50"): when the host really walks on. Eventfrog's start is
  // often the doors, so it is only the fallback; its end is the end.
  function defaultWindow(stageStart, startIso, endIso) {
    var s = parseHHMM(stageStart), e = clockOf(endIso);
    if (s == null) s = clockOf(startIso);
    if (s == null) s = 20 * 60;
    if (e == null || e === s) e = (s + 120) % 1440;
    return { start: s, end: e, brk: 15, gap: 1 };
  }
  // A name in a bill list may carry its minutes: woocash:7, guest:Bob Smith:5. The minutes are
  // what follows the LAST colon, when that is a number (so a guest called "007" stays a name).
  function splitTimed(token) {
    var t = String(token || '').trim(), m = /^(.+):(\d+(?:\.\d+)?)$/.exec(t);
    if (!m || /^guest$/i.test(m[1].trim())) return { key: t, min: null };
    var v = parseFloat(m[2]);
    return { key: m[1].trim(), min: v <= 180 ? v : null };
  }
  // first=woocash:7,joana,guest:Bob Smith:5 as { keys: [names in order], mins: {name: minutes} }.
  function parseTimed(str) {
    var out = { keys: [], mins: {} };
    String(str || '').split(',').forEach(function (part) {
      var t = splitTimed(part);
      if (!t.key) return;
      out.keys.push(t.key);
      if (t.min != null) out.mins[t.key] = t.min;
    });
    return out;
  }
  function buildTimed(keys, mins) {
    return keys.map(function (k) { return encodeURIComponent(k) + (mins && mins[k] != null ? ':' + mins[k] : ''); }).join(',');
  }
  // open=13,12: the minutes of the spot that opens half 1 and half 2 (the host, or the
  // other headliner on a double bill). Either side may be blank.
  function parseOpen(str) {
    var out = {};
    String(str || '').split(',').slice(0, 2).forEach(function (part, i) {
      var v = /^\s*\d+(\.\d+)?\s*$/.test(part) ? parseFloat(part) : NaN;
      if (isFinite(v) && v <= 180) out[HOST_KEYS[i]] = v;
    });
    return out;
  }
  function buildOpen(mins) {
    var a = mins && mins['@1'] != null ? String(mins['@1']) : '', b = mins && mins['@2'] != null ? String(mins['@2']) : '';
    return b ? a + ',' + b : a;
  }

  // The running order as plain text for WhatsApp.
  // m: { title, when, hostLine, split, halves: [[{name, star, min}], ...], fit (or null: no times),
  //      spots: label of the spot that opens each half ("Host", or "Harry opens") }
  function orderText(m) {
    var lines = [], n = 0, fit = m.fit;
    lines.push('🎤 ' + m.title + (m.when ? (' - ' + m.when) : ''));
    if (m.hostLine) lines.push(m.hostLine);
    lines.push('');
    function actLine(a) {
      n++;
      return n + '. ' + a.name + (a.star ? ' ⭐ (headliner)' : '') + (fit && a.min != null ? ' - ' + a.min + ' min' : '');
    }
    function rowsOf(kind, half) { return fit ? fit.rows.filter(function (r) { return r.kind === kind && (half == null || r.half === half); }) : []; }
    function spotLine(h) {
      var r = rowsOf('host', h)[0];
      if (r && r.min > 0) lines.push(((m.spots && m.spots[h]) || 'Host') + ': ' + r.min + ' min');
    }
    if (m.split) {
      var h1 = rowsOf('host', 0)[0], brk = rowsOf('break')[0];
      lines.push('First half' + (h1 ? ', ' + fmtClock(h1.at) : '') + ':');
      spotLine(0);
      m.halves[0].forEach(function (a) { lines.push(actLine(a)); });
      lines.push('');
      lines.push(brk ? 'BREAK ' + brk.min + ' min, about ' + fmtClock(brk.at) : 'BREAK');
      lines.push('');
      lines.push('Second half' + (brk ? ', about ' + fmtClock(brk.at + brk.min) : '') + ':');
      spotLine(1);
      (m.halves[1] || []).forEach(function (a) { lines.push(actLine(a)); });
    } else {
      if (fit) lines.push('Start ' + fmtClock(fit.start));
      spotLine(0);
      m.halves[0].forEach(function (a) { lines.push(actLine(a)); });
    }
    if (fit) { lines.push(''); lines.push('Ends about ' + fmtClock(fit.endAt)); }
    return lines.join('\n');
  }

  // --- test seam --------------------------------------------------------------
  // In a CommonJS/test context (bun test) `module` exists: export the stateless
  // pure helpers for fast unit assertions and stop before reading the DOM. In a
  // browser there is no `module`, so this block is skipped and the wizard runs
  // exactly as before (the function declarations below are hoisted, so they are
  // already callable here). Catalog/stage/render behavior is covered by
  // integration tests that run the whole IIFE against a fixture via new Function(src).
  if (typeof module !== 'undefined' && module.exports) {
    // These MUST stay `function name(){}` declarations (they are hoisted across this early
    // return). Converting any to `var x = function(){}` makes the export undefined and
    // silently breaks the unit tests. dayLabel/faceScale/flyerSpec/ticketSerial are defined far below.
    module.exports = {
      norm: norm, splitTitle: splitTitle, showDate: showDate,
      dayLabel: dayLabel, flyerDate: flyerDate, faceScale: faceScale, flyerSpec: flyerSpec,
      ticketSerial: ticketSerial, ticketPalettes: ticketPalettes, ticketPalette: ticketPalette,
      lavaSeeds: lavaSeeds, caseNumber: caseNumber, contrastRatio: contrastRatio, newStylePairs: newStylePairs,
      showCode: showCode, chargeLines: chargeLines, chargeLine: chargeLine, firstName: firstName, adcardStyles: adcardStyles, adcardSeasons: adcardSeasons, adFocusPoint: adFocusPoint, adPostitBox: adPostitBox,
      stubLines: stubLines, stubLine: stubLine, hostLine: hostLine, hostsOf: hostsOf,
      weekWindow: weekWindow, weekEvents: weekEvents, weekHeadlines: weekHeadlines, weekCopy: weekCopy,
      weekHandles: weekHandles, weekHandlesText: weekHandlesText, weekCaption: weekCaption, weekCalLink: function () { return WEEK_CAL_LINK; },
      weekIsoWeek: weekIsoWeek, weekComicLayout: weekComicLayout, flapLines: flapLines, weekComicWeight: weekComicWeight, weekMenuPrice: weekMenuPrice, weekHauntHeadlines: weekHauntHeadlines, weekXmasHeadlines: weekXmasHeadlines, showTagline: showTagline, weekDateBoard: weekDateBoard, weekInfoFor: weekInfoFor, stripEmoji: stripEmoji, weekInfoLines: weekInfoLines, weekVenueShort: weekVenueShort,
      isGuest: isGuest, guestName: guestName, guestToken: guestToken, instaHandle: instaHandle,
      lineupUtm: lineupUtm, ticketQuery: ticketQuery, toonPixels: toonPixels,
      sinnedGrid: sinnedGrid, sinnedPlan: sinnedPlan, sinnedLines: sinnedLines, sinnedScale: sinnedScale,
      shapeDef: shapeDef, shapeNames: shapeNames, priNum: priNum, setLadder: setLadder, fitTimes: fitTimes,
      arrange: arrange, placeAct: placeAct, parseHHMM: parseHHMM, fmtClock: fmtClock, clockOf: clockOf,
      defaultWindow: defaultWindow, splitTimed: splitTimed, parseTimed: parseTimed, buildTimed: buildTimed, parseOpen: parseOpen, buildOpen: buildOpen, orderText: orderText
    };
    return;
  }

  var root = document.getElementById('lineup-lab');
  var weekRoot = document.getElementById('iyf-week');   // the /week/ page shares this script
  var adRoot = document.getElementById('iyf-adcard');   // the /adcard/ page too (the Meta ads bank)
  if (!root && !weekRoot && !adRoot) return;

  // --- catalogs (the only source of shows + comedians) ----------------------
  function parseCatalog(id) {
    var elx = document.getElementById(id);
    if (!elx) return [];
    try { return JSON.parse(elx.textContent) || []; } catch (e) { return []; }
  }
  var SHOWS = parseCatalog('iyf-shows');
  var COMEDIANS = parseCatalog('iyf-comedians');
  // Audience photos for the ticket style's field, built in Liquid from _data/gallery.yml
  // (type audience, 4+ faces, aesthetic >= 0.45). Empty on pages without the list.
  var BACKDROPS = parseCatalog('iyf-backdrops');
  // A different crowd every render (deliberately random, unlike the paper, which is
  // per show): re-opening the flyer or switching format gives a fresh backdrop.
  function pickBackdrop() {
    if (!BACKDROPS.length) return '';
    var b = BACKDROPS[Math.floor(Math.random() * BACKDROPS.length)];
    return (b && b.src) || '';
  }

  function norm(s) { return (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); }
  var enc = encodeURIComponent;

  // --- guest (off-catalog) acts ---------------------------------------------
  // Organizers can add names that aren't in the comedian catalog. They ride in the URL
  // as `guest:Their Name`, show up in the running order + the copied text, but are
  // deliberately kept OFF the generated flyer (no photo, informal). The `guest:` prefix
  // can't collide with a catalog slug (slugs are [a-z0-9.-], never a colon). Detection is
  // on the literal prefix, NOT on norm() (which would strip the colon).
  function isGuest(token) { return /^guest:/i.test(token || ''); }
  function guestName(token) { return isGuest(token) ? String(token).slice(GUEST_PREFIX.length).trim() : ''; }
  function guestToken(name) {
    // commas are the URL list separator and whitespace runs break layout - collapse both.
    var clean = String(name == null ? '' : name).replace(/[\s,]+/g, ' ').trim();
    return clean ? GUEST_PREFIX + clean : '';
  }

  // Instagram @handle from a comedian's `instagram` value. The handle comes from the URL
  // (e.g. .../elrudysanchez), NOT the website slug, which is often different. Keys on the
  // instagram.com host so other socials (tiktok/x) never misparse; tolerates a trailing
  // slash, query/hash tail, www., or a value that's already a bare "@handle"/"handle".
  function instaHandle(url) {
    if (!url) return '';
    var s = String(url).trim();
    var m = s.match(/instagram\.com\/+([^\/?#\s]+)/i);
    if (m) return m[1].replace(/^@/, '');
    if (/^https?:/i.test(s)) return '';            // some other URL - not an instagram handle
    return s.replace(/^@/, '').replace(/[\/?#\s].*$/, '');  // bare handle fallback
  }

  var byShow = {};
  SHOWS.forEach(function (s) { byShow[norm(s.slug)] = s; });
  function findShow(slug) { return byShow[norm(slug)] || null; }

  var byComedian = {};
  COMEDIANS.forEach(function (c) { byComedian[norm(c.slug)] = c; });
  function findComedian(slug) { return byComedian[norm(slug)] || null; }
  function nameOf(slug) { if (isGuest(slug)) return guestName(slug); var c = findComedian(slug); return c ? c.name : slug; }
  function urlOf(slug) { var c = findComedian(slug); return c ? c.url : null; }   // guests have no profile (findComedian null)
  function canonical(slug) { if (isGuest(slug)) return guestToken(guestName(slug)); var c = findComedian(slug); return c ? c.slug : null; }
  // resolve a slug list to CANONICAL catalog slugs, dropping anything not in the catalog
  function resolveSlugs(arr) {
    var out = [], seen = {};
    arr.forEach(function (s) { var c = findComedian(s); if (c && !seen[norm(c.slug)]) { seen[norm(c.slug)] = 1; out.push(c.slug); } });
    return out;
  }
  // Like resolveSlugs, but PRESERVES guest tokens (off-catalog acts). Used everywhere the
  // bill IS the running order; the flyer path stays on resolveSlugs so guests never render.
  function resolveBill(arr) {
    var out = [], seen = {};
    arr.forEach(function (s) {
      if (isGuest(s)) {
        var g = guestName(s), gk = 'guest:' + norm(g);
        if (g && !seen[gk]) { seen[gk] = 1; out.push(guestToken(g)); }
        return;
      }
      var c = findComedian(s);
      if (c && !seen[norm(c.slug)]) { seen[norm(c.slug)] = 1; out.push(c.slug); }
    });
    return out;
  }
  // Slug-membership test that's tolerant of separator differences (harryf.cks == harryf-cks).
  function hasNorm(arr, slug) {
    var k = norm(slug);
    for (var i = 0; i < arr.length; i++) { if (norm(arr[i]) === k) return true; }
    return false;
  }
  function dropNorm(arr, slug) {
    var k = norm(slug);
    return arr.filter(function (s) { return norm(s) !== k; });
  }

  function showDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return WD[d.getDay()] + ' · ' + d.getDate() + ' ' + MO[d.getMonth()];
  }
  // The show-name contract (_includes/title-parts.liquid, CLAUDE.md "Things that bite"):
  // a post title is "<show name><separator><the rest>". Separators: " • ", " | ", " ‣ ",
  // " · ", " - " (also an em or en dash with spaces) and ": ". Inner hyphens ("Stand-Up") and bare colons
  // ("19:30") are not separators. Same regex as short_name in refresh-calendar-data.rb.
  // The regex sits inside the function on purpose: the test seam above returns before any
  // `var` here is assigned, and function declarations are the only thing hoisted whole.
  function titleParts(t) {
    return String(t || '').split(/\s[•|‣·]\s|\s[\u2014\u2013-]\s|:\s/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function splitTitle(t) {
    var parts = titleParts(t);
    return parts[0] || t || '';
  }

  // --- read state from the URL ----------------------------------------------
  var params = new URLSearchParams(window.location.search);
  function listParam(name) {
    return (params.get(name) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function numParam(name, lo, hi) {
    var raw = params.get(name);
    if (raw == null || raw === '') return null;
    var v = parseFloat(raw);
    return (isFinite(v) && v >= lo && v <= hi) ? v : null;
  }
  // The bill lists carry the minutes on each name (first=woocash:7,...); split them here so
  // everything downstream sees plain names plus one minutes map.
  var billIn = { lineup: parseTimed(params.get('lineup')), first: parseTimed(params.get('first')), second: parseTimed(params.get('second')) };
  var minsIn = parseOpen(params.get('open'));
  ['lineup', 'first', 'second'].forEach(function (n) {
    Object.keys(billIn[n].mins).forEach(function (k) { minsIn[k] = billIn[n].mins[k]; });
  });
  var state = {
    show: (params.get('show') || '').trim(),
    type: (params.get('type') || '').trim().toLowerCase(),
    host: listParam('host'),
    headliner: listParam('headliner'),
    lineup: billIn.lineup.keys,
    first: billIn.first.keys,
    second: billIn.second.keys,
    stage: (params.get('stage') || '').trim().toLowerCase(),
    // set times (all optional; docs/show-promo-links.md, "Set times")
    shape: (params.get('shape') || '').trim().toLowerCase(),
    times: params.get('times') !== '0',
    start: parseHHMM(params.get('start')),
    end: parseHHMM(params.get('end')),
    brk: numParam('brk', 0, 60),
    gap: numParam('gap', 0, 10),
    mins: minsIn,
    pin: listParam('pin'),
    want1: listParam('want1'),
    want2: listParam('want2')
  };
  if (!shapeDef(state.shape)) state.shape = '';
  var show = state.show ? findShow(state.show) : null;
  // The shape the solver works with: the link's, else the show's usual one, else equal spots.
  function shapeFor(st) {
    if (st && shapeDef(st.shape)) return st.shape;
    return (show && shapeDef(show.shape)) ? show.shape : 'even';
  }
  // A time key from a link as the key the tool uses: host keys as they are, slugs canonical.
  function timeKey(k) { return HOST_KEYS.indexOf(k) >= 0 ? k : canonical(k); }
  function actFor(token, stars, wants) {
    var c = findComedian(token);
    return { id: token, pri: priNum(c && c.priority), star: hasNorm(stars || [], token), want: (wants && wants[token]) || 0 };
  }
  if (state.type !== 'flat' && state.type !== 'split') {
    state.type = (state.first.length || state.second.length) ? 'split' : 'flat';
  }

  function inferStage() {
    if (!show) return 'show';
    var hasBill = state.lineup.length || state.first.length || state.second.length;
    if (hasBill) return 'order';
    if (params.get('type')) return 'pick';
    return 'format';
  }

  // --- URL builders ----------------------------------------------------------
  function origin() { return (root || weekRoot || adRoot).getAttribute('data-origin') || window.location.origin; }
  // timed: an editing link, where each name carries its minutes. Promo links never do.
  function billParts(st, timed) {
    var parts = [], mins = (timed && st.times !== false && st.mins) || null;
    function names(list) { return buildTimed(list, mins); }
    if (st.type === 'split') {
      if (st.first.length) parts.push('first=' + names(st.first));
      if (st.second.length) parts.push('second=' + names(st.second));
    } else if (st.lineup.length) {
      parts.push('lineup=' + names(st.lineup));
    }
    return parts;
  }
  function labQuery(st, stage) {
    var parts = [];
    if (st.show) parts.push('show=' + enc(st.show));
    if (st.type) parts.push('type=' + enc(st.type));
    if (st.host.length) parts.push('host=' + st.host.map(enc).join(','));
    if (st.headliner.length) parts.push('headliner=' + st.headliner.map(enc).join(','));
    parts = parts.concat(billParts(st, true), timeParts(st));
    if (stage) parts.push('stage=' + enc(stage));
    return parts.join('&');
  }
  // The set-times part of an editing link. Promo and ticket links never carry it.
  function timeParts(st) {
    var parts = [];
    function keyList(keys) { return keys.map(function (k) { return k.charAt(0) === '@' ? k : enc(k); }).join(','); }
    if (st.shape) parts.push('shape=' + enc(st.shape));
    if (st.want1 && st.want1.length) parts.push('want1=' + keyList(st.want1));
    if (st.want2 && st.want2.length) parts.push('want2=' + keyList(st.want2));
    if (st.times === false) { parts.push('times=0'); return parts; }
    if (st.start != null) parts.push('start=' + fmtClock(st.start).replace(':', ''));
    if (st.end != null) parts.push('end=' + fmtClock(st.end).replace(':', ''));
    if (st.brk != null) parts.push('brk=' + st.brk);
    if (st.gap != null) parts.push('gap=' + st.gap);
    var open = buildOpen(st.mins);
    if (open) parts.push('open=' + open);
    if (st.pin && st.pin.length) parts.push('pin=' + keyList(st.pin));
    return parts;
  }
  function promoQuery(st) {
    var parts = [];
    if (st.show) parts.push('show=' + enc(st.show));
    if (st.headliner.length) parts.push('headliner=' + st.headliner.map(enc).join(','));
    if (st.host.length) parts.push('host=' + st.host.map(enc).join(','));
    parts = parts.concat(billParts(st));
    return parts.join('&');
  }
  function absLab(st) { return origin() + '/lineup/?' + labQuery(st, 'order'); }
  function absPromo(st, thankyou) {
    var s = findShow(st.show);
    var tags = s ? '&' + lineupUtm(s.slug, s.next, thankyou ? 'thankyou' : 'promo', todayYmd()) : '';
    return origin() + '/comedians/?' + promoQuery(st) + (thankyou ? '&thankyou' : '') + tags;
  }
  // Straight to the show's Eventfrog page through /go/, so GA and the Meta pixel count the click.
  function absTicket(st) {
    var s = findShow(st.show);
    return s ? origin() + '/go/?' + ticketQuery(s.slug, s.next, todayYmd()) : '';
  }

  // Reload-driven stage transition. Exposes the target on window for tests.
  function go(st, stage) {
    var url = window.location.pathname + '?' + labQuery(st, stage);
    try { window.__lineupMakerLastURL = url; } catch (e) { /* read-only env */ }
    try { window.location.href = url; } catch (e) { /* jsdom: navigation not implemented */ }
  }

  function plainText(st) {
    var s = findShow(st.show);
    var split = st.type === 'split';
    var fit = st.fit || null;
    function act(slug) { return { name: nameOf(slug), star: hasNorm(st.headliner, slug), min: fit ? fit.mins[slug] : null }; }
    return orderText({
      title: s ? splitTitle(s.title) : (st.show || 'Lineup'),
      when: s ? showDate(s.next) : '',
      hostLine: st.host.length ? hostLine(st.host.map(nameOf)) : '',
      split: split,
      halves: split ? [st.first.map(act), st.second.map(act)] : [st.lineup.map(act)],
      fit: fit,
      spots: st.spots
    });
  }

  // --- clipboard (with mobile/legacy fallback) -------------------------------
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'absolute';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      done(!!ok);
    } catch (e) { done(false); }
  }
  function copy(text, statusEl) {
    function done(ok) { if (statusEl) statusEl.textContent = ok ? 'Copied!' : 'Press ⌘/Ctrl+C'; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  // --- tiny DOM helpers ------------------------------------------------------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function button(cls, text) { var b = el('button', cls, text); b.type = 'button'; return b; }
  function showLabel() { return show ? splitTitle(show.title) : (state.show || ''); }

  function header(sub) {
    var h = el('header', 'lineup-lab__head');
    var row = el('div', 'lineup-lab__titlerow');
    row.appendChild(el('h1', 'lineup-lab__title', '🎤 Lineup Maker 2000'));
    var manual = el('a', 'lineup-lab__manual', '📖 Manual');
    manual.href = '/lineup-maker-2000-manual/';
    manual.target = '_blank';
    manual.rel = 'noopener';
    manual.setAttribute('aria-label', 'Open the Lineup Maker 2000 manual in a new tab');
    row.appendChild(manual);
    h.appendChild(row);
    if (sub) h.appendChild(el('p', 'lineup-lab__sub', sub));
    return h;
  }
  function stepper(active) {
    var steps = [['show', 'Show'], ['format', 'Format'], ['pick', 'Comedians'], ['order', 'Order']];
    var ol = el('ol', 'lineup-lab__steps');
    ol.setAttribute('role', 'list');
    steps.forEach(function (p) {
      ol.appendChild(el('li', 'lineup-lab__step' + (p[0] === active ? ' is-active' : ''), p[1]));
    });
    return ol;
  }
  function backLink(stage) {
    var b = button('lineup-lab__back', '← Back');
    b.addEventListener('click', function () { go(state, stage); });
    return b;
  }

  // =========================================================================
  // Stage 1 - pick the show
  // =========================================================================
  function renderShowPicker() {
    root.appendChild(header('Pick the show you’re building a lineup for.'));
    root.appendChild(stepper('show'));
    if (!SHOWS.length) { root.appendChild(el('p', 'lineup-lab__empty', 'No shows found.')); return; }
    var ul = el('ul', 'lineup-lab__shows');
    ul.setAttribute('role', 'list');
    // Soonest upcoming show first; shows with no next date sink to the bottom.
    var ordered = SHOWS.slice().sort(function (a, b) {
      var ta = Date.parse(a.next), tb = Date.parse(b.next);
      if (isNaN(ta)) ta = Infinity;
      if (isNaN(tb)) tb = Infinity;
      return ta - tb;
    });
    ordered.forEach(function (s) {
      var li = el('li', 'lineup-lab__show-item');
      var b = button('lineup-lab__show-btn');
      b.appendChild(el('span', 'lineup-lab__show-name', splitTitle(s.title)));
      var when = showDate(s.next);
      if (when) b.appendChild(el('span', 'lineup-lab__show-date', when));
      b.addEventListener('click', function () {
        go({ show: s.slug, type: '', host: [], headliner: '', lineup: [], first: [], second: [] }, 'format');
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    root.appendChild(ul);
  }

  // =========================================================================
  // Stage 2 - pick the format
  // =========================================================================
  function renderFormat() {
    root.appendChild(header(showLabel() + ' - what kind of show is it? You can add a host to any of them.'));
    root.appendChild(stepper('format'));
    // The shape decides how the solver shares out the time (and nothing else): every
    // order and every set time can still be changed on the last screen.
    var opts = [
      { shape: 'brew', type: 'split' },
      { shape: 'even', type: 'split', t: 'Two Halves, equal spots', d: 'e.g. Jokes, Jokes, Jokes. A first half, a break, then a second half. Everyone gets the same time.' },
      { shape: 'even', type: 'flat', t: 'Straight Through (no break)', d: 'e.g. a showcase. Acts run straight through, everyone gets the same time.' },
      { shape: 'bill', type: 'split' },
      { shape: 'double', type: 'split' }
    ];
    var usual = (show && shapeDef(show.shape)) ? show.shape : '';
    if (usual) opts = opts.filter(function (o) { return o.shape === usual; }).concat(opts.filter(function (o) { return o.shape !== usual; }));
    var wrap = el('div', 'lineup-lab__formats');
    opts.forEach(function (o, n) {
      var def = shapeDef(o.shape);
      var b = button('lineup-lab__format-card');
      b.setAttribute('data-shape', o.shape);
      b.setAttribute('data-type', o.type);
      if (usual && n === 0) b.appendChild(el('span', 'lineup-lab__format-usual', 'Usual for this show'));
      b.appendChild(el('span', 'lineup-lab__format-name', o.t || def.label));
      b.appendChild(el('span', 'lineup-lab__format-desc', o.d || def.desc));
      b.addEventListener('click', function () {
        go({ show: state.show, type: o.type, shape: o.shape, host: [], headliner: [], lineup: [], first: [], second: [] }, 'pick');
      });
      wrap.appendChild(b);
    });
    root.appendChild(wrap);
    var actions = el('div', 'lineup-lab__actions');
    actions.appendChild(backLink('show'));
    root.appendChild(actions);
  }

  // =========================================================================
  // Stage 3 - search + select comedians (local; commits on Continue)
  // =========================================================================
  function renderPick() {
    root.appendChild(header(showLabel() + ' - add the comedians on the bill.'));
    root.appendChild(stepper('pick'));

    var initial = state.type === 'split' ? state.first.concat(state.second) : state.lineup.slice();
    state.host.slice().reverse().forEach(function (h) { if (initial.indexOf(h) < 0) initial.unshift(h); });
    state.headliner.forEach(function (h) { if (initial.indexOf(h) < 0) initial.unshift(h); });
    var selected = resolveBill(initial);   // keeps guest:Name tokens alongside catalog slugs
    // Which half each act asked for (1 or 2; absent = either). Only asked on a two-half show.
    var want = {};
    resolveBill(state.want1).forEach(function (s) { want[s] = 1; });
    resolveBill(state.want2).forEach(function (s) { want[s] = 2; });
    var askHalf = state.type === 'split';

    // Search field + a "+" that appears (≥3 chars, no exact catalog match) to add an
    // off-catalog GUEST act - for performers not yet in the comedian roster.
    var searchRow = el('div', 'lineup-lab__searchrow');
    var search = el('input', 'lineup-lab__search');
    search.type = 'search';
    search.placeholder = 'Search comedians by name…';
    search.setAttribute('aria-label', 'Search comedians by name');
    var addGuest = button('lineup-lab__addguest', '+');
    addGuest.hidden = true;
    addGuest.title = 'Add a name that isn’t in the list as a guest';
    addGuest.setAttribute('aria-label', 'Add as guest');
    searchRow.appendChild(search);
    searchRow.appendChild(addGuest);
    root.appendChild(searchRow);

    var tray = el('div', 'lineup-lab__tray');
    root.appendChild(tray);
    var results = el('ul', 'lineup-lab__results');
    results.setAttribute('role', 'list');
    root.appendChild(results);

    function renderTray() {
      tray.textContent = '';
      tray.appendChild(el('span', 'lineup-lab__tray-label',
        selected.length ? ('On the bill (' + selected.length + '):' + (askHalf ? ' tap “either” if someone asked for the 1st or 2nd half.' : '')) : 'No one added yet.'));
      selected.forEach(function (slug) {
        var guest = isGuest(slug);
        var chip = el('span', 'lineup-lab__chip' + (guest ? ' lineup-lab__chip--guest' : ''), nameOf(slug));
        if (guest) chip.appendChild(el('span', 'lineup-lab__chip-tag', 'guest'));
        if (askHalf) {
          var w = want[slug] || 0;
          var pb = button('lineup-lab__chip-pref' + (w ? ' is-set' : ''), w === 1 ? '1st half' : w === 2 ? '2nd half' : 'either');
          pb.setAttribute('data-want', String(w));
          pb.setAttribute('aria-label', nameOf(slug) + ': ' + (w === 1 ? 'asked for the first half' : w === 2 ? 'asked for the second half' : 'either half') + '. Tap to change.');
          pb.addEventListener('click', function () { want[slug] = ((want[slug] || 0) + 1) % 3; renderTray(); });
          chip.appendChild(pb);
        }
        var x = button('lineup-lab__chip-x', '✕');
        x.setAttribute('aria-label', 'Remove ' + nameOf(slug));
        x.addEventListener('click', function () {
          selected = selected.filter(function (s) { return s !== slug; });
          renderTray(); renderResults();
        });
        chip.appendChild(x);
        tray.appendChild(chip);
      });
    }
    function renderResults() {
      var q = norm(search.value);
      results.textContent = '';
      var matches = COMEDIANS.filter(function (c) {
        return !q || norm(c.name).indexOf(q) >= 0 || norm(c.slug).indexOf(q) >= 0;
      });
      matches.slice(0, 80).forEach(function (c) {
        var li = el('li', 'lineup-lab__result');
        var on = selected.indexOf(c.slug) >= 0;
        var b = button('lineup-lab__result-btn' + (on ? ' is-on' : ''), c.name);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.addEventListener('click', function () {
          if (selected.indexOf(c.slug) >= 0) selected = selected.filter(function (s) { return s !== c.slug; });
          else selected.push(c.slug);
          renderTray(); renderResults();
        });
        li.appendChild(b);
        // The slug, in brackets, as a link to the comedian's page (new tab) - a SIBLING of the
        // toggle button (a link nested in a button is invalid and would hijack the select tap).
        if (c.url) {
          var slugLink = el('a', 'lineup-lab__result-slug', '(' + c.slug + ')');
          slugLink.href = c.url;
          slugLink.target = '_blank';
          slugLink.rel = 'noopener';
          slugLink.setAttribute('aria-label', 'Open ' + c.name + ' profile (' + c.slug + ')');
          li.appendChild(slugLink);
        }
        results.appendChild(li);
      });
      if (!matches.length) {
        var cand = guestCandidate();
        results.appendChild(el('li', 'lineup-lab__empty',
          cand ? ('No comedians match — tap + to add “' + cand + '” as a guest.') : 'No comedians match that search.'));
      }
    }
    // The typed text, if it's a valid NEW guest name: ≥3 chars, not an existing comedian,
    // and not already on the bill. Empty string means "don't offer the + button".
    function guestCandidate() {
      var raw = (search.value || '').replace(/[\s,]+/g, ' ').trim();
      if (raw.length < 3) return '';
      var q = norm(raw);
      for (var i = 0; i < COMEDIANS.length; i++) { if (norm(COMEDIANS[i].name) === q) return ''; }   // a real comedian - use the list
      for (var j = 0; j < selected.length; j++) { if (norm(nameOf(selected[j])) === q) return ''; }   // already added
      return raw;
    }
    function refreshAddGuest() {
      var cand = guestCandidate();
      addGuest.hidden = !cand;
      addGuest.setAttribute('aria-label', cand ? ('Add “' + cand + '” as a guest') : 'Add as guest');
    }
    function addGuestNow() {
      var cand = guestCandidate();
      if (!cand) return;
      selected.push(guestToken(cand));
      search.value = '';
      renderTray(); renderResults(); refreshAddGuest();
      try { search.focus(); } catch (e) { /* jsdom */ }
    }
    addGuest.addEventListener('click', addGuestNow);
    search.addEventListener('input', function () { renderResults(); refreshAddGuest(); });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && guestCandidate()) { e.preventDefault(); addGuestNow(); }
    });
    renderTray();
    renderResults();
    refreshAddGuest();

    var actions = el('div', 'lineup-lab__actions lineup-lab__actions--sticky');
    actions.appendChild(backLink('format'));
    var cont = el('button', 'btn-ticket', 'Continue to order');
    cont.type = 'button';
    cont.addEventListener('click', function () {
      if (!selected.length) return;
      // Resolve to CANONICAL slugs before comparing - a hand-built link may carry a host/
      // headliner in a different separator form (harryf.cks vs harryf-cks); compare like-for-like.
      function inSel(s) { return selected.indexOf(s) >= 0; }
      var split = state.type === 'split';
      var shape = shapeFor(state);
      var gap = state.gap != null ? state.gap : 1;
      var prevAll = resolveBill(split ? state.first.concat(state.second) : state.lineup);
      var returning = prevAll.length > 0;   // back from the order screen: somebody already made an order
      var hosts = resolveBill(state.host).filter(inSel);
      // A fresh bill: the show's regular host takes the host slot when exactly one of them is
      // on it (two regulars on one bill usually means one hosts and one does a spot: you say which).
      if (!returning && !hosts.length && show && show.hosts) {
        var regulars = resolveBill(show.hosts).filter(inSel);
        if (regulars.length === 1) hosts = regulars;
      }
      function isAct(s) { return hosts.indexOf(s) < 0; }
      var acts = selected.filter(isAct);
      var stars = resolveBill(state.headliner).filter(function (s) { return acts.indexOf(s) >= 0; });
      var halves;
      if (returning) {
        // Keep the order as it was and slot the new names in: nobody else moves.
        var firstSet = resolveBill(state.first);
        var kept = prevAll.filter(function (s) { return acts.indexOf(s) >= 0; });
        halves = split ? [kept.filter(function (s) { return firstSet.indexOf(s) >= 0; }), kept.filter(function (s) { return firstSet.indexOf(s) < 0; })] : [kept];
        acts.forEach(function (s) {
          if (kept.indexOf(s) >= 0) return;
          halves = placeAct(halves.map(function (h) { return h.map(function (t) { return actFor(t, stars, want); }); }), actFor(s, stars, want), shape, gap);
        });
      } else {
        // A fresh bill: propose the running order.
        var proposal = arrange(acts.map(function (s) { return actFor(s, stars, want); }), shape, split, gap);
        halves = proposal.halves;
        stars = proposal.stars;
      }
      // Hand-set times travel with the acts that are still on the bill; the rest are worked out again.
      var pin = [], mins = {};
      state.pin.forEach(function (k) {
        var key = timeKey(k);
        if (!key || pin.indexOf(key) >= 0 || !(HOST_KEYS.indexOf(key) >= 0 || acts.indexOf(key) >= 0)) return;
        Object.keys(state.mins).forEach(function (raw) { if (timeKey(raw) === key) { mins[key] = state.mins[raw]; } });
        if (mins[key] != null) pin.push(key);
      });
      var st = {
        show: state.show,
        type: split ? 'split' : 'flat',
        host: hosts,
        headliner: stars,
        lineup: split ? [] : halves[0],
        first: split ? halves[0] : [],
        second: split ? (halves[1] || []) : [],
        shape: shape,
        times: state.times,
        start: state.start, end: state.end, brk: state.brk, gap: state.gap,
        mins: mins, pin: pin,
        want1: acts.filter(function (s) { return want[s] === 1; }),
        want2: acts.filter(function (s) { return want[s] === 2; })
      };
      go(st, 'order');
    });
    actions.appendChild(cont);
    root.appendChild(actions);
  }

  // =========================================================================
  // Stage 4 - arrange the running order, assign host/headliner, share
  // =========================================================================
  function renderOrder() {
    root.appendChild(header(showLabel() + ' - set the running order.'));
    root.appendChild(stepper('order'));

    // Loud-not-silent: if a shared link references a comedian who's since been unpublished or
    // re-slugged, they're dropped (anti-spam) - but say so rather than quietly shrinking the bill.
    var requested = (state.type === 'split' ? state.first.concat(state.second) : state.lineup.slice());
    state.host.forEach(function (h) { if (requested.indexOf(h) < 0) requested.push(h); });
    state.headliner.forEach(function (h) { if (requested.indexOf(h) < 0) requested.push(h); });
    var dropped = requested.filter(function (s) { return !isGuest(s) && !findComedian(s); }).length;  // guests aren't "dropped"
    if (dropped > 0) {
      root.appendChild(el('p', 'lineup-lab__notice',
        '⚠️ ' + dropped + (dropped === 1 ? ' act in this link is' : ' acts in this link are') +
        ' no longer available and ' + (dropped === 1 ? 'was' : 'were') + ' left off.'));
    }

    // Build the working model from the URL.
    var order = [];
    if (state.type === 'split') {
      resolveBill(state.first).forEach(function (s) { order.push(s); });
      order.push(INTERVAL);
      resolveBill(state.second).forEach(function (s) { order.push(s); });
    } else {
      resolveBill(state.lineup).forEach(function (s) { order.push(s); });
    }
    var work = {
      type: state.type,
      hosts: resolveBill(state.host),             // 0+ hosts (co-hosts allowed)
      headliner: resolveBill(state.headliner),   // 0+ headliners (co-headliners allowed)
      order: order
    };
    // The hosts live in their own slot, never in the numbered order.
    if (work.hosts.length) work.order = work.order.filter(function (t) { return t === INTERVAL || !hasNorm(work.hosts, t); });

    // --- set times: the model ----------------------------------------------
    var win0 = defaultWindow(show && show.stage, show && (show.start || show.next), show && show.end);
    work.shape = shapeFor(state);
    work.times = state.times;
    work.start = state.start != null ? state.start : win0.start;
    work.end = state.end != null ? state.end : win0.end;
    work.brk = state.brk != null ? state.brk : win0.brk;
    work.gap = state.gap != null ? state.gap : win0.gap;
    work.want = {};
    resolveBill(state.want1).forEach(function (s) { work.want[s] = 1; });
    resolveBill(state.want2).forEach(function (s) { work.want[s] = 2; });
    var urlMins = {};
    Object.keys(state.mins).forEach(function (raw) { var k = timeKey(raw); if (k) urlMins[k] = state.mins[raw]; });
    work.pins = {};   // times set by hand: the solver never changes these
    state.pin.forEach(function (raw) { var k = timeKey(raw); if (k && urlMins[k] != null) work.pins[k] = urlMins[k]; });
    // A link that already names a time for everything is shown exactly as it is (the link is
    // the truth). The first edit hands the times that were not set by hand back to the solver.
    var frozen = urlMins;
    var fit = null;        // the current timeline, null while times are off
    var openKey = null;    // which time is open for editing
    var timesOpen = false; // the show-times panel
    var undo = null;       // the order before the last "Suggest order"
    function halvesNow() {
      var hs = [[]];
      work.order.forEach(function (t) { if (t === INTERVAL) hs.push([]); else hs[hs.length - 1].push(t); });
      var rest = [].concat.apply([], hs.slice(1));
      return work.type === 'split' ? [hs[0], rest] : [hs[0].concat(rest)];
    }
    function computeFit() {
      if (!work.times) { fit = null; return; }
      var halves = halvesNow(), pins = work.pins;
      var keys = HOST_KEYS.slice(0, halves.length).concat(halves[0], halves[1] || []);
      if (frozen) {
        if (keys.every(function (k) { return frozen[k] != null; })) { pins = {}; keys.forEach(function (k) { pins[k] = frozen[k]; }); }
        else frozen = null;
      }
      fit = fitTimes({
        shape: work.shape, start: work.start, end: work.end, brk: work.brk, gap: work.gap, pins: pins,
        halves: halves.map(function (h) { return h.map(function (t) { return actFor(t, work.headliner, work.want); }); })
      });
    }
    function fitRow(kind, key) {
      for (var i = 0; fit && i < fit.rows.length; i++) {
        var r = fit.rows[i];
        if (r.kind === kind && (kind === 'break' || (kind === 'host' ? r.key : r.id) === key)) return r;
      }
      return null;
    }
    // Who does the spot that opens a half. A double headliner has no MC: each opens for the other.
    function spotLabel(h) {
      if (work.hosts.length || work.shape !== 'double') return 'Host';
      var other = halvesNow()[1 - h] || [];
      var who = other.filter(function (t) { return hasNorm(work.headliner, t); });
      if (!who.length) who = other.slice(-1);
      return who.length ? who.map(function (t) { return firstName(nameOf(t)); }).join(' & ') + ' opens' : 'Opener';
    }

    var performers = work.order.filter(function (t) { return t !== INTERVAL; });
    if (!performers.length && !work.hosts.length) {
      root.appendChild(el('p', 'lineup-lab__empty', 'No acts yet - go back and add some comedians.'));
      var a0 = el('div', 'lineup-lab__actions');
      a0.appendChild(backLink('pick'));
      root.appendChild(a0);
      return;
    }

    function workToState() {
      var st = { show: state.show, type: work.type, host: work.hosts.slice(), headliner: [], lineup: [], first: [], second: [] };
      if (work.type === 'split') {
        var afterInterval = false;
        work.order.forEach(function (t) {
          if (t === INTERVAL) { afterInterval = true; return; }
          (afterInterval ? st.second : st.first).push(t);
        });
      } else {
        work.order.forEach(function (t) { if (t !== INTERVAL) st.lineup.push(t); });
      }
      // Only keep headliners who are actually on the running order (drop any since removed).
      var bill = st.lineup.concat(st.first, st.second);
      st.headliner = work.headliner.filter(function (s) { return hasNorm(bill, s); });
      st.shape = work.shape;
      st.times = work.times;
      st.want1 = bill.filter(function (s) { return work.want[s] === 1; });
      st.want2 = bill.filter(function (s) { return work.want[s] === 2; });
      if (work.times && fit) {
        st.start = work.start; st.end = work.end; st.brk = work.brk; st.gap = work.gap;
        st.mins = fit.mins;
        st.pin = Object.keys(work.pins).filter(function (k) { return fit.mins[k] != null; });
        st.fit = fit;                               // for the running-order text, never for a link
        st.spots = [spotLabel(0), spotLabel(1)];
      }
      return st;
    }

    var dynamic = el('div', 'lineup-lab__dynamic');
    root.appendChild(dynamic);
    // Flyer panel lives below the wizard; (re)filled on demand from the current lineup.
    var flyerWrap = el('div', 'lineup-lab__flyer-wrap');
    root.appendChild(flyerWrap);

    function runningNumber(idx) { var n = 0; for (var i = 0; i <= idx; i++) { if (work.order[i] !== INTERVAL) n++; } return n; }
    function move(idx, dir) {
      var j = idx + dir;
      if (j < 0 || j >= work.order.length) return;
      var tmp = work.order[idx]; work.order[idx] = work.order[j]; work.order[j] = tmp;
      rerender();
    }

    var dragFrom = null;
    function wireDrag(node, idx) {
      node.setAttribute('draggable', 'true');
      node.addEventListener('dragstart', function (e) {
        dragFrom = idx;
        if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(idx)); } catch (_) {} }
        node.classList.add('is-dragging');
      });
      node.addEventListener('dragend', function () { dragFrom = null; node.classList.remove('is-dragging'); });
      node.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'; });
      node.addEventListener('drop', function (e) {
        e.preventDefault();
        if (dragFrom === null || dragFrom === idx) return;
        var item = work.order.splice(dragFrom, 1)[0];
        work.order.splice(idx, 0, item);
        dragFrom = null;
        rerender();
      });
    }

    // Toggle an act in and out of the host slot. More than one host is fine (co-hosted
    // nights): setting a second host keeps the first. Unsetting puts that act back at the
    // top of the running order.
    function unsetHost(token) {
      work.hosts = dropNorm(work.hosts, token);
      work.order.unshift(token);
      rerender();
    }
    function setHost(token) {
      if (hasNorm(work.hosts, token)) { unsetHost(token); return; }
      work.order = work.order.filter(function (t) { return t === INTERVAL || norm(t) !== norm(token); });
      work.hosts = work.hosts.concat(token);
      work.headliner = dropNorm(work.headliner, token); // the MC isn't a headliner in the order
      rerender();
    }

    function buildRow(token, idx) {
      if (token === INTERVAL) {
        var iv = el('li', 'lineup-lab__row lineup-lab__interval');
        var ivMain = el('div', 'lineup-lab__row-main');
        ivMain.appendChild(el('span', 'lineup-lab__handle', '⠇'));
        var brkRow = fitRow('break');
        ivMain.appendChild(el('span', 'lineup-lab__interval-label', brkRow ? 'BREAK · ' + brkRow.min + ' min' : 'BREAK'));
        if (brkRow) ivMain.appendChild(el('span', 'lineup-lab__at', fmtClock(brkRow.at)));
        iv.appendChild(ivMain);
        var ic = el('div', 'lineup-lab__row-ctrls');
        var iu = button('lineup-lab__move', '↑'); iu.setAttribute('aria-label', 'Move break up'); iu.addEventListener('click', function () { move(idx, -1); });
        var idn = button('lineup-lab__move', '↓'); idn.setAttribute('aria-label', 'Move break down'); idn.addEventListener('click', function () { move(idx, 1); });
        ic.appendChild(iu); ic.appendChild(idn);
        iv.appendChild(ic);
        wireDrag(iv, idx);
        return iv;
      }
      var row = el('li', 'lineup-lab__row');
      row.setAttribute('data-slug', token);

      // Main line: drag handle + running number + the name (the name IS the profile link).
      var main = el('div', 'lineup-lab__row-main');
      main.appendChild(el('span', 'lineup-lab__handle', '⠇'));
      main.appendChild(el('span', 'lineup-lab__pos', String(runningNumber(idx))));
      var u = urlOf(token);
      var nm = el(u ? 'a' : 'span', 'lineup-lab__name', nameOf(token));
      if (u) { nm.href = u; nm.target = '_blank'; nm.rel = 'noopener'; nm.setAttribute('aria-label', 'Open ' + nameOf(token) + ' profile'); }
      if (hasNorm(work.headliner, token)) nm.appendChild(el('span', 'lineup-lab__star', ' ⭐'));
      main.appendChild(nm);
      // The half this act asked for; loud when the order puts them in the other one.
      var asked = work.want[token];
      if (asked && work.type === 'split') {
        var inHalf = work.order.indexOf(INTERVAL) >= 0 && work.order.indexOf(INTERVAL) < idx ? 2 : 1;
        main.appendChild(el('span', 'lineup-lab__want' + (inHalf !== asked ? ' is-miss' : ''), asked === 1 ? 'asked 1st' : 'asked 2nd'));
      }
      var actRow = fitRow('act', token);
      if (actRow) {
        main.appendChild(el('span', 'lineup-lab__at', fmtClock(actRow.at)));
        main.appendChild(timeChip(token, nameOf(token)));
      }
      row.appendChild(main);

      // Controls line: move up/down, host (🎤), headliner (⭐), remove (✕) - all compact icons.
      var ctr = el('div', 'lineup-lab__row-ctrls');
      var up = button('lineup-lab__move', '↑'); up.setAttribute('aria-label', 'Move up'); up.addEventListener('click', function () { move(idx, -1); });
      var dn = button('lineup-lab__move', '↓'); dn.setAttribute('aria-label', 'Move down'); dn.addEventListener('click', function () { move(idx, 1); });
      ctr.appendChild(up); ctr.appendChild(dn);
      var isHost = hasNorm(work.hosts, token);
      var hb = button('lineup-lab__tag lineup-lab__tag--icon' + (isHost ? ' is-on' : ''), '🎤');
      hb.setAttribute('aria-pressed', isHost ? 'true' : 'false');
      hb.setAttribute('aria-label', isHost ? 'Unset host' : 'Set as host');
      hb.title = 'Host (MC)';
      hb.addEventListener('click', function () { setHost(token); });
      ctr.appendChild(hb);
      var isHl = hasNorm(work.headliner, token);
      var hl = button('lineup-lab__tag lineup-lab__tag--icon' + (isHl ? ' is-on' : ''), '⭐');
      hl.setAttribute('aria-pressed', isHl ? 'true' : 'false');
      hl.setAttribute('aria-label', isHl ? 'Unset headliner' : 'Set as headliner');
      hl.title = 'Headliner';
      hl.addEventListener('click', function () {
        work.headliner = hasNorm(work.headliner, token) ? dropNorm(work.headliner, token) : work.headliner.concat(token);
        rerender();
      });
      ctr.appendChild(hl);
      var rm = button('lineup-lab__tag lineup-lab__tag--icon lineup-lab__tag--rm', '✕');
      rm.setAttribute('aria-label', 'Remove ' + nameOf(token));
      rm.title = 'Remove';
      rm.addEventListener('click', function () {
        work.headliner = dropNorm(work.headliner, token);
        work.order.splice(idx, 1);
        rerender();
      });
      ctr.appendChild(rm);
      row.appendChild(ctr);
      if (actRow && openKey === token) row.appendChild(timeEditor(token, false));
      wireDrag(row, idx);
      return row;
    }

    // The minutes of one act or host spot: a single chip per row. Tapping it opens the
    // editor under the row, so the row itself stays as light as it was.
    function timeChip(key, who) {
      var m = fit.mins[key], pinned = work.pins[key] != null;
      var b = button('lineup-lab__time' + (pinned ? ' is-pinned' : '') + (openKey === key ? ' is-open' : ''), m + ' min');
      b.setAttribute('data-time', key);
      b.setAttribute('aria-expanded', openKey === key ? 'true' : 'false');
      b.setAttribute('aria-label', who + ': ' + m + ' minutes' + (pinned ? ', set by hand' : '') + '. Tap to change.');
      b.title = pinned ? 'Set by hand' : 'Worked out for you: tap to change';
      b.addEventListener('click', function () { openKey = openKey === key ? null : key; draw(); });
      return b;
    }
    function timeEditor(key, isHost) {
      var box = el('div', 'lineup-lab__timebox');
      box.setAttribute('data-timebox', key);
      var cur = fit.mins[key];
      function set(v) { work.pins[key] = Math.max(0, Math.min(180, v)); rerender(); }
      function tb(label, aria, on, fn) {
        var b = button('lineup-lab__timebtn' + (on ? ' is-on' : ''), label);
        b.setAttribute('aria-label', aria);
        b.addEventListener('click', fn);
        box.appendChild(b);
        return b;
      }
      tb('−', 'One minute less', false, function () { set(cur - 1); });
      (isHost ? [5, 8, 10, 12, 15] : [3, 5, 7, 10, 15, 20, 30]).forEach(function (p) {
        tb(String(p), p + ' minutes', cur === p, function () { set(p); });
      });
      tb('+', 'One minute more', false, function () { set(cur + 1); });
      if (work.pins[key] != null) {
        tb('Auto', 'Let the tool work this time out again', false, function () { delete work.pins[key]; rerender(); })
          .className += ' lineup-lab__timebtn--auto';
      }
      return box;
    }
    // The spot that opens a half (the host, or the other headliner on a double bill).
    function buildSpotRow(h) {
      var key = HOST_KEYS[h], r = fitRow('host', key);
      if (!r) return null;
      var li = el('li', 'lineup-lab__row lineup-lab__spot');
      li.setAttribute('data-spot', key);
      var main = el('div', 'lineup-lab__row-main');
      main.appendChild(el('span', 'lineup-lab__handle lineup-lab__handle--fixed', '🎤'));
      var label = spotLabel(h);
      if (label === 'Host') label = work.hosts.length ? work.hosts.map(nameOf).join(' & ') + ' (host)' : 'Host spot';
      main.appendChild(el('span', 'lineup-lab__name lineup-lab__name--spot', label));
      main.appendChild(el('span', 'lineup-lab__at', fmtClock(r.at)));
      main.appendChild(timeChip(key, label));
      li.appendChild(main);
      if (openKey === key) li.appendChild(timeEditor(key, true));
      return li;
    }

    // Start, end, break and the show shape: one quiet line that opens into a small form.
    function buildTimesBar() {
      var wrap = el('div', 'lineup-lab__timesbar');
      if (!work.times) {
        var on = button('lineup-lab__linkbtn', '⏱ Add set times');
        on.addEventListener('click', function () { work.times = true; rerender(); });
        wrap.appendChild(on);
        return wrap;
      }
      var det = el('details', 'lineup-lab__times');
      det.open = timesOpen;
      det.addEventListener('toggle', function () { timesOpen = det.open; });
      det.appendChild(el('summary', 'lineup-lab__times-sum',
        '⏱ ' + fmtClock(work.start) + ' to ' + fmtClock(work.end) + (work.type === 'split' ? ' · break ' + work.brk + ' min' : '') + ' · ' + shapeDef(work.shape).label));
      var grid = el('div', 'lineup-lab__times-grid');
      function field(label, input, name) {
        var l = el('label', 'lineup-lab__field');
        l.appendChild(el('span', 'lineup-lab__field-label', label));
        input.className = 'lineup-lab__input';
        input.setAttribute('data-field', name);
        l.appendChild(input);
        grid.appendChild(l);
      }
      var sel = el('select');
      shapeNames().forEach(function (n) {
        var o = el('option', '', shapeDef(n).label);
        o.value = n; o.selected = n === work.shape;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () { if (shapeDef(sel.value)) { work.shape = sel.value; rerender(); } });
      field('Kind of show', sel, 'shape');
      function timeInput(prop, label) {
        var i = el('input'); i.type = 'time'; i.value = fmtClock(work[prop]);
        i.addEventListener('change', function () { var v = parseHHMM(i.value); if (v != null) { work[prop] = v; rerender(); } });
        field(label, i, prop);
      }
      function numInput(prop, label, max) {
        var i = el('input'); i.type = 'number'; i.min = '0'; i.max = String(max); i.step = '1'; i.inputMode = 'numeric'; i.value = String(work[prop]);
        i.addEventListener('change', function () { var v = parseFloat(i.value); if (isFinite(v) && v >= 0 && v <= max) { work[prop] = v; rerender(); } });
        field(label, i, prop);
      }
      timeInput('start', 'Host on stage at');
      timeInput('end', 'Show ends at');
      numInput('brk', 'Break (min)', 60);
      numInput('gap', 'Changeover (min)', 10);   // counted once after every act: the host's link
      det.appendChild(grid);
      var off = button('lineup-lab__linkbtn', 'Hide set times');
      off.addEventListener('click', function () { work.times = false; openKey = null; rerender(); });
      det.appendChild(off);
      wrap.appendChild(det);
      return wrap;
    }
    // Does it fit? One line, green or red, above and below the list.
    function buildFitLine() {
      var end = fmtClock(fit.endAt), text;
      if (fit.over > 0) text = '⚠️ Ends about ' + end + ': ' + fit.over + ' min over. Shorten a set, drop a spot or move the end.';
      else if (fit.over === 0) text = '✓ Ends ' + end + ', right on time.';
      else text = '✓ Ends about ' + end + ', ' + (-fit.over) + ' min to spare.';
      if (fit.squeezed) text += ' ' + fit.squeezed + (fit.squeezed === 1 ? ' set is' : ' sets are') + ' shorter than usual to fit.';
      var p = el('p', 'lineup-lab__fit ' + (fit.over > 0 ? 'is-over' : 'is-ok'), text);
      p.setAttribute('role', 'status');
      return p;
    }
    function buildTools() {
      var row = el('div', 'lineup-lab__tools');
      var sug = button('lineup-lab__linkbtn', '🪄 Suggest order');
      sug.title = 'Arrange the acts the way this kind of show usually runs';
      sug.addEventListener('click', function () {
        var before = { order: work.order.slice(), headliner: work.headliner.slice() };
        var acts = work.order.filter(function (t) { return t !== INTERVAL; }).map(function (t) { return actFor(t, work.headliner, work.want); });
        var p = arrange(acts, work.shape, work.type === 'split', work.gap);
        work.order = work.type === 'split' ? p.halves[0].concat([INTERVAL], p.halves[1] || []) : p.halves[0].slice();
        work.headliner = p.stars;
        rerender();
        undo = before;
        draw();
      });
      row.appendChild(sug);
      if (undo) {
        var un = button('lineup-lab__linkbtn', '↩ Undo');
        un.addEventListener('click', function () { work.order = undo.order; work.headliner = undo.headliner; rerender(); });
        row.appendChild(un);
      }
      if (fit && Object.keys(work.pins).length) {
        var auto = button('lineup-lab__linkbtn', '↺ All times to auto');
        auto.addEventListener('click', function () { work.pins = {}; rerender(); });
        row.appendChild(auto);
      }
      return row;
    }

    function buildFormatToggle() {
      var wrap = el('div', 'lineup-lab__fmt-toggle');
      [['flat', 'Straight through'], ['split', 'Two halves']].forEach(function (p) {
        var b = button('lineup-lab__fmt-btn' + (work.type === p[0] ? ' is-on' : ''), p[1]);
        b.setAttribute('aria-pressed', work.type === p[0] ? 'true' : 'false');
        b.addEventListener('click', function () {
          if (work.type === p[0]) return;
          if (p[0] === 'split') {
            // Need at least two acts to make two halves worth having.
            if (work.order.filter(function (x) { return x !== INTERVAL; }).length < 2) return;
            if (work.order.indexOf(INTERVAL) < 0) {
              var mid = Math.ceil(work.order.length / 2);
              work.order.splice(mid, 0, INTERVAL);
            }
            work.type = 'split';
          } else {
            work.order = work.order.filter(function (x) { return x !== INTERVAL; });
            work.type = 'flat';
          }
          rerender();
        });
        wrap.appendChild(b);
      });
      return wrap;
    }

    function buildHostSlot() {
      var slot = el('div', 'lineup-lab__hostslot');
      slot.appendChild(el('span', 'lineup-lab__hostslot-label', work.hosts.length > 1 ? 'Hosts' : 'Host'));
      if (work.hosts.length) {
        work.hosts.forEach(function (h) {
          var pill = el('span', 'lineup-lab__hostpill', nameOf(h));
          var rm = button('lineup-lab__chip-x', '✕');
          rm.setAttribute('aria-label', 'Remove host ' + nameOf(h));
          rm.addEventListener('click', function () { unsetHost(h); });
          pill.appendChild(rm);
          slot.appendChild(pill);
        });
      } else {
        slot.appendChild(el('span', 'lineup-lab__hostslot-empty', 'No host - tap “Host” on an act to set one. Tap it on a second act for co-hosts.'));
      }
      return slot;
    }

    function buildList() {
      var ul = el('ul', 'lineup-lab__rows');
      ul.setAttribute('role', 'list');
      var hasActs = work.order.filter(function (t) { return t !== INTERVAL; }).length;
      if (!hasActs) { ul.appendChild(el('li', 'lineup-lab__empty', 'No acts in the order yet.')); return ul; }
      var spot1 = fit && buildSpotRow(0);
      if (spot1) ul.appendChild(spot1);
      work.order.forEach(function (token, idx) {
        ul.appendChild(buildRow(token, idx));
        var spot2 = fit && token === INTERVAL && work.type === 'split' && buildSpotRow(1);
        if (spot2) ul.appendChild(spot2);
      });
      return ul;
    }

    // The share section is rebuilt on every edit so the link previews stay current.
    var outputs = el('div', 'lineup-lab__outputs');
    function buildOutputs() {
      outputs.textContent = '';
      outputs.appendChild(el('h2', 'lineup-lab__outputs-title', 'Share the lineup'));
      function addCopy(label, hint, getter, opts) {
        opts = opts || {};
        var rowEl = el('div', 'lineup-lab__copy-row' + (opts.primary ? ' lineup-lab__copy-row--primary' : '') + (opts.quiet ? ' lineup-lab__copy-row--quiet' : ''));
        var b = el('button', 'lineup-lab__copy' + (opts.primary ? ' lineup-lab__copy--primary' : '') + (opts.quiet ? ' lineup-lab__copy--quiet' : ''), label);
        b.type = 'button';
        var status = el('span', 'lineup-lab__copy-status', '');
        b.addEventListener('click', function () {
          var text = getter();
          if (!text) { status.textContent = opts.empty || 'Nothing to copy.'; return; }
          status.textContent = '…'; copy(text, status);
        });
        var headRow = el('div', 'lineup-lab__copy-head');
        headRow.appendChild(b);
        headRow.appendChild(status);
        rowEl.appendChild(headRow);
        if (hint) rowEl.appendChild(el('span', 'lineup-lab__copy-hint', hint));
        if (opts.preview) {
          var url = getter();
          var a = el('a', 'lineup-lab__preview', url);
          a.href = url; a.target = '_blank'; a.rel = 'noopener';
          rowEl.appendChild(a);
        }
        outputs.appendChild(rowEl);
      }
      // Running order is what organizers reach for most - make it the loud, full-width one.
      addCopy('💬 Copy running order', 'Plain text - paste straight into WhatsApp.', function () { return plainText(workToState()); }, { primary: true });
      // Instagram handles of everyone on the bill, always available here (and again under the flyer).
      addCopy('＠ Copy Insta handles', 'One @handle per line, the venue and @' + IYF_IG + ' included - paste into your story or post to tag everyone. ' + IG_PASTE_HINT, function () { return flyerHandlesText(workToState()); }, { quiet: true, empty: 'No Instagram handles on this lineup.' });
      addCopy('🎟️ Copy direct ticket link', 'Straight to the tickets on Eventfrog, for anyone ready to buy.', function () { return absTicket(workToState()); }, { preview: true, empty: 'Pick a show first.' });
      addCopy('📣 Copy promo link', 'For posting the show - features the headliner.', function () { return absPromo(workToState(), false); }, { preview: true });
      addCopy('🙏 Copy thank-you link', 'For after the show.', function () { return absPromo(workToState(), true); }, { preview: true });
      if (fit) addCopy('⏱ Copy Stage Timer link', 'Paste it into the Stage Timer on the tablet (host page, Setup): the lineup, the order and the minutes load in one go.', function () { return absLab(workToState()); }, { quiet: true });
      addCopy('🔖 Save lineup for later', 'Re-open this tool with everything as it is now - keep tweaking, or hand to a co-organizer.', function () { return absLab(workToState()); }, { quiet: true, preview: true });

      // Flyer launcher - builds a downloadable share image from the current lineup.
      var flyerRow = el('div', 'lineup-lab__copy-row lineup-lab__copy-row--primary');
      var fb = el('button', 'lineup-lab__copy lineup-lab__copy--primary', '🎨 Make a share image');
      fb.type = 'button';
      fb.addEventListener('click', function () {
        openFlyer(flyerWrap, workToState());
        try { flyerWrap.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* jsdom */ }
      });
      var fhead = el('div', 'lineup-lab__copy-head');
      fhead.appendChild(fb);
      flyerRow.appendChild(fhead);
      flyerRow.appendChild(el('span', 'lineup-lab__copy-hint', 'An Instagram-ready flyer with the comedians’ faces — post or story.'));
      outputs.appendChild(flyerRow);
    }

    // rerender() is for a change to the lineup (the solver takes the unpinned times back);
    // draw() only repaints (opening a time, the first paint of a saved link).
    function rerender() {
      frozen = null;
      undo = null;
      draw();
    }
    function draw() {
      computeFit();
      if (!fit) openKey = null;
      dynamic.textContent = '';
      flyerWrap.textContent = ''; // dismiss any open flyer so a stale image can't be downloaded after an edit
      dynamic.appendChild(buildFormatToggle());
      dynamic.appendChild(buildTimesBar());
      dynamic.appendChild(buildHostSlot());
      var legend = el('p', 'lineup-lab__legend');
      legend.appendChild(el('span', 'lineup-lab__legend-item', '🎤 = Host (the MC; more than one is fine)'));
      legend.appendChild(el('span', 'lineup-lab__legend-item', '⭐ = Headliner (you can star more than one)'));
      if (fit) legend.appendChild(el('span', 'lineup-lab__legend-item', '⏱ Tap a time to change it'));
      dynamic.appendChild(legend);
      dynamic.appendChild(buildTools());
      if (fit) dynamic.appendChild(buildFitLine());
      dynamic.appendChild(buildList());
      if (fit && work.order.length > 5) dynamic.appendChild(buildFitLine());   // a long list: say it again at the bottom
      var updateRow = el('div', 'lineup-lab__actions');
      // Back must preserve in-progress edits (host/headliner/removals) just like Update does.
      var back = button('lineup-lab__back', '← Back');
      back.addEventListener('click', function () { go(workToState(), 'pick'); });
      updateRow.appendChild(back);
      var update = el('button', 'btn-ticket', 'Update lineup');
      update.type = 'button';
      update.addEventListener('click', function () { go(workToState(), 'order'); });
      updateRow.appendChild(update);
      dynamic.appendChild(updateRow);
      buildOutputs();
      dynamic.appendChild(outputs);
    }
    draw();
  }

  // =========================================================================
  // Flyer Maker - client-side share-image generator (Instagram post + story)
  //
  // Draws an on-brand show flyer onto a <canvas> from the assembled lineup and
  // downloads it as a PNG. Everything is same-origin (show feature image, the IYF
  // logo, comedian photos) so the canvas never taints and toBlob() succeeds. Pure
  // layout helpers (dayLabel / faceScale / flyerSpec) are hoisted above and unit
  // tested; the drawing/DOM code below only runs in the browser (after the test seam).
  // =========================================================================

  // Day-of-week code (THU) when the show is within the coming 7 days, else the date
  // (2 OCT). nowMs is injected for testability. '' for an unparseable/missing date.
  // Reuses the WD/MO arrays declared before the test-export seam (so it works under
  // `bun test`, where the IIFE returns before any var below the seam is assigned).
  function dayLabel(iso, nowMs) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var nd = new Date((typeof nowMs === 'number') ? nowMs : Date.now());
    // Difference in *calendar days* (local) - a raw ms delta would misclassify a show
    // happening tonight as past (midnight already gone) and drop its weekday badge.
    var a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var b = new Date(nd.getFullYear(), nd.getMonth(), nd.getDate()).getTime();
    var days = Math.round((a - b) / 86400000);
    if (days >= 0 && days <= 7) return WD[d.getDay()].toUpperCase();
    return d.getDate() + ' ' + MO[d.getMonth()].toUpperCase();
  }

  // Date label shown on the flyer, by format:
  //   post  -> permanent (archived), so the full date as history: "THU 4 JUN"
  //   story -> ephemeral (vanishes in 24h), so just the upcoming day of week: "THU"
  function flyerDate(iso, format, nowMs) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    if (format === 'post') {
      return WD[d.getDay()].toUpperCase() + ' ' + d.getDate() + ' ' + MO[d.getMonth()].toUpperCase();
    }
    return WD[d.getDay()].toUpperCase();
  }

  // Polaroid size multiplier by comedian priority - all stay clearly visible.
  function faceScale(priority) {
    switch (norm(priority)) {
      case 'high': return 1.0;
      case 'low': return 0.70;
      case 'medium': return 0.82;
      default: return 0.82;
    }
  }

  // Canvas spec per Instagram format. Post = 1080x1350 (4:5). Story = 1080x1920 (9:16).
  //
  // REQUIREMENT - Instagram key-content area (keyTop / keyBottom / keySide). Essential
  // content (title, faces, date, venue, logo) must sit inside it; new styles position
  // against these fields:
  //   story: y 250..1580 (1080 x 1330). Top ~250px = progress bar, profile name, close
  //          button. Bottom ~340px = reply bar, "Send message", sticker and link tap
  //          areas. Sides ~60px: some devices crop slightly and stickers or link
  //          buttons sit near the edges.
  //   post:  the central 1080 x 1080 (y 135..1215) is fully safe; the outer ~135px top
  //          and bottom are fine in the feed but may be trimmed elsewhere (grid, shares,
  //          other placements). Keep ~50px side margins so nothing sits on the frame edge.
  //
  // safeTop / safeBottom are the LEGACY insets the classic (polaroid) and the older
  // alternate painters were tuned against (story 250 / 320, post 70 / 70). They stay as
  // they are so those layouts do not move; they are not the requirement above.
  function flyerSpec(format) {
    if (format === 'story') return { w: 1080, h: 1920, safeTop: 250, safeBottom: 320, keyTop: 250, keyBottom: 340, keySide: 60, format: 'story' };
    return { w: 1080, h: 1350, safeTop: 70, safeBottom: 70, keyTop: 135, keyBottom: 135, keySide: 50, format: 'post' };
  }

  // --- canvas primitives -----------------------------------------------------
  function assetURL(p) {
    if (!p) return '';
    if (/^https?:/i.test(p) || /^data:/i.test(p)) return p;
    return p.charAt(0) === '/' ? p : '/' + p;
  }
  function loadImg(src) {
    return new Promise(function (res) {
      if (!src) { res(null); return; }
      var im = new Image();
      var done = false;
      function settle(v) { if (!done) { done = true; clearTimeout(timer); res(v); } }
      var timer = setTimeout(function () { settle(null); }, 6000); // never hang the render on a stuck image
      im.onload = function () { settle(im); };
      im.onerror = function () { settle(null); };
      // Same-origin assets keep the canvas untainted (the catalog paths are all root-relative,
      // so this is the normal path). If a path is ever an absolute off-origin URL, request CORS:
      // with CORS headers it stays exportable; without them it errors out to a placeholder -
      // either way it can never silently taint the canvas and break the PNG download.
      try { if (/^https?:/i.test(src) && src.indexOf(location.origin) !== 0) im.crossOrigin = 'anonymous'; } catch (e) { /* no location */ }
      im.src = src;
    });
  }
  // Cover-crop img into the box. fx, fy (0 to 1) name the point of the photo to keep in frame
  // (a face, for the ad cards); without them the crop is centred, as before.
  function drawCover(ctx, img, x, y, w, h, fx, fy) {
    var ir = img.width / img.height, rr = w / h, sw, sh, sx, sy;
    var px = typeof fx === 'number' ? Math.min(1, Math.max(0, fx)) : 0.5, py = typeof fy === 'number' ? Math.min(1, Math.max(0, fy)) : 0.5;
    if (ir > rr) { sh = img.height; sw = sh * rr; sx = (img.width - sw) * px; sy = 0; }
    else { sw = img.width; sh = sw / rr; sx = 0; sy = (img.height - sh) * py; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  // Caption name under a face: the whole name when it is short enough to always fit (8
  // characters or fewer, so "Dr Val" stays "Dr Val"), otherwise the first word. Pure; exported.
  // The host list of a state object. The URL and the maker carry a list, but drawFlyer is a
  // public window API (script/meta-lineup-ad.ts calls it) and older callers hand over one slug
  // as a string, so a string is split like the URL param would be.
  function hostsOf(st) {
    var h = st && st.host;
    if (Array.isArray(h)) return h;
    return String(h || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  }
  // "Host: A", "Hosts: A & B", "Hosts: A, B & C" - the running-order text line for the MCs.
  function hostLine(names) {
    var n = names.length;
    if (!n) return '';
    if (n === 1) return 'Host: ' + names[0];
    return 'Hosts: ' + names.slice(0, -1).join(', ') + ' & ' + names[n - 1];
  }
  function firstName(name) {
    var full = String(name || '').trim();
    if (full.length <= 8) return full;
    return full.split(/\s+/)[0] || full;
  }
  function fitFont(ctx, text, maxW, startPx, minPx, weight, family) {
    var px = startPx;
    while (px > minPx) {
      ctx.font = (weight ? weight + ' ' : '') + px + 'px ' + family;
      if (ctx.measureText(text).width <= maxW) return px;
      px -= 2;
    }
    ctx.font = (weight ? weight + ' ' : '') + minPx + 'px ' + family;
    return minPx;
  }
  function wrapWords(ctx, text, maxW) {
    var words = (text || '').split(/\s+/), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(t).width <= maxW || !cur) cur = t;
      else { lines.push(cur); cur = words[i]; }
    }
    if (cur) lines.push(cur);
    return lines;
  }
  function fitTitle(ctx, text, maxW, startPx, minPx, maxLines, family) {
    var px = startPx;
    while (px >= minPx) {
      ctx.font = '400 ' + px + 'px ' + family;
      var lines = wrapWords(ctx, text, maxW);
      if (lines.length <= maxLines) return { px: px, lines: lines };
      px -= 4;
    }
    ctx.font = '400 ' + minPx + 'px ' + family;
    return { px: minPx, lines: wrapWords(ctx, text, maxW).slice(0, maxLines) };
  }

  var FONT_DISPLAY = '"Anton", Impact, sans-serif';
  var FONT_ACCENT = '"Permanent Marker", cursive';
  var FONT_BODY = '"Inter", system-ui, sans-serif';
  var TILTS = [-4, 3, -3, 4, -2, 2];

  // Reorder a priority-sorted array so arr[0] (highest) lands dead-centre and later
  // (lower-priority) items fan out alternately to the edges: [E.. M.. C ..M ..E].
  function centerOut(arr) {
    var n = arr.length, res = new Array(n), center = Math.floor((n - 1) / 2);
    var idx = center, sign = 1, dist = 1;
    for (var i = 0; i < n; i++) {
      res[idx] = arr[i];
      idx = center + sign * dist;
      if (sign > 0) sign = -1; else { sign = 1; dist++; }
    }
    return res;
  }

  var _fontsP = null;
  function loadBrandFonts() {
    if (_fontsP) return _fontsP;
    _fontsP = new Promise(function (resolve) {
      try {
        if (!document.getElementById('iyf-flyer-fonts')) {
          var l = document.createElement('link');
          l.id = 'iyf-flyer-fonts';
          l.rel = 'stylesheet';
          l.href = 'https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@400;500;600;700&family=Permanent+Marker&display=swap';
          document.head.appendChild(l);
        }
        var faces = ['400 64px "Anton"', '64px "Permanent Marker"', '700 48px "Inter"', '500 40px "Inter"', '400 40px "Inter"'];   // 400 too: the station board measures regular text before it draws
        if (document.fonts && document.fonts.load) {
          Promise.all(faces.map(function (f) { return document.fonts.load(f).catch(function () {}); }))
            .then(function () { return document.fonts.ready; }).then(resolve, resolve);
        } else resolve();
      } catch (e) { resolve(); }
    });
    return _fontsP;
  }

  // --- flyer pieces ----------------------------------------------------------
  function drawPolaroid(ctx, img, cx, topY, w, tilt, name, star) {
    var frame = Math.round(w * 0.06);
    var photo = w - frame * 2;
    var capH = Math.round(w * 0.22);
    var h = frame + photo + capH;
    ctx.save();
    ctx.translate(cx, topY + h / 2);
    ctx.rotate(tilt * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#FFF8EE';
    roundRect(ctx, -w / 2, -h / 2, w, h, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    var px = -w / 2 + frame, py = -h / 2 + frame;
    if (img) {
      ctx.save();
      roundRect(ctx, px, py, photo, photo, 4);
      ctx.clip();
      drawCover(ctx, img, px, py, photo, photo);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0F0F10';
      ctx.fillRect(px, py, photo, photo);
      ctx.fillStyle = '#FFD54F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((name || '?').charAt(0).toUpperCase(), px + photo / 2, py + photo / 2 + 4);
    }
    if (star) {
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.arc(px + photo - 6, py + 6, Math.max(20, photo * 0.13), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFD54F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.16) + 'px ' + FONT_DISPLAY;
      ctx.fillText('★', px + photo - 6, py + 6 + 2);
    }
    var cap = firstName(name).toUpperCase();
    ctx.fillStyle = '#0F0F10';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    fitFont(ctx, cap, photo, Math.round(capH * 0.62), 18, '', FONT_ACCENT);
    ctx.fillText(cap, 0, -h / 2 + frame + photo + capH / 2);
    ctx.restore();
    return h;
  }

  function drawHost(ctx, img, cx, cy, r, name) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = '#E53935';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    if (img) drawCover(ctx, img, cx - r, cy - r, 2 * r, 2 * r);
    else {
      ctx.fillStyle = '#0F0F10';
      ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      ctx.fillStyle = '#FFD54F';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(r) + 'px ' + FONT_DISPLAY;
      ctx.fillText((name || '?').charAt(0).toUpperCase(), cx, cy + 4);
    }
    ctx.restore();
    // HOST pill straddling the bottom of the ring
    var pillH = Math.max(46, r * 0.42), pillW = r * 1.5, pillY = cy + r - pillH * 0.35;
    roundRect(ctx, cx - pillW / 2, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#0F0F10';
    ctx.fill();
    ctx.fillStyle = '#FFD54F';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(pillH * 0.5) + 'px ' + FONT_BODY;
    ctx.fillText('H O S T', cx, pillY + pillH / 2 + 1);
    // name under the pill - smaller + snug so the lineup grid can sit right below it.
    var hostCap = firstName(name).toUpperCase();
    ctx.fillStyle = '#FFF8EE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var nameY = pillY + pillH + 28;
    var nameSize = fitFont(ctx, hostCap, pillW * 1.7, 40, 20, '', FONT_ACCENT);
    ctx.fillText(hostCap, cx, nameY);
    ctx.restore();
    return nameY + nameSize * 0.5; // bottom edge of the whole host block (ring + pill + name)
  }

  // Lay the hosts' rings on one row centred on cx. One host draws exactly where it always did;
  // co-hosts sit side by side, and the ring shrinks when the row would not fit maxW. drawOne
  // paints one host at (hx, hcy) with radius hr and returns the bottom edge of what it drew.
  function drawHostRow(ctx, hosts, cx, topY, r, maxW, drawOne) {
    var n = hosts.length;
    var gap = Math.round(r * 0.6), outer = r + 9;
    var total = n * 2 * outer + (n - 1) * gap;
    if (total > maxW) {
      var k = maxW / total;
      r = Math.round(r * k); gap = Math.round(gap * k); outer = r + 9;
      total = n * 2 * outer + (n - 1) * gap;
    }
    var x = cx - total / 2 + outer, bottom = topY;
    hosts.forEach(function (h) {
      bottom = Math.max(bottom, drawOne(ctx, h, x, topY + r, r));
      x += 2 * outer + gap;
    });
    return bottom;
  }
  // The hosts as grid prints for the painters that keep the host inside the face grid.
  function hostPrints(m) {
    return m.hosts.map(function (h) { return { slug: h.slug, name: h.name, img: h.img, priority: 'high', isHost: true }; });
  }

  // --- compositor ------------------------------------------------------------
  function paintFlyer(ctx, spec, m) {
    var W = spec.w, H = spec.h, top = spec.safeTop, bottom = spec.safeBottom, pad = 64;
    var cx = W / 2;

    // 1. background, cover-fit (fallback to brand blue)
    if (m.bg) drawCover(ctx, m.bg, 0, 0, W, H);
    else { ctx.fillStyle = '#10204a'; ctx.fillRect(0, 0, W, H); }

    // 2. brand overlays: blue wash for cohesion + bottom ink scrim for legibility
    var blue = ctx.createLinearGradient(0, 0, 0, H);
    blue.addColorStop(0, 'rgba(12,28,72,0.34)');
    blue.addColorStop(0.45, 'rgba(12,24,60,0.12)');
    blue.addColorStop(1, 'rgba(8,12,28,0.30)');
    ctx.fillStyle = blue;
    ctx.fillRect(0, 0, W, H);

    // title baseline anchored above the safe bottom
    var metaBaseY = H - bottom - 30;
    var nameMaxW = W - pad * 2;
    var ttl = fitTitle(ctx, (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase(),
      nameMaxW, spec.format === 'story' ? 150 : 138, 64, 3, FONT_DISPLAY);
    var lineH = ttl.px * 1.02;
    var nameBlockH = ttl.lines.length * lineH;
    var nameBottomY = metaBaseY - 92;
    var nameTopY = nameBottomY - nameBlockH;

    // scrim behind name + meta
    var scrimTop = nameTopY - 70;
    var scrim = ctx.createLinearGradient(0, scrimTop, 0, H);
    scrim.addColorStop(0, 'rgba(15,15,16,0)');
    scrim.addColorStop(0.4, 'rgba(15,15,16,0.55)');
    scrim.addColorStop(1, 'rgba(15,15,16,0.9)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, scrimTop, W, H - scrimTop);

    // 3. logo (top, centered, inside safe top)
    var logoH = spec.format === 'story' ? 150 : 132;
    var logoY = top + (spec.format === 'story' ? 14 : 30);
    if (m.logo) {
      var lw = logoH * (m.logo.width / m.logo.height);
      ctx.drawImage(m.logo, cx - lw / 2, logoY, lw, logoH);
    }
    ctx.fillStyle = '#FFD54F';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '34px ' + FONT_ACCENT;
    ctx.fillText('English stand-up comedy', cx, logoY + logoH + 42);
    var headerBottom = logoY + logoH + 70;

    // 4. faces zone (between header and the title block)
    var facesTop = headerBottom + 20;
    var facesBottom = nameTopY - 40;
    var bill = m.bill;            // EVERY performer on the bill - no cap
    var crowded = bill.length > 6;
    // When guests are on the bill, reserve a strip at the bottom of the faces band for the
    // "… and friends" line so the grid lays out ABOVE it and the text can never overlap a photo.
    var friendsH = m.hasGuests ? 78 : 0;
    // Smaller host ring (frees vertical room for bigger polaroids + the friends line); shrink
    // further when crowded. Its TOP stays put so the grid still starts below the host name.
    var hostR = Math.round((spec.format === 'story' ? 138 : 124) * (crowded ? 0.82 : 1));
    var rowTop;
    if (m.hosts.length) {
      // ring top stays at facesTop + 10; co-hosts sit side by side on one row
      var hostBottom = drawHostRow(ctx, m.hosts, cx, facesTop + 10, hostR, W - pad * 2, function (ctx, h, hx, hcy, hr) {
        return drawHost(ctx, h.img, hx, hcy, hr, h.name);
      });
      rowTop = hostBottom + (crowded ? 22 : 40);          // grid starts clear of the host name
    } else {
      rowTop = facesTop + 20;
    }
    // Priority-centred grid: highest priority sits central (upper rows, nearest the host),
    // lower priority fans out to the edges. The grid scales to fit so ALL acts are shown.
    var facesUsedBottom = rowTop;   // bottom edge of the drawn faces (for the "… and friends" line)
    if (bill.length) {
      var RANK = { high: 0, medium: 1, low: 2 };
      var sorted = bill.slice().sort(function (a, b) {
        var ra = RANK[norm(a.priority)]; if (ra == null) ra = 1;
        var rb = RANK[norm(b.priority)]; if (rb == null) rb = 1;
        return ra - rb;
      });
      var n = sorted.length;
      var bandW = W - pad * 2;
      var bandH = facesBottom - rowTop - friendsH;   // leave the reserved friends strip clear
      var gap = 16;
      var hardCap = Math.round((spec.format === 'story' ? 230 : 205) * 1.2);  // ~1.2x bigger faces
      // Pick the column count that makes the polaroids as LARGE as possible while the whole
      // grid still fits the band both ways - so every act shows at the biggest readable size.
      var cols = 1, rows = n, baseW = 0;
      for (var c = 1; c <= n; c++) {
        var rws = Math.ceil(n / c);
        var bw = (bandW - gap * (c - 1)) / c;                // width-limited size
        var bh = (bandH - gap * (rws - 1)) / (rws * 1.30);   // height-limited size
        var cand = Math.min(bw, bh, hardCap);
        if (cand > baseW) { baseW = cand; cols = c; rows = rws; }
      }
      var rowH = baseW * 1.30;
      var gridH = rows * rowH + (rows - 1) * gap;
      var startY = rowTop + Math.max(0, (bandH - gridH) / 2);
      facesUsedBottom = startY + gridH;
      for (var r = 0; r < rows; r++) {
        var rowItems = centerOut(sorted.slice(r * cols, (r + 1) * cols));
        var ws = rowItems.map(function (it) { return baseW * faceScale(it.priority); });
        var rowW = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (rowItems.length - 1);
        var hfit = Math.min(1, bandW / rowW); // safety: never overflow the band width
        var x = cx - (rowW * hfit) / 2;
        var ry = startY + r * (rowH + gap);
        for (var i = 0; i < rowItems.length; i++) {
          var w = ws[i] * hfit;
          drawPolaroid(ctx, rowItems[i].img, x + w / 2, ry, w, TILTS[(r * cols + i) % TILTS.length], rowItems[i].name, rowItems[i].headliner);
          x += w + gap * hfit;
        }
      }
    }

    // 4b. "… and friends" — when guests (off-catalog acts) are on the bill they aren't pictured,
    // so this small handwritten line under the photos signals there's more to the lineup.
    if (m.hasGuests) {
      // Sits in the reserved strip just below the grid - guaranteed clear of the photos.
      var fy = Math.min(facesUsedBottom + 42, facesBottom - 22);
      ctx.fillStyle = '#FFF8EE';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '48px ' + FONT_ACCENT;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillText('… and friends', cx, fy);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    // 5. show name (display, uppercase, largest), drawn from nameTop down
    ctx.fillStyle = '#FFF8EE';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ttl.lines.forEach(function (ln, i) {
      ctx.fillText(ln, cx, nameTopY + (i + 1) * lineH - lineH * 0.22);
    });
    ctx.shadowColor = 'transparent';

    // 6. meta line: date pill + venue
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? m.show.venue.toUpperCase() : '';
    ctx.textBaseline = 'middle';
    var pillFont = '700 40px ' + FONT_BODY;
    ctx.font = pillFont;
    var pillTxtW = dl ? ctx.measureText(dl).width : 0;
    var pillPad = 26, pillH = 64;
    var pillW = pillTxtW + pillPad * 2;
    ctx.font = '600 38px ' + FONT_BODY;
    var venTxtW = venue ? ctx.measureText('  ' + venue).width : 0;
    var gap2 = dl && venue ? 22 : 0;
    var metaW = (dl ? pillW : 0) + gap2 + venTxtW;
    var mx = cx - metaW / 2;
    var pillCy = metaBaseY - pillH / 2;
    if (dl) {
      roundRect(ctx, mx, pillCy - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fillStyle = '#E53935';
      ctx.fill();
      ctx.fillStyle = '#FFF3E0';
      ctx.font = pillFont;
      ctx.textAlign = 'center';
      ctx.fillText(dl, mx + pillW / 2, pillCy + 1);
      mx += pillW + gap2;
    }
    if (venue) {
      ctx.fillStyle = '#FFD54F';
      ctx.font = '600 38px ' + FONT_BODY;
      ctx.textAlign = 'left';
      ctx.fillText(venue, mx, pillCy + 1);
    }

    // 7. story-only: the bottom safe band (below H - safeBottom) is intentionally left
    // EMPTY — it's clear space for the user to drop their own Instagram link sticker.
  }

  // ===========================================================================
  // Alternate flyer styles - each is a paintFlyer(ctx, spec, m) drop-in that
  // honours the same contract as the classic painter (docs/flyer-design.md §6):
  // native IG dims + safe insets, untainted canvas, brand palette + 3 fonts,
  // EVERY booked act shown, priority drives prominence. They share the helpers
  // below so the look changes but the rules never do.
  // ===========================================================================

  // Shared: logo + tagline header. Returns the Y just below the header block.
  // opts.top overrides the inset the logo hangs from (default: legacy safeTop);
  // opts.taglineLabel draws a rounded label of that colour behind the tagline, for
  // styles whose background is too busy for bare handwriting.
  function flyerHeader(ctx, spec, m, opts) {
    opts = opts || {};
    var cx = spec.w / 2;
    var logoH = spec.format === 'story' ? 150 : 132;
    var logoY = (opts.top != null ? opts.top : spec.safeTop) + (spec.format === 'story' ? 14 : 30);
    if (m.logo) {
      var lw = logoH * (m.logo.width / m.logo.height);
      ctx.drawImage(m.logo, cx - lw / 2, logoY, lw, logoH);
    }
    var tagline = 'English stand-up comedy', ty = logoY + logoH + 42;
    ctx.font = '34px ' + FONT_ACCENT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (opts.taglineLabel) {
      var tw = ctx.measureText(tagline).width;
      roundRect(ctx, cx - tw / 2 - 22, ty - 36, tw + 44, 52, 26);
      ctx.fillStyle = opts.taglineLabel; ctx.fill();
    }
    ctx.fillStyle = opts.taglineColor || '#FFD54F';
    ctx.fillText(tagline, cx, ty);
    return logoY + logoH + 70;
  }

  // Shared: date pill + venue, centred on metaBaseY. Colours are per-style.
  function drawMeta(ctx, spec, m, metaBaseY, pillBg, pillText, venueColor) {
    var cx = spec.w / 2;
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue).toUpperCase() : '';
    ctx.textBaseline = 'middle';
    var pillFont = '700 40px ' + FONT_BODY;
    ctx.font = pillFont;
    var pillTxtW = dl ? ctx.measureText(dl).width : 0;
    var pillPad = 26, pillH = 64;
    var pillW = pillTxtW + pillPad * 2;
    ctx.font = '600 38px ' + FONT_BODY;
    var venTxtW = venue ? ctx.measureText('  ' + venue).width : 0;
    var gap2 = dl && venue ? 22 : 0;
    var metaW = (dl ? pillW : 0) + gap2 + venTxtW;
    var mx = cx - metaW / 2;
    var pillCy = metaBaseY - pillH / 2;
    if (dl) {
      roundRect(ctx, mx, pillCy - pillH / 2, pillW, pillH, pillH / 2);
      ctx.fillStyle = pillBg; ctx.fill();
      ctx.fillStyle = pillText; ctx.font = pillFont; ctx.textAlign = 'center';
      ctx.fillText(dl, mx + pillW / 2, pillCy + 1);
      mx += pillW + gap2;
    }
    if (venue) {
      ctx.fillStyle = venueColor; ctx.font = '600 38px ' + FONT_BODY; ctx.textAlign = 'left';
      ctx.fillText(venue, mx, pillCy + 1);
    }
  }

  // Shared: show title (Anton, uppercase) ending at baselineY. Returns block top Y.
  function drawShowTitle(ctx, spec, m, baselineY, color, startPx, maxLines, shadow) {
    var cx = spec.w / 2, pad = 64, nameMaxW = spec.w - pad * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var ttl = fitTitle(ctx, text, nameMaxW, startPx, 56, maxLines, FONT_DISPLAY);
    var lineH = ttl.px * 1.02;
    var topY = baselineY - ttl.lines.length * lineH;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4; }
    ttl.lines.forEach(function (ln, i) {
      ctx.fillText(ln, cx, topY + (i + 1) * lineH - lineH * 0.22);
    });
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    return topY;
  }

  // Shared: priority-centred grid that scales so ALL acts fit. cellRatio = card
  // height / width. Calls cell(ctx, item, cx, topY, cellW, idx) per act. Mirrors
  // the classic painter's fitting loop so no act is ever dropped.
  function faceGrid(ctx, spec, bill, x0, rowTop, bandW, bandH, cellRatio, hardCap, cell) {
    if (!bill.length || bandH <= 0) return;
    var RANK = { high: 0, medium: 1, low: 2 };
    var sorted = bill.slice().sort(function (a, b) {
      var ra = RANK[norm(a.priority)]; if (ra == null) ra = 1;
      var rb = RANK[norm(b.priority)]; if (rb == null) rb = 1;
      return ra - rb;
    });
    var n = sorted.length, gap = 16, cols = 1, rows = n, baseW = 0;
    for (var c = 1; c <= n; c++) {
      var rws = Math.ceil(n / c);
      var bw = (bandW - gap * (c - 1)) / c;
      var bh = (bandH - gap * (rws - 1)) / (rws * cellRatio);
      var cand = Math.min(bw, bh, hardCap);
      if (cand > baseW) { baseW = cand; cols = c; rows = rws; }
    }
    if (baseW <= 0) return;
    var rowH = baseW * cellRatio;
    var gridH = rows * rowH + (rows - 1) * gap;
    var cx = x0 + bandW / 2;
    var startY = rowTop + Math.max(0, (bandH - gridH) / 2);
    for (var r = 0; r < rows; r++) {
      var rowItems = centerOut(sorted.slice(r * cols, (r + 1) * cols));
      var ws = rowItems.map(function (it) { return baseW * faceScale(it.priority); });
      var rowW = ws.reduce(function (a, b) { return a + b; }, 0) + gap * (rowItems.length - 1);
      var hfit = Math.min(1, bandW / rowW);
      var xx = cx - (rowW * hfit) / 2;
      var ry = startY + r * (rowH + gap);
      for (var i = 0; i < rowItems.length; i++) {
        var w = ws[i] * hfit;
        cell(ctx, rowItems[i], xx + w / 2, ry, w, r * cols + i);
        xx += w + gap * hfit;
      }
    }
  }

  function dashedLine(ctx, x1, y1, x2, y2, color) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 3;
    if (ctx.setLineDash) ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.restore();
  }

  // Red-on-cream duotone: grayscale image multiplied onto a cream base, then a
  // translucent red wash. Fills its own cream base so it works inside a clip too.
  function drawDuotone(ctx, img, x, y, w, h) {
    ctx.save();
    ctx.fillStyle = '#FFF3E0'; ctx.fillRect(x, y, w, h);
    if ('filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.2)';
    ctx.globalCompositeOperation = 'multiply';
    if (img) drawCover(ctx, img, x, y, w, h);
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#E53935'; ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function halftoneOverlay(ctx, x, y, w, h, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    var step = 14, r = 2.2;
    for (var yy = y + step / 2; yy < y + h; yy += step) {
      for (var xx = x + step / 2; xx < x + w; xx += step) {
        ctx.beginPath(); ctx.arc(xx, yy, r, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // --- STYLE 1: Ticket (vintage admission stub) -------------------------------
  // A cream admission ticket standing on an ink field, drawn entirely inside the
  // key-content area (spec.keyTop/keyBottom/keySide): serial strip, black-and-white
  // show photo with the colour logo and a red ADMIT ONE stamp, the show title, every
  // act as an ink-framed monochrome print, then a perforation with punched notches
  // and a tear-off stub carrying the day, date, time, venue, barcode and serial.

  // Grayscale, cover-fit copy of an image on an offscreen canvas, via a pixel loop
  // rather than ctx.filter (older Safari has no canvas filter). Images arrive through
  // loadImg (same-origin) so getImageData is safe; if the canvas ever is tainted the
  // catch keeps the colour original so the render never fails.
  function monoImage(img, w, h) {
    var off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w));
    off.height = Math.max(1, Math.round(h));
    var c = off.getContext('2d');
    drawCover(c, img, 0, 0, off.width, off.height);
    try {
      var id = c.getImageData(0, 0, off.width, off.height), d = id.data;
      for (var i = 0; i < d.length; i += 4) {
        var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        l = 128 + (l - 128) * 1.16;               // a little contrast so it prints like ink
        d[i] = d[i + 1] = d[i + 2] = l < 0 ? 0 : l > 255 ? 255 : l;
      }
      c.putImageData(id, 0, 0);
    } catch (e) { /* tainted canvas: keep the colour original */ }
    return off;
  }
  function drawMono(ctx, img, x, y, w, h) {
    if (!img) { ctx.fillStyle = '#0F0F10'; ctx.fillRect(x, y, w, h); return; }
    ctx.drawImage(monoImage(img, w, h), x, y, w, h);
  }

  // Small deterministic hash so the serial and barcode are stable per show + date.
  function ticketHash(s) {
    var h = 2166136261;
    s = String(s || '');
    // Math.imul keeps the multiply in 32 bits; a plain * overflows 2^53 and collapses the
    // low bits, which made neighbouring slugs land on the same palette.
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  // Six digits from the show date (YYMMDD) jumbled by a hash of show + date, so the number
  // is really the date but does not read as one, and re-rendering gives the same number.
  // A show with no date falls back to a hash of the slug. Pure; exported for tests.
  function showCode(slug, iso) {
    var d = iso ? new Date(iso) : null;
    if (!d || isNaN(d.getTime())) return ('000000' + (ticketHash((slug || 'iyf') + '|code') % 1000000)).slice(-6);
    var digits = ('0' + (d.getFullYear() % 100)).slice(-2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);
    var n = ticketHash((slug || 'iyf') + '|' + digits + '|code'), arr = digits.split('');
    for (var i = arr.length - 1; i > 0; i--) {   // Fisher-Yates driven by the hash
      n = (n * 1103515245 + 12345) >>> 0;
      var j = (n >>> 8) % (i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    var out = arr.join('');
    if (out === digits) out = out.slice(2) + out.slice(0, 2);   // never the plain date
    return out;
  }
  // "Nº 260210" style serial: the jumbled show date. Pure; exported for tests.
  function ticketSerial(slug, iso) { return 'Nº ' + showCode(slug, iso); }

  // The small print on the stub. One line per show + date (same night, same line), all
  // of them a joke rather than a warning. Pure; exported for tests.
  function stubLines() {
    return [
      'No refunds · none needed',
      'Admit one · leave happier',
      'Tear here · laugh there',
      'Valid for one night of nonsense',
      'May cause sore cheeks',
      'Keep this stub · tell your friends',
      'Heckling costs extra',
      'Laughter guaranteed · seats not',
      'Warning: may cause snorting',
      'Good for one evening of bad decisions'
    ];
  }
  function stubLine(slug, iso) {
    var all = stubLines();
    return all[ticketHash((slug || 'iyf') + '|' + (iso || '') + '|stub') % all.length];
  }

  // Ticket paper palettes: dark papers only (red, blue, charcoal, brown families; no
  // cream, no yellow) with off-white print, like a raffle roll or a railway stub. Each
  // is the full set of roles the ticket paints with:
  //   paper     the card itself
  //   ink       everything printed in the main colour (title, strip, stub, barcode, rails)
  //   accent    the stamp, the big weekday, the tagline
  //   chip / chipText   name chips under the faces
  //   host / hostText   the host's chip
  // Readability is pinned by bun test: WCAG contrast ink on paper >= 4.5, accent on paper,
  // chipText on chip and hostText on host >= 3.0, and every paper's relative luminance
  // under 0.25 (which is what keeps cream and yellow out). Roll red is #C43E33 rather than
  // the swatch's #D9463B so off-white print clears 4.5. A function rather than a var so the
  // test seam (which returns before any var below it is assigned) can still call it.
  function ticketPalettes() {
    return [
      { name: 'roll-red', paper: '#C43E33', ink: '#FBF7EE', accent: '#FBF7EE', chip: '#FBF7EE', chipText: '#C43E33', host: '#2B2B2B', hostText: '#FBF7EE' },
      { name: 'brick', paper: '#9E3B33', ink: '#FBF7EE', accent: '#F3E9D2', chip: '#FBF7EE', chipText: '#9E3B33', host: '#2B2B2B', hostText: '#FBF7EE' },
      { name: 'roll-blue', paper: '#2F5D9E', ink: '#FBF7EE', accent: '#FBF7EE', chip: '#FBF7EE', chipText: '#2F5D9E', host: '#C43E33', hostText: '#FBF7EE' },
      { name: 'ink-blue', paper: '#1F3A5F', ink: '#FBF7EE', accent: '#E8D8B0', chip: '#FBF7EE', chipText: '#1F3A5F', host: '#C43E33', hostText: '#FBF7EE' },
      { name: 'charcoal', paper: '#2B2B2B', ink: '#FBF7EE', accent: '#D9463B', chip: '#FBF7EE', chipText: '#2B2B2B', host: '#D9463B', hostText: '#FBF7EE' },
      { name: 'brown', paper: '#4A3728', ink: '#FBF7EE', accent: '#E8D8B0', chip: '#FBF7EE', chipText: '#4A3728', host: '#C43E33', hostText: '#FBF7EE' },
      { name: 'wine', paper: '#6B2B32', ink: '#FBF7EE', accent: '#F3E9D2', chip: '#FBF7EE', chipText: '#6B2B32', host: '#2B2B2B', hostText: '#FBF7EE' }
    ];
  }
  // Same show -> same paper, by hashing the slug. No show names live here: a new show
  // gets a palette the moment it exists. Pure; exported for tests.
  function ticketPalette(slug) {
    var all = ticketPalettes();
    return all[ticketHash((slug || 'iyf') + '|palette') % all.length];
  }

  // Ink barcode with varied bar widths (even stripes read as wallpaper).
  function ticketBarcode(ctx, x, y, w, h, seed, ink) {
    var widths = [2, 3, 5, 7], n = ticketHash(seed), xx = x, bar = true;
    ctx.fillStyle = ink || '#0F0F10';
    while (xx < x + w) {
      n = (n * 1103515245 + 12345) >>> 0;
      var bw = widths[(n >>> 16) % widths.length] * 1.6;
      if (xx + bw > x + w) bw = x + w - xx;
      if (bar) ctx.fillRect(xx, y, bw, h);
      xx += bw; bar = !bar;
    }
    // guard bars, taller, at both ends
    ctx.fillRect(x, y, 3, h + 10); ctx.fillRect(x + w - 3, y, 3, h + 10);
  }

  // Rotated rubber stamp: outlined capsule + text, slightly transparent like real ink.
  function drawStamp(ctx, text, cx, cy, deg, px, color) {
    color = color || '#E53935';
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(deg * Math.PI / 180);
    ctx.globalAlpha = 0.9;
    ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tw = ctx.measureText(text).width, padX = px * 0.42, h = px * 1.28;
    ctx.lineWidth = Math.max(4, px * 0.09); ctx.strokeStyle = color;
    roundRect(ctx, -tw / 2 - padX, -h / 2, tw + padX * 2, h, 10); ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillText(text, 0, px * 0.06);
    ctx.restore();
  }

  // Edge print running up the left rail and down the right rail (decorative only).
  function drawRailText(ctx, text, x, y1, y2, flip, ink) {
    ctx.save();
    ctx.translate(x, (y1 + y2) / 2);
    ctx.rotate((flip ? 90 : -90) * Math.PI / 180);
    ctx.fillStyle = ink || '#0F0F10'; ctx.globalAlpha = 0.55;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, text, (y2 - y1) - 40, 20, 12, '700', FONT_BODY);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // Letter-spaced small caps (canvas letterSpacing is not universal, so space by hand).
  function spaced(s) { return String(s || '').toUpperCase().split('').join(' '); }

  // One act on the ticket: square monochrome print in an ink frame, a solid name chip
  // beneath (red chip reading "HOST · NAME" for the host), red star for the headliner.
  function drawTicketFace(ctx, it, cx, topY, w, P) {
    var frame = 4, photo = w - frame * 2;
    var chipH = Math.round(w * 0.24), chipGap = 8;
    var x = cx - w / 2, y = topY;
    ctx.fillStyle = P.ink; ctx.fillRect(x, y, w, w);
    if (it.img) drawMono(ctx, it.img, x + frame, y + frame, photo, photo);
    else {
      ctx.fillStyle = P.paper; ctx.fillRect(x + frame, y + frame, photo, photo);
      ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.55) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), cx, y + w / 2 + 4);
    }
    if (it.headliner) {
      var r = Math.max(15, Math.round(w * 0.12));
      ctx.fillStyle = P.host; ctx.beginPath(); ctx.arc(x + w - 2, y + 2, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = P.hostText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(r * 1.25) + 'px ' + FONT_DISPLAY;
      ctx.fillText('★', x + w - 2, y + 3);
    }
    var cap = firstName(it.name).toUpperCase();
    if (it.isHost) cap = 'HOST · ' + cap;
    var cy = y + w + chipGap;
    ctx.fillStyle = it.isHost ? P.host : P.chip;
    ctx.fillRect(x, cy, w, chipH);
    ctx.fillStyle = it.isHost ? P.hostText : P.chipText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, cap, w - 10, Math.round(chipH * 0.6), 12, '700', FONT_BODY);
    ctx.fillText(cap, cx, cy + chipH / 2 + 1);
  }

  function paintTicketStub(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var show = m.show || null;
    var iso = show ? show.next : '';
    var serial = ticketSerial(show ? show.slug : '', iso);
    var d = iso ? new Date(iso) : null;
    if (d && isNaN(d.getTime())) d = null;
    var P = ticketPalette(show ? show.slug : '');

    // 1. the field: a monochrome audience photo under a heavy ink layer (quiet, so the
    //    ticket stays the subject); plain ink when the page has no backdrop pool.
    var field = m.backdrop ? monoImage(m.backdrop, W, H) : null;
    function paintField() {
      ctx.fillStyle = '#0F0F10'; ctx.fillRect(0, 0, W, H);
      if (!field) return;
      ctx.drawImage(field, 0, 0, W, H);
      ctx.fillStyle = 'rgba(15,15,16,0.64)'; ctx.fillRect(0, 0, W, H);
      var vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
      vig.addColorStop(0, 'rgba(15,15,16,0)'); vig.addColorStop(1, 'rgba(15,15,16,0.55)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    }
    paintField();

    // the ticket inside the key-content area, on the show's paper
    var tx = spec.keySide + 10, tw = W - tx * 2;
    var ty = spec.keyTop + 10, tb = H - spec.keyBottom - 10, th = tb - ty;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = P.paper; roundRect(ctx, tx, ty, tw, th, 22); ctx.fill();
    ctx.restore();
    // faint paper grain (dots at low alpha keep it printed, not flat)
    halftoneOverlay(ctx, tx, ty, tw, th, P.ink, 0.035);
    // printed border: a thin ink rule just inside the edge, the way ticket stock is printed;
    // also what separates a dark paper from the dark field behind it
    ctx.save(); ctx.globalAlpha = 0.6; ctx.lineWidth = 3; ctx.strokeStyle = P.ink;
    roundRect(ctx, tx + 12, ty + 12, tw - 24, th - 24, 14); ctx.stroke();
    ctx.restore();

    // rails: edge print each side, content lives between them
    var rail = 46, ix = tx + rail, iw = tw - rail * 2, cx = W / 2;
    var railText = spaced('IN YOUR FACE COMEDY') + '   ·   ' + spaced('ENGLISH STAND-UP') + '   ·   ' + spaced('ZÜRICH');
    drawRailText(ctx, railText, tx + rail / 2, ty + 30, tb - 30, false, P.ink);
    drawRailText(ctx, railText, tx + tw - rail / 2, ty + 30, tb - 30, true, P.ink);

    // 2. top strip: ticket type left, serial right (serial repeats on the stub so the halves match)
    var y = ty + 28;
    ctx.textBaseline = 'middle'; ctx.fillStyle = P.ink;
    ctx.font = '700 22px ' + FONT_BODY; ctx.textAlign = 'left';
    ctx.fillText(spaced('Admission ticket'), ix, y + 12);
    ctx.font = '700 24px ' + FONT_BODY; ctx.textAlign = 'right';
    ctx.fillText(serial, ix + iw, y + 12);
    y += 46;

    // 3. photo block: monochrome show image, knocked back, colour logo on top, red stamp
    var ph = story ? 310 : 240;
    ctx.fillStyle = P.ink; ctx.fillRect(ix, y, iw, ph);
    drawMono(ctx, m.bg, ix + 4, y + 4, iw - 8, ph - 8);
    ctx.fillStyle = 'rgba(15,15,16,0.28)'; ctx.fillRect(ix + 4, y + 4, iw - 8, ph - 8);
    if (m.logo) {
      var lh = story ? 150 : 120, lw = lh * (m.logo.width / m.logo.height);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 24;
      ctx.drawImage(m.logo, cx - lw / 2, y + (ph - lh) / 2, lw, lh);
      ctx.restore();
    }
    drawStamp(ctx, 'ADMIT ONE', ix + iw - (story ? 190 : 165), y + (story ? 62 : 52), -9, story ? 46 : 38, P.accent);
    y += ph + 26;

    // 4. show title (Anton, ink) + handwritten tagline
    var text = (show ? splitTitle(show.title) : 'IN YOUR FACE').toUpperCase();
    var ttl = fitTitle(ctx, text, iw - 16, story ? 104 : 88, 52, 2, FONT_DISPLAY);
    var lineH = ttl.px * 1.0;
    ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ttl.lines.forEach(function (ln, i) { ctx.fillText(ln, cx, y + (i + 1) * lineH - lineH * 0.14); });
    y += ttl.lines.length * lineH + 6;
    ctx.font = (story ? 34 : 30) + 'px ' + FONT_ACCENT; ctx.fillStyle = P.accent;
    ctx.fillText('English stand-up comedy', cx, y + (story ? 30 : 26));
    y += story ? 52 : 46;

    // 5. stub geometry (bottom), then the faces band is whatever is left above the perforation
    var stubH = story ? 226 : 200;
    var perfY = tb - stubH;
    var friendsH = m.hasGuests ? 56 : 0;
    var bandTop = y + 8, bandH = perfY - 26 - bandTop - friendsH;

    // 6. faces: host rides in the grid as its own print (centred, tagged), every act shown
    var bill = m.bill.slice();
    bill = hostPrints(m).concat(bill);
    faceGrid(ctx, spec, bill, ix, bandTop, iw, bandH, 1.32, story ? 240 : 210, function (ctx, it, ccx, ty2, w) {
      drawTicketFace(ctx, it, ccx, ty2, w, P);
    });
    if (m.hasGuests) {
      ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.fillText('… and friends', cx, perfY - 26 - friendsH / 2);
    }

    // 7. perforation: dashed tear line, notches punched through to the field behind
    ctx.save(); ctx.globalAlpha = 0.55;
    dashedLine(ctx, tx + 18, perfY, tx + tw - 18, perfY, P.ink);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(tx, perfY, 18, 0, Math.PI * 2); ctx.arc(tx + tw, perfY, 18, 0, Math.PI * 2); ctx.clip();
    paintField();
    ctx.restore();

    // 8. stub: day / date / time / venue on the left, barcode + serial on the right
    var sy = perfY + 30, sx = ix;
    var dayPx = story ? 150 : 124;
    var dl = d ? flyerDate(iso, 'story', m.nowMs) : 'IYF';
    ctx.fillStyle = P.accent; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + dayPx + 'px ' + FONT_DISPLAY;
    ctx.fillText(dl, sx - 4, sy + dayPx * 0.86);
    var dayW = ctx.measureText(dl).width;
    var colX = sx + dayW + 26;
    var barW = story ? 300 : 260, barX = ix + iw - barW;
    var colMax = barX - 30 - colX;
    ctx.fillStyle = P.ink;
    var line1 = d ? (d.getDate() + ' ' + MO[d.getMonth()].toUpperCase() + ' ' + d.getFullYear()) : '';
    var hh = d ? ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : '';
    if (line1) { fitFont(ctx, line1, colMax, story ? 40 : 34, 18, '700', FONT_BODY); ctx.fillText(line1, colX, sy + (story ? 52 : 44)); }
    var line2 = (hh ? 'DOORS ' + hh : '') + ((hh && show && show.venue) ? '  ·  ' : '') + ((show && show.venue) ? String(show.venue).toUpperCase() : '');
    if (line2) { fitFont(ctx, line2, colMax, story ? 30 : 26, 14, '600', FONT_BODY); ctx.fillText(line2, colX, sy + (story ? 98 : 84)); }
    ctx.globalAlpha = 0.7;
    var small = spaced(stubLine(show ? show.slug : '', iso));
    fitFont(ctx, small, colMax, 18, 11, '600', FONT_BODY);
    ctx.fillText(small, colX, sy + (story ? 136 : 118));
    ctx.globalAlpha = 1;
    // barcode + matching serial
    ticketBarcode(ctx, barX, sy + 4, barW, story ? 96 : 80, serial + iso, P.ink);
    ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 24px ' + FONT_BODY;
    ctx.fillText(spaced(serial), barX + barW / 2, sy + (story ? 140 : 122));
  }

  // --- STYLE 2: Risograph Halftone -------------------------------------------
  function drawRisoFace(ctx, img, cx, topY, w, name, star) {
    var photo = w, capH = Math.round(w * 0.20);
    var x = cx - w / 2, y = topY;
    ctx.save();
    if (img) {
      ctx.save(); roundRect(ctx, x, y, photo, photo, 6); ctx.clip();
      drawDuotone(ctx, img, x, y, photo, photo);
      halftoneOverlay(ctx, x, y, photo, photo, '#B71C1C', 0.12);
      ctx.restore();
    } else {
      ctx.fillStyle = '#E53935'; roundRect(ctx, x, y, photo, photo, 6); ctx.fill();
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((name || '?').charAt(0).toUpperCase(), x + photo / 2, y + photo / 2 + 4);
    }
    ctx.lineWidth = 4; ctx.strokeStyle = '#0F0F10';
    roundRect(ctx, x, y, photo, photo, 6); ctx.stroke();
    if (star) {
      ctx.fillStyle = '#E53935'; ctx.beginPath();
      ctx.arc(x + photo - 4, y + 4, Math.max(16, photo * 0.12), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.14) + 'px ' + FONT_DISPLAY;
      ctx.fillText('★', x + photo - 4, y + 4 + 1);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = firstName(name).toUpperCase();
    fitFont(ctx, cap, photo, Math.round(capH * 0.8), 16, '700', FONT_BODY);
    ctx.fillStyle = '#0F0F10'; ctx.fillText(cap, cx + 2, y + photo + capH * 0.55 + 2);   // ink offset, like a misregistered second pass
    ctx.fillStyle = '#FFF3E0'; ctx.fillText(cap, cx, y + photo + capH * 0.55);
    ctx.restore();
  }

  function drawRisoHost(ctx, cx, topY, host, r) {
    r = r || 118;
    var cy = topY + r;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    if (host.img) {
      drawDuotone(ctx, host.img, cx - r, cy - r, 2 * r, 2 * r);
      halftoneOverlay(ctx, cx - r, cy - r, 2 * r, 2 * r, '#B71C1C', 0.12);
    } else {
      ctx.fillStyle = '#E53935'; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(r) + 'px ' + FONT_DISPLAY;
      ctx.fillText((host.name || '?').charAt(0).toUpperCase(), cx, cy + 4);
    }
    ctx.restore();
    ctx.lineWidth = 6; ctx.strokeStyle = '#0F0F10';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    var pillH = 46, pillW = Math.min(150, Math.round(r * 1.27)), pillY = cy + r - pillH * 0.4;
    roundRect(ctx, cx - pillW / 2, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = '#E53935'; ctx.fill();
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 26px ' + FONT_BODY; ctx.fillText('H O S T', cx, pillY + pillH / 2 + 1);
    var nameY = pillY + pillH + 30, hostCap = firstName(host.name).toUpperCase();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, hostCap, Math.min(320, Math.round(r * 2.7)), 40, 20, '', FONT_ACCENT);
    ctx.fillStyle = '#0F0F10'; ctx.fillText(hostCap, cx + 2, nameY + 2);   // ink offset, like a misregistered second pass
    ctx.fillStyle = '#FFF3E0'; ctx.fillText(hostCap, cx, nameY);
    return nameY + 26;
  }

  function drawRisoTitle(ctx, spec, m, baselineY) {
    var cx = spec.w / 2, pad = 64, nameMaxW = spec.w - pad * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var ttl = fitTitle(ctx, text, nameMaxW, spec.format === 'story' ? 140 : 128, 56, 3, FONT_DISPLAY);
    var lineH = ttl.px * 1.04;
    var blockH = ttl.lines.length * lineH;
    var topY = baselineY - blockH;
    ctx.fillStyle = '#E53935'; ctx.fillRect(0, topY - 18, spec.w, blockH + 30);
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ttl.lines.forEach(function (ln, i) { ctx.fillText(ln, cx, topY + (i + 1) * lineH - lineH * 0.24); });
    return topY - 18;
  }

  function paintRiso(ctx, spec, m) {
    var W = spec.w, H = spec.h, top = spec.safeTop, bottom = spec.safeBottom, pad = 64, cx = W / 2;
    ctx.fillStyle = '#FFF3E0'; ctx.fillRect(0, 0, W, H);
    if (m.bg) drawDuotone(ctx, m.bg, 0, 0, W, H);
    halftoneOverlay(ctx, 0, 0, W, H, '#B71C1C', 0.10);
    // tagline on a cream label and venue in cream: bare ink on the red duotone was unreadable
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#0F0F10', taglineLabel: '#FFF3E0' });
    var facesTop = headerBottom + 28;
    var metaBaseY = H - bottom - 40;
    var titleTop = drawRisoTitle(ctx, spec, m, metaBaseY - 86);
    drawMeta(ctx, spec, m, metaBaseY, '#0F0F10', '#FFF3E0', '#FFF3E0');
    var rowTop = facesTop;
    if (m.hosts.length) {
      rowTop = drawHostRow(ctx, m.hosts, cx, facesTop, 118, W - pad * 2, function (ctx, h, hx, hcy, hr) {
        return drawRisoHost(ctx, hx, hcy - hr, h, hr);
      }) + 22;
    }
    faceGrid(ctx, spec, m.bill, pad, rowTop, W - pad * 2, (titleTop - 36) - rowTop, 1.20,
      spec.format === 'story' ? 220 : 200, function (ctx, it, ccx, ty, w) {
        drawRisoFace(ctx, it.img, ccx, ty, w, it.name, it.headliner);
      });
  }

  // --- STYLE 3: Neon Marquee -------------------------------------------------
  function marqueeBulbs(ctx, cx, y, totalW) {
    var n = 9, gap = totalW / (n - 1), x0 = cx - totalW / 2;
    ctx.save();
    ctx.shadowColor = '#FFD54F'; ctx.shadowBlur = 18; ctx.fillStyle = '#FFD54F';
    for (var i = 0; i < n; i++) {
      ctx.beginPath(); ctx.arc(x0 + i * gap, y, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawNeonFace(ctx, img, cx, topY, w, name, star) {
    var r = w / 2, cy = topY + r;
    var ring = star ? '#FFD54F' : '#FF5252';
    ctx.save();
    ctx.shadowColor = ring; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = 6; ctx.strokeStyle = ring; ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r - 4, 0, Math.PI * 2); ctx.clip();
    if (img) drawCover(ctx, img, cx - r, cy - r, 2 * r, 2 * r);
    else {
      ctx.fillStyle = '#1A1A1D'; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      ctx.fillStyle = ring; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(r) + 'px ' + FONT_DISPLAY;
      ctx.fillText((name || '?').charAt(0).toUpperCase(), cx, cy + 4);
    }
    ctx.restore();
    if (star) {
      ctx.fillStyle = '#E53935'; ctx.shadowColor = '#FF5252'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx + r * 0.7, cy - r * 0.7, Math.max(15, r * 0.22), 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(r * 0.28) + 'px ' + FONT_DISPLAY;
      ctx.fillText('★', cx + r * 0.7, cy - r * 0.7 + 1);
    }
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = firstName(name).toUpperCase();
    fitFont(ctx, cap, w * 1.2, Math.round(w * 0.2), 16, '', FONT_ACCENT);
    ctx.fillText(cap, cx, cy + r + Math.round(w * 0.14));
    ctx.restore();
  }

  function drawNeonTitle(ctx, spec, m, baselineY) {
    var cx = spec.w / 2, pad = 64, nameMaxW = spec.w - pad * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var ttl = fitTitle(ctx, text, nameMaxW, spec.format === 'story' ? 140 : 128, 56, 3, FONT_DISPLAY);
    var lineH = ttl.px * 1.02, topY = baselineY - ttl.lines.length * lineH;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ttl.lines.forEach(function (ln, i) {
      var yy = topY + (i + 1) * lineH - lineH * 0.22;
      ctx.shadowColor = '#FF5252'; ctx.shadowBlur = 30; ctx.fillStyle = '#FFF3E0'; ctx.fillText(ln, cx, yy);
      ctx.shadowBlur = 16; ctx.fillText(ln, cx, yy);
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.fillStyle = '#FFF3E0'; ctx.fillText(ln, cx, yy);
    });
    ctx.restore();
    return topY;
  }

  function paintNeon(ctx, spec, m) {
    var W = spec.w, H = spec.h, top = spec.safeTop, bottom = spec.safeBottom, pad = 64, cx = W / 2;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(0, 0, W, H);
    if (m.bg) { ctx.save(); ctx.globalAlpha = 0.45; drawCover(ctx, m.bg, 0, 0, W, H); ctx.restore(); }
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(15,15,16,0.78)');
    g.addColorStop(0.5, 'rgba(15,15,16,0.55)');
    g.addColorStop(1, 'rgba(15,15,16,0.92)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#FFD54F' });
    marqueeBulbs(ctx, cx, headerBottom + 4, Math.min(W - pad * 2, 560));
    var facesTop = headerBottom + 44;
    var metaBaseY = H - bottom - 40;
    var titleTop = drawNeonTitle(ctx, spec, m, metaBaseY - 84);
    drawMeta(ctx, spec, m, metaBaseY, '#E53935', '#FFF3E0', '#FFD54F');
    var rowTop = facesTop;
    if (m.hosts.length) {
      rowTop = drawHostRow(ctx, m.hosts, cx, facesTop + 10, 140, W - pad * 2, function (ctx, h, hx, hcy, hr) {
        return drawHost(ctx, h.img, hx, hcy, hr, h.name);
      }) + 22;
    }
    faceGrid(ctx, spec, m.bill, pad, rowTop, W - pad * 2, (titleTop - 36) - rowTop, 1.26,
      spec.format === 'story' ? 210 : 195, function (ctx, it, ccx, ty, w) {
        drawNeonFace(ctx, it.img, ccx, ty, w, it.name, it.headliner);
      });
  }

  // --- STYLE 4: Bold Type Stack ----------------------------------------------
  // Ink field, giant cream Anton, one red bar. Positioned against the key-content area
  // (keyTop / keyBottom / keySide). Faces are round prints in the shared priority-centred
  // faceGrid so they scale to the room available instead of shrinking onto one line.

  // One act: ringed circle (yellow ring + HOST pill for the host, red ring + star for the
  // headliner, cream ring otherwise) with the first name beneath.
  function drawTypeFace(ctx, it, cx, topY, w) {
    var r = w / 2, cy = topY + r, ri = r - 5;
    var ring = it.isHost ? '#FFD54F' : (it.headliner ? '#E53935' : '#FFF3E0');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, ri, 0, Math.PI * 2); ctx.clip();
    if (it.img) drawCover(ctx, it.img, cx - ri, cy - ri, 2 * ri, 2 * ri);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(cx - ri, cy - ri, 2 * ri, 2 * ri);
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(ri) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), cx, cy + 3);
    }
    ctx.restore();
    if (it.isHost) {
      var pw = Math.max(72, Math.round(w * 0.46)), ph = Math.max(24, Math.round(w * 0.15));
      roundRect(ctx, cx - pw / 2, cy + r - ph * 0.55, pw, ph, ph / 2);
      ctx.fillStyle = '#FFD54F'; ctx.fill();
      ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(ph * 0.62) + 'px ' + FONT_BODY;
      ctx.fillText('HOST', cx, cy + r - ph * 0.55 + ph / 2 + 1);
    } else if (it.headliner) {
      var br = Math.max(14, Math.round(w * 0.11)), bx = cx + r * 0.7, by = cy - r * 0.7;
      ctx.fillStyle = '#E53935'; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(br * 1.3) + 'px ' + FONT_DISPLAY;
      ctx.fillText('★', bx, by + 1);
    }
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = firstName(it.name).toUpperCase();
    fitFont(ctx, cap, w * 1.15, Math.round(Math.min(30, w * 0.16)), 13, '600', FONT_BODY);
    ctx.fillText(cap, cx, topY + w + Math.round(w * 0.14));
  }

  function drawGiantTitle(ctx, spec, m, topAvail, baseline) {
    var cx = spec.w / 2, pad = spec.keySide + 14, maxW = spec.w - pad * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var avail = baseline - topAvail;
    var ttl = fitTitle(ctx, text, maxW, spec.format === 'story' ? 220 : 190, 60, 5, FONT_DISPLAY);
    var lineH = ttl.px * 1.0, blockH = ttl.lines.length * lineH;
    while (blockH > avail && ttl.px > 60) {
      ttl.px -= 4; lineH = ttl.px * 1.0; blockH = ttl.lines.length * lineH;
    }
    var startY = topAvail + Math.max(0, (avail - blockH) / 2);
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ttl.lines.forEach(function (ln, i) { ctx.fillText(ln, cx, startY + (i + 1) * lineH - lineH * 0.2); });
  }

  // Full-width red bar with the day/date left and the venue right, top edge at barY.
  function drawTypeMetaBar(ctx, spec, m, barY, barH) {
    var W = spec.w, pad = spec.keySide + 14;
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue).toUpperCase() : '';
    ctx.fillStyle = '#E53935'; ctx.fillRect(0, barY, W, barH);
    ctx.fillStyle = '#FFF3E0'; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.font = '700 40px ' + FONT_BODY;
    if (dl) ctx.fillText(dl, pad, barY + barH / 2 + 1);
    ctx.textAlign = 'right'; ctx.font = '600 36px ' + FONT_BODY;
    if (venue) ctx.fillText(venue, W - pad, barY + barH / 2 + 1);
  }

  function paintTypeStack(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 14, cx = W / 2;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(0, 0, W, H);

    // 1. logo + tagline hang from the key-content top
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#FFD54F', top: top });

    // 2. slim show-photo band (identifies the show; kept short so the faces get the room)
    var bandH = story ? 200 : 150, bandY = headerBottom + 6;
    if (m.bg) {
      ctx.save(); roundRect(ctx, pad, bandY, W - pad * 2, bandH, 12); ctx.clip();
      drawCover(ctx, m.bg, pad, bandY, W - pad * 2, bandH);
      var gg = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
      gg.addColorStop(0, 'rgba(15,15,16,0.1)'); gg.addColorStop(1, 'rgba(15,15,16,0.55)');
      ctx.fillStyle = gg; ctx.fillRect(pad, bandY, W - pad * 2, bandH);
      ctx.restore();
    }

    // 3. the bar sits on the key-content bottom; the title gets a fixed block above it
    var barH = 80, barY = bottomY - barH - 8;
    var titleBottom = barY - 28, titleTop = titleBottom - (story ? 290 : 220);
    var ruleY = titleTop - 48;   // the red rule sits well clear of the title's cap height

    // 4. faces: everything between the photo band and the title, host in the grid
    var friendsH = m.hasGuests ? 60 : 0;
    var facesTop = bandY + bandH + 28, facesBottom = ruleY - 28 - friendsH;
    var bill = m.bill.slice();
    bill = hostPrints(m).concat(bill);
    faceGrid(ctx, spec, bill, pad, facesTop, W - pad * 2, facesBottom - facesTop, 1.24, story ? 240 : 200,
      function (ctx, it, ccx, ty, w) { drawTypeFace(ctx, it, ccx, ty, w); });
    if (m.hasGuests) {
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.fillText('… and friends', cx, facesBottom + friendsH / 2);
    }

    // 5. red rule, giant title, meta bar
    ctx.fillStyle = '#E53935'; ctx.fillRect(pad, ruleY, W - pad * 2, 6);
    drawGiantTitle(ctx, spec, m, titleTop, titleBottom);
    drawTypeMetaBar(ctx, spec, m, barY, barH);
  }


  // --- shared: WCAG relative luminance + contrast (pure, exported for tests) ----------
  function relLum(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v) {
      v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    var la = relLum(a), lb = relLum(b), hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  // Every text / field pair the three newest painters put on the canvas, so bun test can
  // hold the legibility floor without a screenshot: 'small' text needs WCAG 4.5, 'large'
  // (bold at 19px or more, or 24px regular) needs 3.0.
  function newStylePairs() {
    return [
      { style: 'lava', text: '#FFD54F', field: '#0F0F10', kind: 'large' },     // title on the scrim
      { style: 'lava', text: '#FFF3E0', field: '#0F0F10', kind: 'small' },     // billing block
      { style: 'lava', text: '#FFF3E0', field: '#B71C1C', kind: 'small' },     // names low on the field
      { style: 'swiss', text: '#0F0F10', field: '#F2F2EE', kind: 'small' },    // ink type on the paper
      { style: 'swiss', text: '#E53935', field: '#F2F2EE', kind: 'large' },    // red labels, roles, tagline
      { style: 'swiss', text: '#0F0F10', field: '#E53935', kind: 'large' },    // title over the red circle
      { style: 'lineup', text: '#0F0F10', field: '#C8C8CB', kind: 'small' },   // ink title on the darkest corner of the lit wall
      { style: 'lineup', text: '#E53935', field: '#FAFAFA', kind: 'large' },   // case name label, charge line
      { style: 'lineup', text: '#0F0F10', field: '#FFF8EE', kind: 'small' },   // placards
      { style: 'lineup', text: '#0F0F10', field: '#FFD54F', kind: 'small' },   // host placard
      { style: 'lineup', text: '#FFF3E0', field: '#E53935', kind: 'large' },   // case strip
      { style: 'lineup', text: '#FFF3E0', field: '#0F0F10', kind: 'small' },   // date bar
      { style: 'vice', text: '#FFF3E0', field: '#0F0F10', kind: 'small' },     // name banners, venue and the friends line on the ink ground
      { style: 'vice', text: '#0F0F10', field: '#FFD54F', kind: 'small' },     // HOST tab
      { style: 'vice', text: '#FFF3E0', field: '#E53935', kind: 'large' },     // date pill (bold 40px)
      { style: 'vice', text: '#FFD54F', field: '#0F0F10', kind: 'large' },     // title fill inside its ink outline, tagline on the ink sky
      { style: 'snow', text: '#FFD54F', field: '#183A70', kind: 'large' },     // title on the lightest point of the sky
      { style: 'snow', text: '#FFF3E0', field: '#183A70', kind: 'small' },     // tagline and the friends line on the sky
      { style: 'snow', text: '#10264D', field: '#EEF3FA', kind: 'small' },     // name in marker on the frosty frame
      { style: 'snow', text: '#10264D', field: '#B9CDE8', kind: 'small' },     // venue on the drift, worst case the shaded foot
      { style: 'snow', text: '#FFF3E0', field: '#E53935', kind: 'large' },     // date pill and HOST tag (bold)
      { style: 'sinned', text: '#FFD54F', field: '#6C3232', kind: 'small' },   // the special's name and the kind line, on the lightest point of the graded photo
      { style: 'sinned', text: '#FFF3E0', field: '#6C3232', kind: 'small' },   // show name, tagline, venue and the friends line, same worst case
      { style: 'sinned', text: '#FFF3E0', field: '#E53935', kind: 'large' },   // ribbon (Anton, 31px and up) and date pill (bold 40px)
      { style: 'sinned', text: '#FFF3E0', field: '#B71C1C', kind: 'small' },   // HOST tag in deep red, small on a long bill
      { style: 'sinned', text: '#0F0F10', field: '#FFD54F', kind: 'small' },   // name in marker on the post-it
      { style: 'sinned', text: '#0F0F10', field: '#FFB300', kind: 'small' },   // the same name where the gummed strip darkens the paper (never this dark, the bound)
      { style: 'sinned', text: '#FFD54F', field: '#0F0F10', kind: 'large' },   // initial on a note without a photo
      { style: 'adcard-xmas', text: '#0F0F10', field: '#FFD54F', kind: 'small' },   // the confession in marker ink on the post-it
      { style: 'adcard-xmas', text: '#FFF3E0', field: '#E53935', kind: 'large' },   // CHRISTMAS SPECIAL on the red ribbon (Anton, 31px and up)
      { style: 'week-type', text: '#B9B2A6', field: '#0F0F10', kind: 'small' }, // venue and time on the ink field
      { style: 'week-swiss', text: '#5A5A5E', field: '#F2F2EE', kind: 'small' }, // venue line on the paper
      { style: 'week-ticket', text: '#2B2B2B', field: '#FBF7EE', kind: 'small' }, // stub text
      { style: 'week-ticket', text: '#C43E33', field: '#FBF7EE', kind: 'small' }, // stub sub line on roll-red paper
      { style: 'week-polaroid', text: '#5A5A5E', field: '#FFF8EE', kind: 'small' }, // polaroid sub caption
      { style: 'week-polaroid', text: '#FFD54F', field: '#1A1A1D', kind: 'large' }, // headline on the wall
      { style: 'week-lava', text: '#FFF3E0', field: '#3B3B1E', kind: 'small' },     // name on the pill over the hottest blob (0.78 ink over #FFD54F)
      { style: 'week-lava', text: '#FFD54F', field: '#3B3B1E', kind: 'small' },     // time and venue, same worst case
      { style: 'week-lava', text: '#0F0F10', field: '#FFB300', kind: 'small' },     // day on the blob
      { style: 'week-comic', text: '#0F0F10', field: '#FFD54F', kind: 'small' },    // caption box, masthead
      { style: 'week-comic', text: '#0F0F10', field: '#FFFFFF', kind: 'small' },    // balloon
      { style: 'week-comic', text: '#0F0F10', field: '#EFE7CF', kind: 'small' },    // empty-page note on the newsprint
      { style: 'week-flap', text: '#FFF3E0', field: '#1E1E22', kind: 'small' },     // show name tiles
      { style: 'week-flap', text: '#C9C2B6', field: '#1E1E22', kind: 'small' },     // dim sub row tiles
      { style: 'week-flap', text: '#FFD54F', field: '#151518', kind: 'small' },     // headline tiles, board header on the casing
      { style: 'week-station', text: '#FFFFFF', field: '#2D3184', kind: 'small' },  // white rows on the indigo board
      { style: 'week-station', text: '#2D3184', field: '#D6D6D6', kind: 'small' },  // column labels on the grey strip, weekday in the type box
      { style: 'week-station', text: '#FFFFFF', field: '#E53935', kind: 'large' },  // notice banner and the Gratis box (bold, 33 px and up)
      { style: 'week-chalk', text: '#F2EFE6', field: '#1C201D', kind: 'small' },    // chalk white
      { style: 'week-chalk', text: '#F5E6A3', field: '#1C201D', kind: 'small' },    // chalk yellow
      { style: 'week-menu', text: '#0F0F10', field: '#FBF4E4', kind: 'small' },     // items on the card
      { style: 'week-menu', text: '#B71C1C', field: '#FBF4E4', kind: 'small' },     // course headings
      { style: 'week-menu', text: '#5A5A5E', field: '#FBF4E4', kind: 'small' },     // item descriptions
      { style: 'week-haunt', text: '#F3E9FF', field: '#2A1540', kind: 'small' },    // show names at the lightest point of the sky
      { style: 'week-haunt', text: '#FF7A1A', field: '#2A1540', kind: 'small' },    // time and venue, headline
      { style: 'week-haunt', text: '#CDB8E8', field: '#2A1540', kind: 'small' },    // the Info line
      { style: 'week-xmas', text: '#FFF3E0', field: '#7A1518', kind: 'small' },     // show names at the lightest point of the night
      { style: 'week-xmas', text: '#FFD54F', field: '#7A1518', kind: 'small' },     // time and venue, headline
      { style: 'week-xmas', text: '#F6D9C8', field: '#7A1518', kind: 'small' },     // the Info line
      { style: 'week-xmas', text: '#FFF3E0', field: '#E53935', kind: 'large' },     // weekday and date on the lightest point of the bauble
      { style: 'week-haunt', text: '#2A1206', field: '#D9560A', kind: 'large' },    // weekday and date on the darkest pumpkin lobe
      { style: 'adcard-photo', text: '#FFF3E0', field: '#1A1A1D', kind: 'large' },   // headline on the scrim
      { style: 'adcard-photo', text: '#FFD54F', field: '#1A1A1D', kind: 'small' },   // sub line on the scrim
      { style: 'adcard-photo-winter', text: '#FFF3E0', field: '#2A0E0B', kind: 'large' },   // headline on the ember scrim
      { style: 'adcard-photo-winter', text: '#FFD54F', field: '#2A0E0B', kind: 'small' },   // sub line on the ember scrim
      { style: 'adcard-photo-winter', text: '#E8B84A', field: '#2A0E0B', kind: 'large' },   // the gold rule
      { style: 'adcard-swiss', text: '#0F0F10', field: '#F2F2EE', kind: 'small' },   // headline on the paper
      { style: 'adcard-swiss', text: '#E53935', field: '#F2F2EE', kind: 'large' },   // sub and label in red
      { style: 'adcard-type', text: '#FFF3E0', field: '#0F0F10', kind: 'small' },    // capitals on ink
      { style: 'adcard-type', text: '#FFF3E0', field: '#E53935', kind: 'large' },    // sub on the red bar
      { style: 'adcard-logo', text: '#FFF3E0', field: '#E53935', kind: 'large' },    // headline on brand red
      { style: 'adcard-logo', text: '#0F0F10', field: '#E53935', kind: 'small' }     // sub on brand red
    ];
  }

  // --- STYLE 5: Lava Lamp (Barbarella, 1968) ----------------------------------
  // A warm ink-to-red field with slow glowing blobs, space-helmet faces with a highlight,
  // a dimensional yellow title and a movie billing block. Blob placement is seeded from
  // the show slug (same show, same lava) and never enters the text bands: the title and
  // billing block sit on an ink scrim with the blobs kept out from underneath.

  // Deterministic blob list. bands = [{top, bottom}] the blobs must not touch (pure, exported).
  function lavaSeeds(slug, w, h, bands) {
    var n = ticketHash((slug || 'iyf') + '|lava'), out = [], tries = 0;
    bands = bands || [];
    function rnd() { n = (n * 1103515245 + 12345) >>> 0; return (n >>> 8) / 16777216; }
    while (out.length < 8 && tries++ < 400) {
      var r = h * (0.06 + rnd() * 0.10), x = w * (0.06 + rnd() * 0.88), y = h * (0.02 + rnd() * 0.96);
      var ok = true;
      for (var i = 0; i < bands.length; i++) {
        if (y + r > bands[i].top && y - r < bands[i].bottom) { ok = false; break; }
      }
      if (!ok) continue;
      out.push({ x: x, y: y, r: r, wobble: 0.10 + rnd() * 0.12, phase: rnd() * Math.PI * 2, hot: rnd() < 0.45 });
    }
    return out;
  }

  function blobPath(ctx, b) {
    var steps = 48;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var t = (i / steps) * Math.PI * 2;
      var rr = b.r * (1 + b.wobble * Math.sin(3 * t + b.phase) + b.wobble * 0.5 * Math.sin(5 * t + b.phase * 1.7));
      var px = b.x + Math.cos(t) * rr, py = b.y + Math.sin(t) * rr * 1.15;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function lavaBlobs(ctx, seeds) {
    ctx.save();
    seeds.forEach(function (b) {
      var g = ctx.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r * 1.15);
      if (b.hot) { g.addColorStop(0, '#FFD54F'); g.addColorStop(0.55, '#FFB300'); g.addColorStop(1, '#E53935'); }
      else { g.addColorStop(0, '#FF5252'); g.addColorStop(0.6, '#E53935'); g.addColorStop(1, '#B71C1C'); }
      ctx.shadowColor = b.hot ? 'rgba(255,179,0,0.55)' : 'rgba(229,57,53,0.5)';
      ctx.shadowBlur = b.r * 0.6;
      ctx.fillStyle = g;
      blobPath(ctx, b); ctx.fill();
    });
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    // glossy highlight on each blob, the way a lit lava lamp catches the glass
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#FFF3E0';
    seeds.forEach(function (b) {
      ctx.beginPath(); ctx.ellipse(b.x - b.r * 0.35, b.y - b.r * 0.45, b.r * 0.22, b.r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }

  function lavaStars(ctx, slug, w, h) {
    var n = ticketHash((slug || 'iyf') + '|stars');
    ctx.save(); ctx.fillStyle = '#FFF3E0';
    for (var i = 0; i < 90; i++) {
      n = (n * 1103515245 + 12345) >>> 0; var x = (n >>> 8) % w;
      n = (n * 1103515245 + 12345) >>> 0; var y = (n >>> 8) % h;
      n = (n * 1103515245 + 12345) >>> 0; var r = 1 + ((n >>> 8) % 3) * 0.6;
      ctx.globalAlpha = 0.25 + ((n >>> 4) % 50) / 100;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // One act: a space-helmet circle (cream glass rim, highlight arc), ring by role, name in
  // Anton below. Host ring yellow, headliner ring red plus a star.
  function drawLavaFace(ctx, it, cx, topY, w) {
    var r = w / 2, cy = topY + r, ri = r - 7;
    var ring = it.isHost ? '#FFD54F' : (it.headliner ? '#E53935' : '#FFF3E0');
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = ring; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.arc(cx, cy, ri, 0, Math.PI * 2); ctx.clip();
    if (it.img) drawCover(ctx, it.img, cx - ri, cy - ri, 2 * ri, 2 * ri);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(cx - ri, cy - ri, 2 * ri, 2 * ri);
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(ri) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), cx, cy + 3);
    }
    // helmet glass: a warm tint low, a highlight arc high left
    var tint = ctx.createLinearGradient(0, cy - ri, 0, cy + ri);
    tint.addColorStop(0, 'rgba(255,243,224,0)'); tint.addColorStop(1, 'rgba(183,28,28,0.35)');
    ctx.fillStyle = tint; ctx.fillRect(cx - ri, cy - ri, 2 * ri, 2 * ri);
    ctx.strokeStyle = 'rgba(255,248,238,0.85)'; ctx.lineWidth = Math.max(4, ri * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, ri * 0.78, Math.PI * 1.15, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
    if (it.isHost) {
      var pw = Math.max(74, Math.round(w * 0.46)), ph = Math.max(24, Math.round(w * 0.15));
      roundRect(ctx, cx - pw / 2, cy + r - ph * 0.55, pw, ph, ph / 2);
      ctx.fillStyle = '#FFD54F'; ctx.fill();
      ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(ph * 0.62) + 'px ' + FONT_BODY;
      ctx.fillText('HOST', cx, cy + r - ph * 0.55 + ph / 2 + 1);
    } else if (it.headliner) {
      var br = Math.max(14, Math.round(w * 0.11)), bx = cx + r * 0.7, by = cy - r * 0.7;
      ctx.fillStyle = '#E53935'; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(br * 1.3) + 'px ' + FONT_DISPLAY;
      ctx.fillText('\u2605', bx, by + 1);
    }
    var cap = firstName(it.name).toUpperCase();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, cap, w * 1.15, Math.round(Math.min(34, w * 0.19)), 14, '400', FONT_DISPLAY);
    ctx.fillStyle = '#0F0F10'; ctx.fillText(cap, cx + 2, topY + w + Math.round(w * 0.15) + 2);
    ctx.fillStyle = '#FFF3E0'; ctx.fillText(cap, cx, topY + w + Math.round(w * 0.15));
  }

  // Dimensional 1968 title: red-deep offset, ink contact shadow, yellow face; on an ink scrim.
  function drawLavaTitle(ctx, spec, m, topY, bottomY) {
    var W = spec.w, cx = W / 2, pad = spec.keySide + 14, maxW = W - pad * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var avail = bottomY - topY;
    var ttl = fitTitle(ctx, text, maxW - 24, spec.format === 'story' ? 190 : 160, 60, 3, FONT_DISPLAY);
    var lineH = ttl.px * 1.0, blockH = ttl.lines.length * lineH;
    while (blockH > avail && ttl.px > 60) { ttl.px -= 4; lineH = ttl.px * 1.0; blockH = ttl.lines.length * lineH; }
    var startY = topY + Math.max(0, (avail - blockH) / 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    var off = Math.max(6, Math.round(ttl.px * 0.06));
    ttl.lines.forEach(function (ln, i) {
      var y = startY + (i + 1) * lineH - lineH * 0.2;
      ctx.fillStyle = '#B71C1C'; ctx.fillText(ln, cx + off * 2, y + off * 2);
      ctx.fillStyle = '#0F0F10'; ctx.fillText(ln, cx + off, y + off);
      ctx.fillStyle = '#FFD54F'; ctx.fillText(ln, cx, y);
    });
  }

  // Movie-poster billing block: date and venue in tall yellow caps.
  function drawLavaBilling(ctx, spec, m, topY, h) {
    var cx = spec.w / 2, dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue).toUpperCase() : '';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var line = [dl, venue].filter(Boolean).join('   \u00B7   ');
    ctx.fillStyle = '#FFD54F';
    fitFont(ctx, line, spec.w - (spec.keySide + 14) * 2, 58, 30, '400', FONT_DISPLAY);
    ctx.fillText(line, cx, topY + h * 0.5);
  }

  function paintLavaLamp(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 14, cx = W / 2;
    var slug = m.show ? m.show.slug : '';
    // 1. field: ink up top warming to red-deep low, stars, then the lava
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0F0F10'); g.addColorStop(0.55, '#2A2A2D'); g.addColorStop(1, '#B71C1C');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    lavaStars(ctx, slug, W, H);
    // layout first, so the blobs know where the text bands are
    var billH = story ? 120 : 100, billY = bottomY - billH;
    var titleBottom = billY - 16, titleTop = titleBottom - (story ? 270 : 210);
    var headerBottom = top + (story ? 14 : 30) + (story ? 150 : 132) + 70;   // what flyerHeader returns
    var seeds = lavaSeeds(slug, W, H, [{ top: top - 20, bottom: headerBottom }, { top: titleTop - 30, bottom: bottomY + 20 }]);
    lavaBlobs(ctx, seeds);
    // 2. logo + tagline from the key-content top
    flyerHeader(ctx, spec, m, { taglineColor: '#FFD54F', top: top });
    // 3. faces in helmets between header and title
    var friendsH = m.hasGuests ? 60 : 0;
    var facesTop = headerBottom + 16, facesBottom = titleTop - 30 - friendsH;
    var bill = m.bill.slice();
    bill = hostPrints(m).concat(bill);
    faceGrid(ctx, spec, bill, pad, facesTop, W - pad * 2, facesBottom - facesTop, 1.28, story ? 240 : 200,
      function (ctx, it, ccx, ty, w) { drawLavaFace(ctx, it, ccx, ty, w); });
    if (m.hasGuests) {
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.fillText('\u2026 and friends', cx, facesBottom + friendsH / 2);
    }
    // 4. ink scrim under the title and billing, feathered at the top, then the type
    var sc = ctx.createLinearGradient(0, titleTop - 60, 0, titleTop + 40);
    sc.addColorStop(0, 'rgba(15,15,16,0)'); sc.addColorStop(1, 'rgba(15,15,16,0.72)');
    ctx.fillStyle = sc; ctx.fillRect(0, titleTop - 60, W, 100);
    ctx.fillStyle = 'rgba(15,15,16,0.72)'; ctx.fillRect(0, titleTop + 40, W, bottomY - titleTop - 40);
    var sc2 = ctx.createLinearGradient(0, bottomY, 0, bottomY + 90);
    sc2.addColorStop(0, 'rgba(15,15,16,0.72)'); sc2.addColorStop(1, 'rgba(15,15,16,0.15)');
    ctx.fillStyle = sc2; ctx.fillRect(0, bottomY, W, H - bottomY);
    drawLavaTitle(ctx, spec, m, titleTop, titleBottom);
    drawLavaBilling(ctx, spec, m, billY, billH);
  }

  // --- STYLE 6: Swiss International ------------------------------------------
  // Near-white paper (a cool Pantone-style off-white, deliberately not the brand cream),
  // Inter as the grotesk, flush-left ragged-right ink type on a strict column grid, one red
  // circle, black-and-white square photographs with ink keylines, red role labels, and a
  // flush-left information block on thick rules. No flag, no cross. Scale floor so it
  // reads at thumbnail: rules 4px, circle at least 20% of the short edge, title big. Every
  // run of type is large (bold at 19px or more) so red on the paper clears WCAG 3.0.
  var SWISS_PAPER = '#F2F2EE';
  var SWISS_RULE = 4, SWISS_CIRCLE_MIN = 216, SWISS_TITLE_MIN = 120;
  // Two-line floor per format: the post is shorter, so it gives up more title size to keep
  // the faces at a readable size.
  function swissTightFloor(spec) { return spec.format === 'story' ? 96 : 76; }

  // Fit the Swiss title: up to three lines at SWISS_TITLE_MIN or more, unless two lines at
  // a smaller size (down to the format's tight floor) fit, which gives the faces the difference.
  // Measured in Inter 700 (the shared fitTitle measures at 400, and bold wraps sooner).
  function swissFit(ctx, text, maxW, startPx, minPx, maxLines) {
    var px = startPx;
    while (px >= minPx) {
      ctx.font = '700 ' + px + 'px ' + FONT_BODY;
      var lines = wrapWords(ctx, text, maxW);
      if (lines.length <= maxLines) return { px: px, lines: lines, fits: true };
      px -= 4;
    }
    ctx.font = '700 ' + minPx + 'px ' + FONT_BODY;
    return { px: minPx, lines: wrapWords(ctx, text, maxW).slice(0, maxLines), fits: false };
  }
  function swissFitTitle(ctx, spec, text, maxW, startPx) {
    var loose = swissFit(ctx, text, maxW, startPx, SWISS_TITLE_MIN, 3);
    if (loose.lines.length <= 2) return loose;
    var tight = swissFit(ctx, text, maxW, startPx, swissTightFloor(spec), 2);
    return tight.fits ? tight : loose;
  }

  function swissTrack(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }

  function drawSwissFace(ctx, it, cx, topY, w) {
    var x = cx - w / 2, k = SWISS_RULE;
    ctx.fillStyle = it.isHost ? '#E53935' : '#0F0F10'; ctx.fillRect(x, topY, w, w);
    if (it.img) drawMono(ctx, it.img, x + k, topY + k, w - 2 * k, w - 2 * k);
    else {
      ctx.fillStyle = '#FFF3E0'; ctx.fillRect(x + k, topY + k, w - 2 * k, w - 2 * k);
      ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(w * 0.5) + 'px ' + FONT_BODY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), cx, topY + w / 2 + 2);
    }
    if (it.headliner) { ctx.fillStyle = '#E53935'; ctx.fillRect(x, topY, w, k * 3); }
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var nameY = topY + w + Math.round(w * 0.17);
    var px = fitFont(ctx, firstName(it.name), w, Math.round(Math.min(34, w * 0.2)), 19, '700', FONT_BODY);
    ctx.fillStyle = '#0F0F10'; ctx.fillText(firstName(it.name), x, nameY);
    var role = it.isHost ? 'Host' : (it.headliner ? 'Headliner' : '');
    if (role) {
      ctx.fillStyle = '#E53935'; ctx.font = '700 ' + Math.max(19, Math.round(px * 0.8)) + 'px ' + FONT_BODY;
      ctx.fillText(role, x, nameY + Math.round(px * 0.95));
    }
  }

  function drawSwissTitle(ctx, spec, m, x, topY, maxW, avail) {
    var text = m.show ? splitTitle(m.show.title) : 'In Your Face';
    var ttl = swissFitTitle(ctx, spec, text, maxW, spec.format === 'story' ? 176 : 150);
    ctx.font = '700 ' + ttl.px + 'px ' + FONT_BODY;
    var lineH = ttl.px * 0.94, blockH = ttl.lines.length * lineH;
    while (blockH > avail && ttl.px > swissTightFloor(spec)) { ttl.px -= 4; lineH = ttl.px * 0.94; blockH = ttl.lines.length * lineH; ctx.font = '700 ' + ttl.px + 'px ' + FONT_BODY; }
    ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    swissTrack(ctx, -Math.round(ttl.px * 0.035));
    ttl.lines.forEach(function (ln, i) { ctx.fillText(ln, x - 4, topY + (i + 1) * lineH - lineH * 0.16); });
    swissTrack(ctx, 0);
    return topY + blockH;
  }

  function paintSwiss(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 24, x = pad, colW = W - pad * 2;
    ctx.fillStyle = SWISS_PAPER; ctx.fillRect(0, 0, W, H);
    // 1. header: three lines of small caps left, the logo right, a thick rule beneath
    var logoH = story ? 120 : 104, hy = top;
    ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 26px ' + FONT_BODY; swissTrack(ctx, 2);
    ['IN YOUR FACE COMEDY', 'ENGLISH STAND-UP', 'Z\u00DCRICH'].forEach(function (t, i) { ctx.fillText(t, x, hy + 30 + i * 34); });
    swissTrack(ctx, 0);
    if (m.logo) { var lw = logoH * (m.logo.width / m.logo.height); ctx.drawImage(m.logo, W - pad - lw, hy, lw, logoH); }
    var ruleY = hy + logoH + 16;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(x, ruleY, colW, SWISS_RULE);
    // 2. information block on the key-content bottom: date left, venue right, rule above
    var infoH = story ? 150 : 130, infoY = bottomY - infoH;
    ctx.fillRect(x, infoY, colW, SWISS_RULE);
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue) : '';
    ctx.fillStyle = '#E53935'; ctx.font = '700 24px ' + FONT_BODY; swissTrack(ctx, 2);
    ctx.fillText('DATE', x, infoY + 44); ctx.fillText('VENUE', x + colW / 2, infoY + 44);
    swissTrack(ctx, 0);
    ctx.fillStyle = '#0F0F10'; ctx.font = '700 60px ' + FONT_BODY; swissTrack(ctx, -1);
    if (dl) ctx.fillText(dl, x, infoY + 112);
    swissTrack(ctx, 0);
    if (venue) { fitFont(ctx, venue, colW / 2 - 10, 44, 24, '700', FONT_BODY); ctx.fillText(venue, x + colW / 2, infoY + 108); }
    // 3. title block above the info block, sized to the title it holds (measured first so
    //    a one-line title gives its spare room to the faces), red circle behind its right end
    var tpx = story ? 176 : 150;
    var measured = swissFitTitle(ctx, spec, m.show ? splitTitle(m.show.title) : 'In Your Face', colW - 10, tpx);
    var titleH = Math.round(measured.lines.length * measured.px * 0.94) + 76, titleBottom = infoY - 36, titleTop = titleBottom - titleH;
    var cr = Math.max(SWISS_CIRCLE_MIN / 2, Math.round(Math.min(W, H) * 0.16));
    ctx.fillStyle = '#E53935'; ctx.beginPath(); ctx.arc(W - pad - cr * 0.55, titleTop + cr * 0.75, cr, 0, Math.PI * 2); ctx.fill();
    // tagline in red, flush left, above the title
    ctx.fillStyle = '#E53935'; ctx.font = '700 30px ' + FONT_BODY; ctx.textAlign = 'left';
    ctx.fillText('English stand-up comedy', x, titleTop + 30);
    drawSwissTitle(ctx, spec, m, x, titleTop + 56, colW - 10, titleH - 60);
    // 4. faces on the grid between the header rule and the title
    var friendsH = m.hasGuests ? 56 : 0;
    var facesTop = ruleY + 36, facesBottom = titleTop - 20 - friendsH;
    var bill = m.bill.slice();
    bill = hostPrints(m).concat(bill);
    faceGrid(ctx, spec, bill, x, facesTop, colW, facesBottom - facesTop, 1.36, story ? 300 : 240,
      function (ctx, it, ccx, ty, w) { drawSwissFace(ctx, it, ccx, ty, w); });
    if (m.hasGuests) {
      ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '700 30px ' + FONT_BODY;
      ctx.fillText('\u2026 and friends', x, facesBottom + friendsH / 2);
    }
  }

  // --- STYLE 7: Lineup (mugshot wall) ------------------------------------------------
  // The Lineup Maker's own joke: a height-chart wall, every act in a mugshot frame holding
  // a placard with a case number, the headliner stamped PRIME SUSPECT, the host on a yellow
  // placard, the show title as the case name and "wanted for crimes against seriousness".

  // "IYF 260210": the jumbled show date, same as the ticket serial (pure, exported for tests).
  function caseNumber(slug, iso) { return 'IYF ' + showCode(slug, iso); }

  // The charge under the case name. One is picked per show + date + bill (the act slugs,
  // sorted, so order does not matter), so a given night's flyer always carries the same
  // line and the next date or a changed bill gets a fresh one. Pure; exported.
  function chargeLines() {
    return [
      'wanted for crimes against seriousness',
      'armed with punchlines and considered hilarious',
      'last seen leaving an audience in stitches',
      'charged with aggravated wordplay',
      'suspected of premeditated punchlines',
      'wanted for grievous bodily humour',
      'accused of disturbing the peace with laughter',
      'known to operate without a filter',
      'do not approach: may improvise',
      'guilty of excessive callbacks'
    ];
  }
  function chargeLine(slug, iso, acts) {
    var all = chargeLines();
    var bill = (acts || []).map(function (a) { return norm(a); }).sort().join(',');
    return all[ticketHash((slug || 'iyf') + '|' + (iso || '') + '|' + bill + '|charge') % all.length];
  }

  // Height-chart wall: an almost-white booking-room wall under a bright overhead light,
  // falling off to a soft grey at the borders so the edges read as shadow, with ink bands
  // every 60px, a heavier mark and a number every third.
  var WALL_WHITE = '#FAFAFA';
  function drawHeightWall(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = WALL_WHITE; ctx.fillRect(0, 0, w, h);
    var light = ctx.createRadialGradient(w / 2, h * 0.28, h * 0.12, w / 2, h * 0.5, h * 0.78);
    light.addColorStop(0, 'rgba(15,15,16,0)'); light.addColorStop(0.55, 'rgba(15,15,16,0.05)'); light.addColorStop(1, 'rgba(15,15,16,0.22)');
    ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
    halftoneOverlay(ctx, 0, 0, w, h, '#0F0F10', 0.02);
    var step = 60, k = 0, cm = 200;
    for (var y = 30; y < h; y += step, k++) {
      var major = k % 3 === 0;
      ctx.fillStyle = major ? 'rgba(15,15,16,0.30)' : 'rgba(15,15,16,0.14)';
      ctx.fillRect(0, y, w, major ? 6 : 4);
      if (major) {
        ctx.fillStyle = 'rgba(15,15,16,0.45)'; ctx.font = '700 26px ' + FONT_BODY; ctx.textBaseline = 'bottom';
        ctx.textAlign = 'left'; ctx.fillText(String(cm), 10, y - 4);
        ctx.textAlign = 'right'; ctx.fillText(String(cm), w - 10, y - 4);
        cm -= 10;
      }
    }
    ctx.restore();
  }

  // One suspect: ink mugshot frame, placard with name (and a case number when there is room),
  // yellow placard for the host, PRIME SUSPECT stamp for the headliner.
  function drawLineupFace(ctx, it, cx, topY, w, code, idx) {
    var x = cx - w / 2, frame = Math.max(5, Math.round(w * 0.035));
    var placH = Math.round(w * 0.30), placY = topY + w + 6;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(x, topY, w, w);
    ctx.restore();
    if (it.img) drawCover(ctx, it.img, x + frame, topY + frame, w - 2 * frame, w - 2 * frame);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(x + frame, topY + frame, w - 2 * frame, w - 2 * frame);
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(w * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), cx, topY + w / 2 + 3);
    }
    // placard
    ctx.fillStyle = it.isHost ? '#FFD54F' : '#FFF8EE'; ctx.fillRect(x, placY, w, placH);
    ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, placY + 1.5, w - 3, placH - 3);
    ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = (it.isHost ? 'HOST \u00B7 ' : '') + firstName(it.name).toUpperCase();
    var big = w >= 150;
    fitFont(ctx, cap, w - 14, Math.round(placH * (big ? 0.42 : 0.5)), 13, '700', FONT_BODY);
    ctx.fillText(cap, cx, placY + placH * (big ? 0.36 : 0.5) + 1);
    if (big) {
      ctx.font = '500 ' + Math.round(placH * 0.26) + 'px ' + FONT_BODY;
      ctx.fillText(code + '-' + ('0' + (idx + 1)).slice(-2), cx, placY + placH * 0.73);
    }
    if (it.headliner) drawStamp(ctx, 'PRIME SUSPECT', cx, topY + w - Math.round(w * 0.14), -8, Math.max(16, Math.round(w * 0.11)), '#E53935');
  }

  function paintLineup(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 14, cx = W / 2;
    var slug = m.show ? m.show.slug : '', iso = m.show ? m.show.next : '';
    var code = caseNumber(slug, iso);
    drawHeightWall(ctx, W, H);
    // 1. logo + tagline in ink from the key-content top, then the red case strip
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#0F0F10', top: top });
    var stripH = 44, stripY = headerBottom - 10;
    ctx.fillStyle = '#E53935'; ctx.fillRect(pad, stripY, W - pad * 2, stripH);
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 22px ' + FONT_BODY;
    ctx.fillText(spaced('LINEUP') + '   ·   ' + spaced('CASE ' + code.slice(4)) + '   ·   ' + spaced('ZÜRICH'), cx, stripY + stripH / 2 + 1);
    // 2. bottom block, measured before the faces are laid out so a two-line case name
    //    never lands on the suspects: meta bar, charge line, then the title block sized
    //    to the lines it actually needs (same fit as drawShowTitle: pad 64, floor 56, 2 lines)
    var metaH = 96, chargeH = 56;
    var metaY = bottomY - metaH, chargeY = metaY - chargeH;
    var titleBottom = chargeY - 6;
    var ttl = fitTitle(ctx, (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase(), W - 128, story ? 150 : 130, 56, 2, FONT_DISPLAY);
    var titleTop = titleBottom - Math.round(ttl.lines.length * ttl.px * 1.02);
    var labelY = titleTop - 26;
    // 3. suspects on the wall between the strip and the case name label
    var friendsH = m.hasGuests ? 56 : 0;
    var facesTop = stripY + stripH + 30, facesBottom = labelY - 40 - friendsH;
    var bill = m.bill.slice();
    bill = hostPrints(m).concat(bill);
    faceGrid(ctx, spec, bill, pad, facesTop, W - pad * 2, facesBottom - facesTop, 1.34, story ? 250 : 210,
      function (ctx, it, ccx, ty, w, idx) { drawLineupFace(ctx, it, ccx, ty, w, code, idx); });
    if (m.hasGuests) {
      ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '38px ' + FONT_ACCENT;
      ctx.fillText('… and other known associates', cx, facesBottom + friendsH / 2);
    }
    // title as the case name, in ink on the lit wall; the charge in red marker
    ctx.fillStyle = '#E53935'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 24px ' + FONT_BODY; ctx.fillText(spaced('CASE NAME'), cx, labelY);
    drawShowTitle(ctx, spec, m, titleBottom, '#0F0F10', story ? 150 : 130, 2, false);
    ctx.fillStyle = '#E53935'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '36px ' + FONT_ACCENT;
    ctx.fillText(chargeLine(slug, iso, bill.map(function (b) { return b.slug; })), cx, chargeY + chargeH / 2);
    // date and scene on one ink bar, yellow labels, cream values
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue).toUpperCase() : '';
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(pad, metaY + 16, W - pad * 2, metaH - 24);
    ctx.textBaseline = 'middle'; var my = metaY + 16 + (metaH - 24) / 2 + 1;
    ctx.textAlign = 'left'; ctx.fillStyle = '#FFD54F'; ctx.font = '700 22px ' + FONT_BODY; ctx.fillText('DATE', pad + 22, my);
    ctx.fillStyle = '#FFF3E0'; ctx.font = '700 40px ' + FONT_BODY; if (dl) ctx.fillText(dl, pad + 100, my);
    ctx.textAlign = 'right'; ctx.font = '700 34px ' + FONT_BODY;
    if (venue) {
      fitFont(ctx, venue, (W - pad * 2) / 2 - 40, 34, 22, '700', FONT_BODY);
      ctx.fillText(venue, W - pad - 22, my);
      var vwid = ctx.measureText(venue).width;
      ctx.fillStyle = '#FFD54F'; ctx.font = '700 22px ' + FONT_BODY; ctx.fillText('SCENE', W - pad - 22 - vwid - 18, my);
    }
  }

  // --- STYLE 8: Vice (the open-world game loading screen) ---------------------
  // The look of a certain open-world game's cover and loading screens, in brand colours
  // and without a word of its trademarks on the canvas: a sunset field (ink sky to red to
  // a yellow horizon), a striped sun, a perspective grid on an ink ground, palm silhouettes,
  // and every performer as a loading-screen panel: a flat colour card with a thick ink
  // frame, the photo run through a cel-shade filter (smoothed, saturated, posterized, ink
  // outlines from an edge pass) so the faces read as game art, a skewed ink name banner,
  // a yellow HOST tab, five stars on the headliner. The title is Anton with a heavy ink
  // outline and a yellow-to-cream fill, the game logo's shape without its font.

  // The cel-shade kernel over raw RGBA pixels, in place. Pure (no DOM), exported for tests.
  // 1. two 3x3 box blurs flatten skin and fabric into regions; 2. saturation up; 3. each
  // channel quantized to `levels` steps so every region is a flat fill; 4. a Sobel pass on
  // the blurred luminance finds the edges, which are pulled towards ink in proportion to
  // their strength. Alpha is untouched.
  function toonPixels(d, w, h, opts) {
    opts = opts || {};
    var levels = opts.levels || 5, sat = opts.sat != null ? opts.sat : 1.45;
    var lo = opts.edgeLo != null ? opts.edgeLo : 40, hi = opts.edgeHi != null ? opts.edgeHi : 150;
    var n = w * h, src = new Float32Array(n * 3), buf = new Float32Array(n * 3), i, x, y, c;
    for (i = 0; i < n; i++) { src[i * 3] = d[i * 4]; src[i * 3 + 1] = d[i * 4 + 1]; src[i * 3 + 2] = d[i * 4 + 2]; }
    function blur(from, to) {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var r = 0, g = 0, b = 0, k = 0;
        for (var dy = -1; dy <= 1; dy++) { var yy = y + dy; if (yy < 0 || yy >= h) continue;
          for (var dx = -1; dx <= 1; dx++) { var xx = x + dx; if (xx < 0 || xx >= w) continue;
            var j = (yy * w + xx) * 3; r += from[j]; g += from[j + 1]; b += from[j + 2]; k++; } }
        var o = (y * w + x) * 3; to[o] = r / k; to[o + 1] = g / k; to[o + 2] = b / k;
      }
    }
    blur(src, buf); blur(buf, src);          // src now holds the smoothed image
    var lum = new Float32Array(n);
    for (i = 0; i < n; i++) lum[i] = 0.299 * src[i * 3] + 0.587 * src[i * 3 + 1] + 0.114 * src[i * 3 + 2];
    var step = 255 / (levels - 1);
    for (i = 0; i < n; i++) {
      var l = lum[i];
      for (c = 0; c < 3; c++) {
        var v = l + (src[i * 3 + c] - l) * sat;                 // saturation about the luminance
        v = Math.round(v / step) * step;                        // posterize
        buf[i * 3 + c] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var x0 = x > 0 ? x - 1 : x, x1 = x < w - 1 ? x + 1 : x, y0 = y > 0 ? y - 1 : y, y1 = y < h - 1 ? y + 1 : y;
      var gx = (lum[y0 * w + x1] + 2 * lum[y * w + x1] + lum[y1 * w + x1]) - (lum[y0 * w + x0] + 2 * lum[y * w + x0] + lum[y1 * w + x0]);
      var gy = (lum[y1 * w + x0] + 2 * lum[y1 * w + x] + lum[y1 * w + x1]) - (lum[y0 * w + x0] + 2 * lum[y0 * w + x] + lum[y0 * w + x1]);
      var mag = Math.sqrt(gx * gx + gy * gy);
      var e = mag <= lo ? 0 : mag >= hi ? 1 : (mag - lo) / (hi - lo);
      var keep = 1 - e * 0.88, o2 = (y * w + x) * 3, p = (y * w + x) * 4;
      d[p] = buf[o2] * keep; d[p + 1] = buf[o2 + 1] * keep; d[p + 2] = buf[o2 + 2] * keep;
    }
    return d;
  }
  // Cover-fit copy of an image on an offscreen canvas with the cel-shade applied. Same
  // taint guard as monoImage: a tainted canvas keeps the plain photo so the render never fails.
  function toonImage(img, w, h) {
    var off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w));
    off.height = Math.max(1, Math.round(h));
    var c = off.getContext('2d');
    drawCover(c, img, 0, 0, off.width, off.height);
    try {
      var id = c.getImageData(0, 0, off.width, off.height);
      toonPixels(id.data, off.width, off.height);
      c.putImageData(id, 0, 0);
    } catch (e) { /* tainted canvas: keep the plain photo */ }
    return off;
  }

  var VICE_FIELDS = ['#E53935', '#FFD54F', '#FFF3E0'];

  // The field: ink sky with seeded stars, a sunset to a yellow horizon, a striped sun, the
  // ink ground with a perspective grid, palms either side. horizonY is where the ground starts.
  function drawViceField(ctx, spec, slug, horizonY) {
    var W = spec.w, H = spec.h, cx = W / 2;
    var sky = ctx.createLinearGradient(0, 0, 0, horizonY);
    sky.addColorStop(0, '#0F0F10'); sky.addColorStop(0.42, '#5A1116'); sky.addColorStop(0.72, '#B71C1C'); sky.addColorStop(0.9, '#E53935'); sky.addColorStop(1, '#FFD54F');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizonY);
    var seed = ticketHash(slug + '|vice');
    ctx.fillStyle = '#FFF3E0';
    for (var i = 0; i < 70; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      var sx = (seed % 10000) / 10000 * W, sy = ((seed >>> 8) % 10000) / 10000 * horizonY * 0.45;
      var sr = 1 + ((seed >>> 16) % 3) * 0.7;
      ctx.globalAlpha = 0.35 + ((seed >>> 20) % 10) / 20;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // striped sun sitting on the horizon
    var sunR = Math.round(W * 0.30), sunY = horizonY - sunR * 0.18;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, horizonY); ctx.clip();
    var sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sun.addColorStop(0, '#FFD54F'); sun.addColorStop(0.55, '#FFB300'); sun.addColorStop(1, '#E53935');
    ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(cx, sunY, sunR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#B71C1C';
    for (var k = 0, yy = sunY + sunR * 0.12, gapS = 10; yy < sunY + sunR; k++) { ctx.fillRect(cx - sunR, yy, sunR * 2, 4 + k * 2.2); yy += gapS + 4 + k * 2.2; gapS += 6; }
    ctx.restore();
    // ground: ink with a yellow perspective grid, lines fading away from the horizon
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(0, horizonY, W, H - horizonY);
    ctx.save();
    ctx.strokeStyle = '#FFD54F'; ctx.lineWidth = 2;
    for (var vx = -W * 1.6; vx <= W * 2.6; vx += W * 0.2) {
      ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.moveTo(cx + (vx - cx) * 0.08, horizonY); ctx.lineTo(vx, H); ctx.stroke();
    }
    for (var t = 0.03, j = 0; t < 1; t = t * 1.42 + 0.02, j++) {
      var gy = horizonY + (H - horizonY) * t;
      ctx.globalAlpha = 0.12 + Math.min(0.3, t * 0.4); ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    }
    ctx.restore();
    var hz = ctx.createLinearGradient(0, horizonY - 2, 0, horizonY + 36);
    hz.addColorStop(0, 'rgba(255,213,79,0.9)'); hz.addColorStop(1, 'rgba(255,213,79,0)');
    ctx.fillStyle = hz; ctx.fillRect(0, horizonY - 2, W, 38);
    drawPalm(ctx, spec.keySide + 6, horizonY + 30, Math.round(horizonY * 0.62), -1);
    drawPalm(ctx, W - spec.keySide - 6, horizonY + 12, Math.round(horizonY * 0.56), 1);
  }

  // One palm silhouette in ink: a bowed trunk from (x, baseY), eleven fronds fanned over
  // the top half and drooping at the tips, thin leaflets along each. dir leans the trunk
  // (-1 left, 1 right).
  function drawPalm(ctx, x, baseY, h, dir) {
    var topX = x + dir * h * 0.14, topY = baseY - h, len = h * 0.42;
    ctx.save();
    ctx.strokeStyle = '#0F0F10'; ctx.fillStyle = '#0F0F10'; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(10, h * 0.05);
    ctx.beginPath(); ctx.moveTo(x, baseY); ctx.quadraticCurveTo(x - dir * h * 0.04, baseY - h * 0.55, topX, topY); ctx.stroke();
    for (var i = 0; i < 11; i++) {
      var a = -Math.PI * 0.97 + (Math.PI * 0.94) * i / 10, fl = len * (0.8 + 0.2 * ((i * 5) % 3) / 2);
      var mx = topX + Math.cos(a) * fl * 0.55, my = topY + Math.sin(a) * fl * 0.55 - fl * 0.22;
      var ex = topX + Math.cos(a) * fl, ey = topY + Math.sin(a) * fl + fl * 0.4;
      ctx.lineWidth = Math.max(5, h * 0.022);
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.lineWidth = Math.max(2.5, h * 0.011);
      for (var t = 0.25; t < 0.98; t += 0.09) {
        var px = (1 - t) * (1 - t) * topX + 2 * (1 - t) * t * mx + t * t * ex, py = (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * my + t * t * ey;
        var ll = fl * 0.13 * (1 - t * 0.5);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a + 0.9) * ll, py + Math.sin(a + 0.9) * ll + ll * 0.5); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a - 0.9) * ll, py + Math.sin(a - 0.9) * ll + ll * 0.5); ctx.stroke();
      }
    }
    ctx.beginPath(); ctx.arc(topX, topY, Math.max(8, h * 0.045), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // One loading-screen panel: a tilted flat colour card with an ink frame and shadow, the
  // cel-shaded photo, a skewed ink banner with the name, HOST tab, stars on the headliner.
  function drawVicePanel(ctx, it, cx, topY, w, idx) {
    var h = Math.round(w * 1.3), frame = Math.max(6, Math.round(w * 0.04)), tilt = TILTS[idx % TILTS.length] * 0.55;
    var field = VICE_FIELDS[idx % VICE_FIELDS.length];
    ctx.save();
    ctx.translate(cx, topY + h / 2); ctx.rotate(tilt * Math.PI / 180);
    var x = -w / 2, y = -h / 2;
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(x, y, w, h);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = field; ctx.fillRect(x + frame, y + frame, w - 2 * frame, h - 2 * frame);
    var bannerH = Math.round(w * 0.24), inset = frame * 2;
    var px = x + inset, py = y + inset, pw = w - 2 * inset, ph = h - 2 * inset - bannerH + frame;
    if (it.img) ctx.drawImage(toonImage(it.img, pw, ph), px, py, pw, ph);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(px, py, pw, ph);
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(pw * 0.55) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), px + pw / 2, py + ph / 2 + 4);
    }
    ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = Math.max(3, Math.round(frame * 0.5)); ctx.strokeRect(px, py, pw, ph);
    // name banner, skewed like a loading-screen caption
    var by = y + h - frame - bannerH, skew = Math.round(w * 0.06);
    ctx.fillStyle = '#0F0F10';
    ctx.beginPath(); ctx.moveTo(x + frame, by); ctx.lineTo(x + w - frame, by + skew * 0.4); ctx.lineTo(x + w - frame, y + h - frame); ctx.lineTo(x + frame, y + h - frame); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = firstName(it.name).toUpperCase();
    fitFont(ctx, cap, w - frame * 2 - 12, Math.round(bannerH * 0.72), 18, '400', FONT_DISPLAY);
    ctx.fillText(cap, 0, by + (y + h - frame - by) / 2 + skew * 0.2 + 2);
    if (it.isHost) {
      var tw = Math.round(w * 0.42), th = Math.round(w * 0.15);
      ctx.fillStyle = '#FFD54F'; ctx.fillRect(x - 4, y + frame + Math.round(w * 0.06), tw, th);
      ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = 3; ctx.strokeRect(x - 4, y + frame + Math.round(w * 0.06), tw, th);
      ctx.fillStyle = '#0F0F10'; ctx.font = '700 ' + Math.round(th * 0.62) + 'px ' + FONT_BODY; ctx.textAlign = 'center';
      ctx.fillText('HOST', x - 4 + tw / 2, y + frame + Math.round(w * 0.06) + th / 2 + 1);
    }
    if (it.headliner) {
      var sr = Math.max(9, Math.round(w * 0.055)), gap = sr * 2.5, sy = y + frame + Math.round(w * 0.1);
      for (var s = 0; s < 5; s++) drawStar(ctx, w / 2 - frame - sr * 1.4 - (4 - s) * gap, sy, sr, '#FFD54F', '#0F0F10');
    }
    ctx.restore();
  }
  function drawStar(ctx, cx, cy, r, fill, stroke) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5;
      if (i) ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(2, r * 0.18); ctx.lineJoin = 'round'; ctx.stroke();
  }

  // The title in the game logo's shape: Anton, a heavy ink outline, a yellow-to-cream fill
  // and an ink drop. Fitted in the weight it is drawn. Returns the block top.
  function drawViceTitle(ctx, spec, m, baselineY, startPx) {
    var cx = spec.w / 2, maxW = spec.w - (spec.keySide + 24) * 2;
    var text = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var ttl = fitTitle(ctx, text, maxW, startPx, 60, 2, FONT_DISPLAY);
    var lineH = ttl.px * 1.04, topY = baselineY - ttl.lines.length * lineH, off = Math.max(5, Math.round(ttl.px * 0.05));
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ttl.lines.forEach(function (ln, i) {
      var y = topY + (i + 1) * lineH - lineH * 0.2;
      ctx.lineWidth = Math.max(10, ttl.px * 0.13); ctx.strokeStyle = '#0F0F10';
      ctx.strokeText(ln, cx + off, y + off); ctx.strokeText(ln, cx, y);
      var fill = ctx.createLinearGradient(0, y - ttl.px * 0.8, 0, y);
      fill.addColorStop(0, '#FFF3E0'); fill.addColorStop(0.5, '#FFD54F'); fill.addColorStop(1, '#FFB300');
      ctx.fillStyle = fill; ctx.fillText(ln, cx, y);
    });
    ctx.restore();
    return topY;
  }

  function paintVice(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 14, cx = W / 2;
    var slug = m.show ? m.show.slug : '';
    // bottom block measured first: meta line, then the title sized to the lines it needs
    var metaH = 84, metaBase = bottomY - 14, titleBottom = metaBase - metaH;
    var ttl = fitTitle(ctx, (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase(), W - (spec.keySide + 24) * 2, story ? 170 : 140, 60, 2, FONT_DISPLAY);
    var titleTop = titleBottom - Math.round(ttl.lines.length * ttl.px * 1.04);
    // the horizon sits a little above the title so the sun glows behind the panels and the
    // title and meta always stand on the ink ground
    var horizonY = titleTop - (story ? 60 : 40);
    drawViceField(ctx, spec, slug, horizonY);
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#FFD54F', top: top });
    // panels between the header and the title
    var friendsH = m.hasGuests ? 60 : 0;
    var facesTop = headerBottom + 10, facesBottom = titleTop - 36 - friendsH;
    var bill = hostPrints(m).concat(m.bill.slice());
    faceGrid(ctx, spec, bill, pad, facesTop, W - pad * 2, facesBottom - facesTop, 1.3, story ? 250 : 215,
      function (ctx, it, ccx, ty, w, idx) { drawVicePanel(ctx, it, ccx, ty, w, idx); });
    if (m.hasGuests) {
      ctx.save();
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.shadowColor = 'rgba(15,15,16,0.9)'; ctx.shadowBlur = 10;
      ctx.fillText('… and friends', cx, facesBottom + friendsH / 2);
      ctx.restore();
    }
    drawViceTitle(ctx, spec, m, titleBottom, story ? 170 : 140);
    drawMeta(ctx, spec, m, metaBase, '#E53935', '#FFF3E0', '#FFF3E0');
  }

  // --- STYLE: Snow (seasonal) ---------------------------------------------------
  // A snowy night: a navy sky with seeded falling snow, two snowy firs at the edges, a
  // drift the date stands on. Every print wears a lumpy cap of snow and so does every
  // letter of the title (yellow, like a lit window). Seeded by show and date, so a
  // re-render is identical.
  var SNOW_INK = '#10264D';
  function snowRand(seed) {
    var s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  // A lumpy pile of snow resting on the segment (x, y) to (x + w, y): bumps of seeded
  // height above it, a little overhang at the ends, a few rounded drips below.
  function snowCap(ctx, x, y, w, h, rnd, drips) {
    var over = Math.max(3, w * 0.03), n = Math.max(3, Math.round(w / Math.max(18, h * 1.6)));
    var x0 = x - over, x1 = x + w + over, step = (x1 - x0) / n;
    ctx.beginPath();
    ctx.moveTo(x0, y + h * 0.35);
    ctx.quadraticCurveTo(x0 - over * 0.6, y - h * 0.2, x0 + step * 0.3, y - h * 0.55);
    for (var i = 0; i < n; i++) {
      var bx = x0 + step * (i + 0.5), bh = h * (0.7 + rnd() * 0.5);
      var ex = Math.min(x1 - step * 0.3, x0 + step * (i + 1));
      ctx.quadraticCurveTo(bx, y - bh * 1.35, ex, y - h * (0.45 + rnd() * 0.25));
    }
    ctx.quadraticCurveTo(x1 + over * 0.6, y - h * 0.2, x1, y + h * 0.35);
    // underside, with a few drips hanging over the edge
    var dn = drips ? 2 + Math.floor(rnd() * 3) : 0, pts = [];
    for (var d = 0; d < dn; d++) pts.push(x + w * (0.12 + rnd() * 0.76));
    pts.sort(function (a, b) { return b - a; });
    var cx = x1;
    pts.forEach(function (px) {
      var dw = h * (0.45 + rnd() * 0.35), dh = h * (0.7 + rnd() * 1.1);
      ctx.lineTo(px + dw, y + h * 0.3);
      ctx.quadraticCurveTo(px + dw, y + h * 0.3 + dh, px, y + h * 0.3 + dh);
      ctx.quadraticCurveTo(px - dw, y + h * 0.3 + dh, px - dw, y + h * 0.3);
      cx = px - dw;
    });
    ctx.lineTo(x0, y + h * 0.35);
    ctx.closePath();
    ctx.save();
    ctx.shadowColor = 'rgba(6,18,44,0.45)'; ctx.shadowBlur = Math.max(4, h * 0.5); ctx.shadowOffsetY = Math.max(2, h * 0.18);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.restore();
    // a cool shade along the bottom of the pile
    ctx.save(); ctx.clip();
    var sh = ctx.createLinearGradient(0, y - h * 1.2, 0, y + h * 2);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(150,180,220,0.55)');
    ctx.fillStyle = sh; ctx.fillRect(x0 - over, y - h * 2, x1 - x0 + over * 2, h * 5);
    ctx.restore();
  }
  // One six-armed snow crystal, for the big flakes in the margins.
  function snowCrystal(ctx, x, y, r, rot, alpha) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.globalAlpha = alpha; ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, r * 0.1);
    for (var i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.55); ctx.lineTo(r * 0.26, -r * 0.78); ctx.moveTo(0, -r * 0.55); ctx.lineTo(-r * 0.26, -r * 0.78); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(r * 0.16, -r * 0.44); ctx.moveTo(0, -r * 0.3); ctx.lineTo(-r * 0.16, -r * 0.44); ctx.stroke();
    }
    ctx.restore();
  }
  // A fir in deep pine green with four tiers, the top of each tier under a scalloped
  // layer of snow.
  function snowFir(ctx, x, baseY, h, rnd) {
    var tiers = 4, w = h * 0.6;
    ctx.save();
    ctx.fillStyle = '#3A2A22'; ctx.fillRect(x - h * 0.03, baseY - h * 0.16, h * 0.06, h * 0.2);
    for (var t = 0; t < tiers; t++) {
      var tb = baseY - h * 0.12 - t * h * 0.2, tw = w * (1 - t * 0.2), tt = tb - h * 0.36;
      ctx.fillStyle = '#123B36';
      ctx.beginPath(); ctx.moveTo(x, tt); ctx.lineTo(x + tw / 2, tb); ctx.lineTo(x - tw / 2, tb); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#0B2724';
      ctx.beginPath(); ctx.moveTo(x, tt); ctx.lineTo(x + tw / 2, tb); ctx.lineTo(x, tb); ctx.closePath(); ctx.fill();
      // snow: the upper part of the tier, its lower edge in scallops
      var sd = 0.5 + rnd() * 0.12, sy = tt + (tb - tt) * sd, sw = tw * sd / 2, n = 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.moveTo(x, tt - 3); ctx.lineTo(x + sw + 2, sy);
      for (var k = n; k > 0; k--) {
        var x1 = x - sw + (2 * sw) * (k - 1) / n, xm = (x - sw + (2 * sw) * k / n + x1) / 2;
        ctx.quadraticCurveTo(xm, sy + h * (0.035 + rnd() * 0.03), x1, sy + (k === 1 ? 0 : h * 0.004));
      }
      ctx.lineTo(x - sw - 2, sy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(150,180,220,0.45)';
      ctx.beginPath(); ctx.moveTo(x, tt); ctx.lineTo(x + sw + 2, sy); ctx.lineTo(x, sy); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // The night: sky, a soft glow low down, firs on the drift, the drift itself. Returns
  // nothing; the falling snow is drawn last by snowFall so it sits in front.
  function drawSnowField(ctx, spec, rnd, driftY) {
    var W = spec.w, H = spec.h;
    var sky = ctx.createLinearGradient(0, 0, 0, driftY);
    sky.addColorStop(0, '#050D20'); sky.addColorStop(0.55, '#0B1C42'); sky.addColorStop(1, '#183A70');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(W / 2, driftY, 10, W / 2, driftY, W * 0.75);
    glow.addColorStop(0, 'rgba(255,213,79,0.20)'); glow.addColorStop(1, 'rgba(255,213,79,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    // a far drift in pale blue behind the near one
    ctx.fillStyle = '#3E5F96';
    ctx.beginPath(); ctx.moveTo(0, driftY - 20);
    ctx.bezierCurveTo(W * 0.2, driftY - 90 - rnd() * 30, W * 0.45, driftY - 10, W * 0.62, driftY - 50);
    ctx.bezierCurveTo(W * 0.78, driftY - 90 - rnd() * 30, W * 0.9, driftY - 40, W, driftY - 60);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
    var firH = Math.round(Math.min(H * 0.34, (driftY - spec.keyTop) * 0.62));
    snowFir(ctx, spec.keySide - 6, driftY + 18, firH, rnd);
    snowFir(ctx, W - spec.keySide + 6, driftY + 10, Math.round(firH * 0.86), rnd);
    snowFir(ctx, spec.keySide + firH * 0.3, driftY + 24, Math.round(firH * 0.55), rnd);
    // the near drift: white at the crest, cooling to a shaded blue at the foot
    var snow = ctx.createLinearGradient(0, driftY, 0, H);
    snow.addColorStop(0, '#FFFFFF'); snow.addColorStop(0.35, '#EEF4FC'); snow.addColorStop(1, '#B9CDE8');
    ctx.fillStyle = snow;
    ctx.beginPath(); ctx.moveTo(0, driftY + 22);
    ctx.quadraticCurveTo(W * 0.18, driftY - 4, W * 0.38, driftY + 12);
    ctx.quadraticCurveTo(W * 0.6, driftY + 30, W * 0.78, driftY + 6);
    ctx.quadraticCurveTo(W * 0.92, driftY - 6, W, driftY + 16);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }
  // Falling snow, in front of everything except the bands in keep (title and date),
  // which stay clear so the type reads. Big crystals only in the margins.
  function snowFall(ctx, spec, rnd, keep) {
    var W = spec.w, H = spec.h, n = spec.format === 'story' ? 260 : 190;
    function clear(x, y, r) {
      for (var i = 0; i < keep.length; i++) { var k = keep[i]; if (x > k.x - r && x < k.x + k.w + r && y > k.y - r && y < k.y + k.h + r) return false; }
      return true;
    }
    ctx.save(); ctx.fillStyle = '#FFFFFF';
    for (var i = 0; i < n; i++) {
      var x = rnd() * W, y = rnd() * H, depth = rnd(), r = 1.5 + depth * depth * 6;
      if (!clear(x, y, r + 4)) continue;
      ctx.globalAlpha = 0.35 + depth * 0.55;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    var spots = [[0.07, 0.06], [0.9, 0.05], [0.95, 0.2], [0.05, 0.25]];
    if (spec.format === 'story') spots.push([0.88, 0.93], [0.12, 0.9]);
    spots.forEach(function (p) {
      var x = p[0] * W, y = p[1] * H, r = 22 + rnd() * 26;
      if (clear(x, y, r)) snowCrystal(ctx, x, y, r, rnd() * Math.PI, 0.55 + rnd() * 0.3);
    });
  }
  // One print: a frosty white frame, the photo, the first name in marker, a cap of snow
  // on top. HOST tag in brand red, a yellow star on the headliner.
  function drawSnowPrint(ctx, it, cx, topY, w, idx, seed) {
    var capH = Math.max(12, Math.round(w * 0.095)), y0 = topY + capH * 1.2;
    var border = Math.max(8, Math.round(w * 0.055)), photo = w - border * 2, capS = Math.round(w * 0.2), h = border + photo + capS;
    var tilt = TILTS[idx % TILTS.length] * 0.6, rnd = snowRand(seed + idx * 7919);
    ctx.save();
    ctx.translate(cx, y0 + h / 2); ctx.rotate(tilt * Math.PI / 180);
    var x = -w / 2, y = -h / 2;
    ctx.shadowColor = 'rgba(2,8,24,0.55)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#EEF3FA'; ctx.fillRect(x, y, w, h);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (it.img) drawCover(ctx, it.img, x + border, y + border, photo, photo, 0.5, 0.3);
    else {
      ctx.fillStyle = '#183A70'; ctx.fillRect(x + border, y + border, photo, photo);
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.55) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), 0, y + border + photo / 2 + 4);
    }
    // a breath of frost over the bottom of the photo
    var fr = ctx.createLinearGradient(0, y + border + photo * 0.7, 0, y + border + photo);
    fr.addColorStop(0, 'rgba(238,243,250,0)'); fr.addColorStop(1, 'rgba(238,243,250,0.35)');
    ctx.fillStyle = fr; ctx.fillRect(x + border, y + border + photo * 0.7, photo, photo * 0.3);
    ctx.fillStyle = SNOW_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var cap = firstName(it.name);
    fitFont(ctx, cap, w - border * 2, Math.round(capS * 0.66), 18, '', FONT_ACCENT);
    ctx.fillText(cap, 0, y + border + photo + capS / 2 + 2);
    if (it.isHost) {
      var tw = Math.round(w * 0.44), th = Math.round(w * 0.14), tx = x + w - tw + 6, ty = y + border + photo - th * 0.6;
      roundRect(ctx, tx, ty, tw, th, th / 2); ctx.fillStyle = '#E53935'; ctx.fill();
      ctx.fillStyle = '#FFF3E0'; ctx.font = '700 ' + Math.round(th * 0.6) + 'px ' + FONT_BODY;
      ctx.fillText('HOST', tx + tw / 2, ty + th / 2 + 1);
    }
    snowCap(ctx, x, y, w, capH, rnd, true);
    if (it.headliner) {
      var sr = Math.max(14, Math.round(w * 0.11));
      drawStar(ctx, x + border + sr * 0.6, y + border + sr * 1.4, sr, '#FFD54F', SNOW_INK);
    }
    ctx.restore();
  }
  // The title in yellow Anton with an ink drop, a cap of snow on every letter.
  function drawSnowTitle(ctx, spec, ttl, baselineY) {
    var cx = spec.w / 2, lineH = ttl.px * 1.06, topY = baselineY - ttl.lines.length * lineH;
    var rnd = snowRand(ticketHash(ttl.lines.join('|') + '|snowtitle'));
    ctx.save();
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY;
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    ttl.lines.forEach(function (ln, i) {
      var y = topY + (i + 1) * lineH - lineH * 0.16, lw = ctx.measureText(ln).width, x = cx - lw / 2;
      var m0 = ctx.measureText('H'), asc = (m0.actualBoundingBoxAscent || ttl.px * 0.8);
      ctx.fillStyle = 'rgba(2,8,24,0.75)'; ctx.fillText(ln, x + 5, y + 6);
      ctx.fillStyle = '#FFD54F'; ctx.fillText(ln, x, y);
      for (var c = 0; c < ln.length; c++) {
        var ch = ln.charAt(c);
        if (!/\S/.test(ch)) continue;
        var lx = x + ctx.measureText(ln.slice(0, c)).width, cw = ctx.measureText(ch).width;
        var mm = ctx.measureText(ch), a = mm.actualBoundingBoxAscent || asc;
        // letters shorter than a capital (none in Anton caps, but punctuation) get no cap
        if (a < asc * 0.85) continue;
        snowCap(ctx, lx + cw * 0.08, y - a + 2, cw * 0.84, Math.max(7, ttl.px * 0.085), rnd, false);
      }
    });
    ctx.restore();
    return topY;
  }

  function paintSnow(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, pad = spec.keySide + 14, cx = W / 2;
    var slug = m.show ? m.show.slug : '', iso = m.show ? m.show.next : '';
    var seed = ticketHash(slug + '|' + iso + '|snow');
    // bottom block first: date on the drift, the title above it measured in its weight
    var metaBase = bottomY - 10, driftY = metaBase - 104;
    var ttl = fitTitle(ctx, (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase(), W - (spec.keySide + 30) * 2, story ? 160 : 132, 60, 2, FONT_DISPLAY);
    var titleBottom = driftY - 10;
    var titleTop = titleBottom - Math.round(ttl.lines.length * ttl.px * 1.06) - Math.round(ttl.px * 0.1);
    drawSnowField(ctx, spec, snowRand(seed), driftY);
    var headerBottom = flyerHeader(ctx, spec, m, { taglineColor: '#FFF3E0', top: top });
    var friendsH = m.hasGuests ? 60 : 0;
    var facesTop = headerBottom + 6, facesBottom = titleTop - 26 - friendsH;
    var bill = hostPrints(m).concat(m.bill.slice());
    faceGrid(ctx, spec, bill, pad, facesTop, W - pad * 2, facesBottom - facesTop, 1.34, story ? 250 : 210,
      function (ctx, it, ccx, ty, w, idx) { drawSnowPrint(ctx, it, ccx, ty, w, idx, seed); });
    if (m.hasGuests) {
      ctx.save();
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.shadowColor = 'rgba(2,8,24,0.9)'; ctx.shadowBlur = 10;
      ctx.fillText('… and friends', cx, facesBottom + friendsH / 2);
      ctx.restore();
    }
    drawSnowTitle(ctx, spec, ttl, titleBottom);
    drawMeta(ctx, spec, m, metaBase, '#E53935', '#FFF3E0', SNOW_INK);
    snowFall(ctx, spec, snowRand(seed ^ 0x9E3779B9), [
      { x: 0, y: titleTop - 10, w: W, h: titleBottom - titleTop + 30 },
      { x: 0, y: metaBase - 80, w: W, h: 90 },
      { x: 0, y: top, w: W, h: headerBottom - top }
    ]);
  }

  // --- STYLE: Sinned (one show: the Comedy Brew Christmas Special, 17 December 2026) ---
  // "Santa, I Have Sinned": the audience writes a sin of the year on a post-it and the host
  // reads them out. So the wall of confessions is the bill: every performer is a photo on a
  // yellow post-it. Around it the campaign of the approved flyer: the show photo under a red
  // and ink grade, fairy lights along the top, snow, a red ribbon, a Santa hat on the first
  // letter of the show name, the special's name as the loudest line. The words belong to
  // the style because the style exists for this one night. Seeded by show and date.
  var SINNED_RIBBON = 'CHRISTMAS SPECIAL';
  var SINNED_NAME = 'SANTA, I HAVE SINNED';
  var SINNED_TAGLINE = 'Confess your 2026. Enjoy your Christmas.';
  var SINNED_KIND = 'English stand-up comedy';
  // bulbs: brand red, brand yellow, a seasonal green, warm white (the brand cream)
  var SINNED_BULBS = ['229,57,53', '255,213,79', '46,204,113', '255,243,224'];
  var SINNED_RATIO = 1.2, SINNED_GAP = 16;

  // The grid for n notes in a band: the widest note that fits, and between near ties (within
  // 6 percent) the one with more rows, so a short bill fills the wall instead of standing in
  // one thin line. Pure; exported. The 16 is SINNED_GAP (a var is not set in the test seam).
  function sinnedGrid(n, bandW, bandH, ratio, cap) {
    var gap = 16, all = [], best = null, pick;
    for (var c = 1; c <= n; c++) {
      var rows = Math.ceil(n / c);
      var w = Math.min((bandW - gap * (c - 1)) / c, (bandH - gap * (rows - 1)) / (rows * ratio), cap);
      if (w <= 0 || (rows - 1) * c >= n) continue;
      var g = { cols: c, rows: rows, w: w };
      all.push(g);
      if (!best || w > best.w) best = g;
    }
    if (!best) return { cols: 1, rows: Math.max(1, n), w: 0 };
    pick = best;
    all.forEach(function (g) { if (g.w >= best.w * 0.94 && g.rows > pick.rows) pick = g; });
    return pick;
  }
  // One line or two for the special's name. Two lines are louder but cost the notes room:
  // take them when the notes stay at least 200 px wide or lose under a tenth. Pure; exported.
  function sinnedPlan(n, bandW, hOne, hTwo, ratio, cap) {
    var one = sinnedGrid(n, bandW, hOne, ratio, cap), two = sinnedGrid(n, bandW, hTwo, ratio, cap);
    var useTwo = n === 0 || (two.w > 0 && (two.w >= 200 || two.w >= one.w * 0.9));
    var g = useTwo ? two : one;
    return { two: useTwo, cols: g.cols, rows: g.rows, w: g.w };
  }
  // "SANTA, I HAVE SINNED" breaks after its comma. Pure; exported.
  function sinnedLines(name) {
    var s = String(name || ''), i = s.indexOf(', ');
    return i < 0 ? [s] : [s.slice(0, i + 1), s.slice(i + 2)];
  }
  // Note size by priority. Gentler than faceScale: a post-it carries a handwritten name,
  // which has to stay readable on the smallest note of a long bill. Pure; exported.
  function sinnedScale(priority) {
    switch (norm(priority)) {
      case 'high': return 1.0;
      case 'low': return 0.84;
      default: return 0.92;
    }
  }

  // The night: the show photo under a deep red multiply and an ink scrim that closes
  // towards the type block (plain dark red ink without a photo), warm red in the top corners.
  // All type sits from the friends line down, under at least 0.5 ink. The lightest the
  // field can be there: white x (0.25 + 0.75 x #B71C1C) under 0.5 ink = #6C3232, the field
  // the contrast pairs are measured against. Above that the photo is left to show.
  function drawSinnedField(ctx, spec, m, blockTop) {
    var W = spec.w, H = spec.h;
    if (m.bg) {
      drawCover(ctx, m.bg, 0, 0, W, H, 0.47, 0.4);
      ctx.save();
      ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.75;   // 0.75: see the bound above
      ctx.fillStyle = '#B71C1C'; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else {
      var plain = ctx.createLinearGradient(0, 0, 0, H);
      plain.addColorStop(0, '#8A1A1C'); plain.addColorStop(1, '#3A0A0E');
      ctx.fillStyle = plain; ctx.fillRect(0, 0, W, H);
    }
    var t = Math.min(0.98, Math.max(0.2, blockTop / H));
    var scrim = ctx.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0, 'rgba(15,15,16,0.12)');
    scrim.addColorStop(Math.max(0.05, t - 0.1), 'rgba(15,15,16,0.5)');
    scrim.addColorStop(t, 'rgba(15,15,16,0.86)');
    scrim.addColorStop(1, 'rgba(15,15,16,0.95)');
    ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, H);
    [0, W].forEach(function (gx) {
      var glow = ctx.createRadialGradient(gx, 0, 0, gx, 0, W * 0.55);
      glow.addColorStop(0, 'rgba(229,57,53,0.34)'); glow.addColorStop(1, 'rgba(229,57,53,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, W * 0.55);
    });
  }
  // A string of fairy lights sagging between four pins, the wire starting at topY.
  function drawSinnedLights(ctx, spec, topY) {
    var W = spec.w, u = 16, pins = 4, span = W / (pins - 1), sag = u * 4.2, n = 11;
    ctx.save();
    ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, topY);
    for (var i = 1; i < pins; i++) ctx.quadraticCurveTo((i - 0.5) * span, topY + sag * 2, i * span, topY);
    ctx.stroke();
    for (var b = 0; b < n; b++) {
      var x = ((b + 0.5) / n) * W, t = (x % span) / span, y = topY + sag * 4 * t * (1 - t);
      var c = SINNED_BULBS[b % SINNED_BULBS.length], rx = u * 0.62, ry = u * 0.9, by = y + ry + u * 0.3;
      var glow = ctx.createRadialGradient(x, by, 0, x, by, u * 3.6);
      glow.addColorStop(0, 'rgba(' + c + ',0.5)'); glow.addColorStop(0.4, 'rgba(' + c + ',0.2)'); glow.addColorStop(1, 'rgba(' + c + ',0)');
      ctx.fillStyle = glow; ctx.fillRect(x - u * 3.6, by - u * 3.6, u * 7.2, u * 7.2);
      ctx.fillStyle = '#0F0F10'; ctx.fillRect(x - rx * 0.5, y - u * 0.1, rx, u * 0.55);
      ctx.beginPath(); ctx.ellipse(x, by, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(' + c + ')'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x - rx * 0.3, by - ry * 0.25, rx * 0.22, ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
    }
    ctx.restore();
  }
  // Seeded snow. keep is a list of boxes a flake must stay out of (faces and type), so the
  // far layer falls anywhere and the near layer only into the gaps. Below calmFrom (the
  // story sticker zone) only small flakes fall, fading out.
  function sinnedSnow(ctx, spec, rnd, n, maxR, keep, calmFrom) {
    var W = spec.w, H = spec.h;
    ctx.save(); ctx.fillStyle = '#FFFFFF';
    for (var i = 0; i < n; i++) {
      var x = rnd() * W, y = rnd() * H, depth = rnd(), r = 1.5 + depth * depth * maxR, a = 0.3 + rnd() * 0.5, hit = false;
      for (var k = 0; keep && k < keep.length; k++) {
        var q = keep[k];
        if (x > q.x - r && x < q.x + q.w + r && y > q.y - r && y < q.y + q.h + r) { hit = true; break; }
      }
      if (hit) continue;
      if (calmFrom && y > calmFrom) { if (r > 3) continue; a *= Math.max(0.2, 1 - (y - calmFrom) / 160); }
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // The sheet of a post-it, centred on the origin: its shadow, the yellow paper with one
  // bottom corner cut where it folds (sx 1 right, -1 left), a darker gummed strip at the top
  // and a little light on the free end. Shared by the flyer notes and the ad card post-it.
  function sinnedPaper(ctx, w, h, fold, sx) {
    var y = -h / 2;
    function sheet() {
      ctx.beginPath();
      ctx.moveTo(-sx * w / 2, y); ctx.lineTo(sx * w / 2, y);
      ctx.lineTo(sx * w / 2, y + h - fold); ctx.lineTo(sx * (w / 2 - fold), y + h);
      ctx.lineTo(-sx * w / 2, y + h); ctx.closePath();
    }
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = Math.max(10, w * 0.08); ctx.shadowOffsetY = Math.max(7, w * 0.07);
    sheet(); ctx.fillStyle = '#FFD54F'; ctx.fill();
    ctx.restore();
    var pg = ctx.createLinearGradient(0, y, 0, y + h);
    pg.addColorStop(0, 'rgba(255,179,0,0.38)'); pg.addColorStop(0.16, 'rgba(255,179,0,0)');
    pg.addColorStop(0.7, 'rgba(255,243,224,0)'); pg.addColorStop(1, 'rgba(255,243,224,0.3)');
    sheet(); ctx.fillStyle = pg; ctx.fill();
  }
  // The folded corner of that sheet: the underside of the note, lighter, a shade in the crease.
  function sinnedFold(ctx, w, h, fold, sx) {
    var fx = sx * w / 2, fy = h / 2;
    ctx.beginPath(); ctx.moveTo(fx, fy - fold); ctx.lineTo(fx - sx * fold, fy); ctx.lineTo(fx - sx * fold * 0.92, fy - fold * 0.92); ctx.closePath();
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 6; ctx.shadowOffsetX = -sx * 2; ctx.shadowOffsetY = -2;
    ctx.fillStyle = '#FFE9A6'; ctx.fill(); ctx.restore();
  }
  // One confession: a yellow post-it stuck to the wall by its top edge, the bottom lifting
  // (a folded corner and a heavier shadow low down), the photo on it, the first name in
  // marker ink underneath. HOST on a red tag, a star sticker on the headliner.
  function drawSinnedNote(ctx, it, cx, cy, cellW, idx, seed) {
    var rnd = snowRand(seed + idx * 7919);
    var w = Math.round(cellW * 0.95), border = Math.max(7, Math.round(w * 0.075)), photo = w - border * 2;
    var strip = Math.max(Math.round(w * 0.25), 32), h = border + photo + strip;
    var ptilt = (rnd() - 0.5) * 3.6 * Math.PI / 180;   // the photo was stuck on by hand, never quite square
    var tilt = (TILTS[idx % TILTS.length] * 0.55 + (rnd() - 0.5) * 1.4) * Math.PI / 180;
    var fold = Math.round(w * (0.13 + rnd() * 0.04)), right = rnd() < 0.5, sx = right ? 1 : -1;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(tilt);
    var x = -w / 2, y = -h / 2;
    sinnedPaper(ctx, w, h, fold, sx);
    ctx.save();
    ctx.translate(0, y + border + photo / 2); ctx.rotate(ptilt);
    ctx.shadowColor = 'rgba(60,30,0,0.5)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#0F0F10'; ctx.fillRect(-photo / 2, -photo / 2, photo, photo);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (it.img) drawCover(ctx, it.img, -photo / 2, -photo / 2, photo, photo, 0.5, 0.3);
    else {
      ctx.fillStyle = '#FFD54F'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.55) + 'px ' + FONT_DISPLAY;
      ctx.fillText((it.name || '?').charAt(0).toUpperCase(), 0, 4);
    }
    ctx.restore();
    sinnedFold(ctx, w, h, fold, sx);
    // the name, kept clear of the fold
    var cap = firstName(it.name);
    ctx.fillStyle = '#0F0F10'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, cap, w - border - fold * 0.7, Math.round(strip * 0.76), 16, '', FONT_ACCENT);
    ctx.fillText(cap, -sx * fold * 0.35, y + border + photo + strip / 2 + 1);
    if (it.isHost) {
      var th = Math.max(28, Math.round(w * 0.16)), tw = Math.round(th * 2.7);
      ctx.save();
      ctx.translate(x + tw * 0.42, y + th * 0.2); ctx.rotate(-7 * Math.PI / 180);
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
      roundRect(ctx, -tw / 2, -th / 2, tw, th, th / 2); ctx.fillStyle = '#B71C1C'; ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.fillStyle = '#FFF3E0'; ctx.font = '700 ' + Math.round(th * 0.6) + 'px ' + FONT_BODY;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('HOST', 0, 1);
      ctx.restore();
    }
    if (it.headliner) {
      // a sticker star: red on a cream edge, so it shows on the paper and on any photo
      var sr = Math.max(18, Math.round(w * 0.15));
      drawStar(ctx, x + w - sr * 0.55, y + sr * 0.55, sr, '#FFF3E0', '#0F0F10');
      drawStar(ctx, x + w - sr * 0.55, y + sr * 0.55, sr * 0.6, '#E53935', '#E53935');
    }
    ctx.restore();
    return { x: cx - w / 2 - 8, y: cy - h / 2 - 8, w: w + 16, h: h + 16 };
  }
  // The wall: rows of notes, highest priority first and centred in its row, lower priority
  // smaller and towards the edges. On a long bill, where the notes are already under 170 px,
  // priority sets the place only: shrinking a small note costs the name its last pixels.
  // Returns the boxes of the notes (the near snow avoids them).
  function sinnedWall(ctx, bill, cx, top, bandH, plan, seed) {
    var RANK = { high: 0, medium: 1, low: 2 }, boxes = [];
    if (!bill.length || plan.w <= 0) return boxes;
    var sorted = bill.slice().sort(function (a, b) {
      var ra = RANK[norm(a.priority)]; if (ra == null) ra = 1;
      var rb = RANK[norm(b.priority)]; if (rb == null) rb = 1;
      return ra - rb;
    });
    var rowH = plan.w * SINNED_RATIO, gridH = plan.rows * rowH + (plan.rows - 1) * SINNED_GAP;
    var y0 = top + Math.max(0, (bandH - gridH) / 2);
    for (var r = 0; r < plan.rows; r++) {
      var items = centerOut(sorted.slice(r * plan.cols, (r + 1) * plan.cols));
      var ws = items.map(function (it) { return plan.w * (plan.w < 170 ? 1 : sinnedScale(it.priority)); });
      var rowW = ws.reduce(function (a, b) { return a + b; }, 0) + SINNED_GAP * (items.length - 1);
      var xx = cx - rowW / 2;
      for (var i = 0; i < items.length; i++) {
        boxes.push(drawSinnedNote(ctx, items[i], xx + ws[i] / 2, y0 + r * (rowH + SINNED_GAP) + rowH / 2, ws[i], r * plan.cols + i, seed));
        xx += ws[i] + SINNED_GAP;
      }
    }
    return boxes;
  }
  // The red ribbon: a pill with an ink edge and a hard ink drop, the words in spaced Anton.
  // Centred on cx, or with its left edge on leftX when that is given (the ad card). Returns its width.
  function drawSinnedRibbon(ctx, cx, cy, h, leftX) {
    var px = Math.round(h * 0.62), sp = px * 0.08, chars = SINNED_RIBBON.split(''), tw = 0;
    ctx.save();
    ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    var cw = chars.map(function (ch) { return ctx.measureText(ch).width; });
    cw.forEach(function (v) { tw += v + sp; }); tw -= sp;
    var w = tw + h * 1.1;
    ctx.translate(leftX != null ? leftX + w / 2 : cx, cy); ctx.rotate(-2 * Math.PI / 180);
    var asc = ctx.measureText('H').actualBoundingBoxAscent || px * 0.86;
    roundRect(ctx, -w / 2, -h / 2 + 5, w, h, h / 2); ctx.fillStyle = '#0F0F10'; ctx.fill();
    roundRect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = '#E53935'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#0F0F10'; ctx.stroke();
    ctx.fillStyle = '#FFF3E0';
    var x = -tw / 2;
    chars.forEach(function (ch, i) { ctx.fillText(ch, x, asc / 2); x += cw[i] + sp; });
    ctx.restore();
    return w;
  }
  // A Santa hat, 210 x 170 in its own units, drawn w wide with the middle of its brim at
  // (x, y) and tipped back.
  function drawSantaHat(ctx, x, y, w) {
    var s = w / 210;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-24 * Math.PI / 180); ctx.scale(s, s); ctx.translate(-98, -140);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(28, 128);
    ctx.bezierCurveTo(34, 62, 92, 6, 150, 24); ctx.bezierCurveTo(182, 34, 196, 64, 188, 96);
    ctx.bezierCurveTo(176, 70, 152, 62, 134, 76); ctx.bezierCurveTo(150, 94, 160, 110, 166, 130);
    ctx.closePath(); ctx.fillStyle = '#E53935'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60, 96); ctx.bezierCurveTo(72, 62, 100, 36, 132, 34);
    ctx.strokeStyle = 'rgba(255,243,224,0.45)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = '#0F0F10'; ctx.lineWidth = 8; ctx.fillStyle = '#FFF8EE';
    roundRect(ctx, 12, 112, 172, 42, 21); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(190, 102, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // The show name in cream Anton inside an ink outline, the hat on its first letter.
  function drawSinnedShow(ctx, cx, baseY, text, px) {
    ctx.save();
    ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = px * 0.16; ctx.strokeStyle = '#0F0F10';
    ctx.strokeText(text, cx, baseY);
    ctx.fillStyle = '#FFF3E0'; ctx.fillText(text, cx, baseY);
    var tw = ctx.measureText(text).width, asc = ctx.measureText('H').actualBoundingBoxAscent || px * 0.86;
    var c0 = ctx.measureText(text.charAt(0)).width;
    drawSantaHat(ctx, cx - tw / 2 + c0 * 0.28, baseY - asc + px * 0.05, px * 0.8);
    ctx.restore();
  }
  // The special's name measured in the weight and slant it is drawn in: the largest size at
  // which the widest line fits maxW.
  function sinnedNameFit(ctx, lines, maxW, startPx) {
    var px = startPx, asc = 0;
    for (; px > 40; px -= 2) {
      ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY;
      asc = ctx.measureText('H').actualBoundingBoxAscent || px * 0.86;
      var wide = 0;
      lines.forEach(function (ln) { wide = Math.max(wide, ctx.measureText(ln).width); });
      if (wide + asc * 0.1 + px * 0.13 <= maxW) break;
    }
    var pitch = asc + px * 0.16;
    return { lines: lines, px: px, asc: asc, pitch: pitch, h: asc + (lines.length - 1) * pitch };
  }
  // The loudest line: yellow Anton leaning forward, an ink outline, a deep red offset,
  // the whole block tilted up to the right. midY is the middle of the block.
  function drawSinnedName(ctx, cx, midY, nm) {
    var px = nm.px, dx = px * 0.04, dy = px * 0.05;
    ctx.save();
    ctx.translate(cx, midY); ctx.rotate(-2.5 * Math.PI / 180); ctx.transform(1, 0, -0.1, 1, 0, 0);
    ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round'; ctx.lineWidth = px * 0.1;
    nm.lines.forEach(function (ln, i) {
      var y = -nm.h / 2 + nm.asc + i * nm.pitch;
      ctx.strokeStyle = '#B71C1C'; ctx.fillStyle = '#B71C1C';
      ctx.strokeText(ln, dx, y + dy); ctx.fillText(ln, dx, y + dy);
    });
    nm.lines.forEach(function (ln, i) {
      var y = -nm.h / 2 + nm.asc + i * nm.pitch;
      ctx.strokeStyle = '#0F0F10'; ctx.strokeText(ln, 0, y);
      ctx.fillStyle = '#FFD54F'; ctx.fillText(ln, 0, y);
    });
    ctx.restore();
  }
  // The lockup at the foot, as on the approved flyer: the logo beside two lines, what it is
  // (yellow marker) over the date pill and the venue. Ends on bottomY.
  function drawSinnedMeta(ctx, spec, m, bottomY, logoH) {
    var story = spec.format === 'story', cx = spec.w / 2;
    var dl = m.show ? flyerDate(m.show.next, spec.format, m.nowMs) : '';
    var venue = (m.show && m.show.venue) ? String(m.show.venue).toUpperCase() : '';
    var kindFont = (story ? 38 : 34) + 'px ' + FONT_ACCENT, pillFont = '700 40px ' + FONT_BODY, venFont = '700 38px ' + FONT_BODY;   // 700 both: a weight loadBrandFonts waits for
    var pillH = story ? 64 : 60, pillPad = 24, gap = dl && venue ? 18 : 0;
    ctx.save();
    ctx.font = kindFont; var kindW = ctx.measureText(SINNED_KIND).width;
    ctx.font = pillFont; var pillW = dl ? ctx.measureText(dl).width + pillPad * 2 : 0;
    ctx.font = venFont; var venW = venue ? ctx.measureText(venue).width : 0;
    var colW = Math.max(kindW, pillW + gap + venW);
    var logoW = m.logo ? logoH * (m.logo.width / m.logo.height) : 0, lgap = m.logo ? 26 : 0;
    var x0 = cx - (logoW + lgap + colW) / 2, colX = x0 + logoW + lgap, rowTop = bottomY - logoH;
    if (m.logo) {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
      ctx.drawImage(m.logo, x0, rowTop, logoW, logoH); ctx.restore();
    }
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = kindFont; ctx.fillStyle = '#FFD54F';
    ctx.fillText(SINNED_KIND, colX, rowTop + (logoH - pillH) / 2 - 2);
    var pillCy = bottomY - pillH / 2 - 2;
    if (dl) {
      roundRect(ctx, colX, pillCy - pillH / 2, pillW, pillH, pillH / 2); ctx.fillStyle = '#E53935'; ctx.fill();
      ctx.fillStyle = '#FFF3E0'; ctx.font = pillFont; ctx.textAlign = 'center';
      ctx.fillText(dl, colX + pillW / 2, pillCy + 1);
    }
    if (venue) {
      ctx.fillStyle = '#FFF3E0'; ctx.font = venFont; ctx.textAlign = 'left';
      ctx.fillText(venue, colX + pillW + gap, pillCy + 1);
    }
    ctx.restore();
  }

  function paintSinned(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var top = spec.keyTop, bottomY = H - spec.keyBottom, cx = W / 2;
    var slug = m.show ? m.show.slug : '', iso = m.show ? m.show.next : '';
    var seed = ticketHash(slug + '|' + iso + '|sinned');
    var bill = hostPrints(m).concat(m.bill.slice());
    // the type block first, measured bottom up in the weights it is drawn in
    var maxW = W - (spec.keySide + 34) * 2, logoH = story ? 124 : 108, tilt = 22;
    var tagPx = fitFont(ctx, SINNED_TAGLINE, maxW, story ? 46 : 40, 26, '', FONT_ACCENT);
    var tagMid = bottomY - logoH - 22 - tagPx * 0.55;
    var nameBottom = tagMid - tagPx * 0.6 - 10 - tilt;
    var cap = story ? 200 : 170;
    var one = sinnedNameFit(ctx, [SINNED_NAME], maxW, cap), two = sinnedNameFit(ctx, sinnedLines(SINNED_NAME), maxW, cap);
    var showText = (m.show ? splitTitle(m.show.title) : 'IN YOUR FACE').toUpperCase();
    var showPx = fitFont(ctx, showText, maxW * 0.9, story ? 112 : 92, 48, '400', FONT_DISPLAY);
    var showAsc = ctx.measureText('H').actualBoundingBoxAscent || showPx * 0.86;
    var ribH = story ? 58 : 50;
    function showBase(nm) { return nameBottom - nm.h - tilt - 16; }
    function blockTop(nm) { return showBase(nm) - showAsc - 16 - ribH - 6; }
    var friendsH = m.hasGuests ? 56 : 0, facesTop = top + (story ? 4 : 12), bandW = W - (spec.keySide + 6) * 2;
    function bandH(nm) { return blockTop(nm) - 20 - friendsH - facesTop; }
    var plan = sinnedPlan(bill.length, bandW, bandH(one), bandH(two), SINNED_RATIO, story ? 260 : 240);
    var nm = plan.two ? two : one, bTop = blockTop(nm);

    drawSinnedField(ctx, spec, m, bTop);
    sinnedSnow(ctx, spec, snowRand(seed), story ? 230 : 170, 4.5, null, story ? bottomY + 20 : 0);
    drawSinnedLights(ctx, spec, story ? 112 : 6);
    var keep = sinnedWall(ctx, bill, cx, facesTop, bandH(nm), plan, seed);
    if (m.hasGuests) {
      ctx.save();
      ctx.fillStyle = '#FFF3E0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '40px ' + FONT_ACCENT;
      ctx.shadowColor = 'rgba(15,15,16,0.9)'; ctx.shadowBlur = 10;
      ctx.fillText('… and friends', cx, bTop - 20 - friendsH / 2 + 6);
      ctx.restore();
    }
    drawSinnedRibbon(ctx, cx, bTop + 6 + ribH / 2, ribH);
    drawSinnedShow(ctx, cx, showBase(nm), showText, showPx);
    drawSinnedName(ctx, cx, nameBottom - nm.h / 2, nm);
    ctx.save();
    ctx.font = tagPx + 'px ' + FONT_ACCENT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(15,15,16,0.9)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
    ctx.fillStyle = '#FFF3E0'; ctx.fillText(SINNED_TAGLINE, cx, tagMid);
    ctx.restore();
    drawSinnedMeta(ctx, spec, m, bottomY, logoH);
    // near snow, only in the gaps: never on a face, a name or the type
    keep.push({ x: 0, y: bTop - friendsH - 20, w: W, h: (story ? H : bottomY + 10) - bTop + friendsH + 20 });
    sinnedSnow(ctx, spec, snowRand(seed ^ 0x9E3779B9), story ? 70 : 50, 8, keep);
  }

  // Style registry - keys map to painters; unknown/empty falls back to classic.
  var FLYER_STYLES = {
    classic: paintFlyer,
    ticket: paintTicketStub,
    riso: paintRiso,
    neon: paintNeon,
    type: paintTypeStack,
    lava: paintLavaLamp,
    swiss: paintSwiss,
    lineup: paintLineup,
    vice: paintVice,
    snow: paintSnow,
    sinned: paintSinned
  };

  // Resolve lineup state -> draw the flyer -> callback. done(err|null).
  function drawFlyer(canvas, st, format, style, done) {
    if (typeof style === 'function') { done = style; style = null; }
    var paint = FLYER_STYLES[style] || paintFlyer;
    var spec = flyerSpec(format);
    canvas.width = spec.w;
    canvas.height = spec.h;
    var ctx = canvas.getContext('2d');
    var s = findShow(st.show);
    var hostSlugs = resolveSlugs(hostsOf(st));
    var raw = (st.type === 'split') ? st.first.concat(st.second) : st.lineup.slice();
    var billSlugs = resolveSlugs(raw).filter(function (x) { return !hasNorm(hostSlugs, x); });
    // Guests ride in the URL as guest:Name and are deliberately NOT pictured on the flyer.
    // If any are on the bill (or hosting), the flyer shows fewer faces than the real lineup -
    // flag it so paintFlyer can add an "… and friends" line under the photos.
    var hasGuests = raw.concat(hostsOf(st)).some(function (t) { return isGuest(t); });

    // Image order: show art, logo, every host, every act, backdrop. The offsets below follow it.
    var srcs = [assetURL(s && s.img), '/assets/img/inyourface.png'];
    hostSlugs.forEach(function (sl) { var c = findComedian(sl); srcs.push(c ? assetURL(c.photo) : ''); });
    var billAt = srcs.length;
    billSlugs.forEach(function (sl) { var c = findComedian(sl); srcs.push(c ? assetURL(c.photo) : ''); });
    // Last: the audience backdrop for the ticket style (other painters ignore m.backdrop).
    srcs.push(assetURL(pickBackdrop()));

    loadBrandFonts()
      .then(function () { return Promise.all(srcs.map(loadImg)); })
      .then(function (imgs) {
        var bill = billSlugs.map(function (sl, i) {
          var c = findComedian(sl) || {};
          return { slug: sl, name: c.name || sl, priority: c.priority, img: imgs[billAt + i], headliner: hasNorm(st.headliner, sl) };
        });
        var hosts = hostSlugs.map(function (sl, i) {
          var c = findComedian(sl) || {};
          return { slug: sl, name: c.name || sl, img: imgs[2 + i] };
        });
        paint(ctx, spec, {
          show: s, st: st, bg: imgs[0], logo: imgs[1],
          hosts: hosts,
          bill: bill, hasGuests: hasGuests, nowMs: Date.now(),
          backdrop: imgs[imgs.length - 1]
        });
        if (done) done(null);
      })
      .catch(function (e) { if (done) done(e); });
  }

  function downloadCanvas(canvas, st, format, onFail) {
    var s = findShow(st.show);
    var base = (s ? splitTitle(s.title) : 'flyer').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    // Filename carries the show name + its date (YYYY-MM-DD) - these get downloaded a lot.
    var d = (s && s.next) ? new Date(s.next) : null;
    var dateSlug = (d && !isNaN(d.getTime()))
      ? d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)
      : '';
    downloadPng(canvas, [(base || 'flyer'), dateSlug, format].filter(Boolean).join('-') + '.png', onFail);
  }
  // Save a canvas as a PNG named fname (shared by the flyer and the week story).
  function downloadPng(canvas, fname, onFail) {
    function fail(e) { if (onFail) onFail(e); }
    function trigger(url, revoke) {
      try {
        var a = document.createElement('a');
        a.href = url; a.download = fname;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      } catch (e) { fail(e); }
    }
    // Both export paths assume an untainted (same-origin) canvas; guard anyway so a
    // tainted canvas surfaces a message instead of an uncaught exception.
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (b) {
          if (b) { trigger(URL.createObjectURL(b), true); return; } // normal path
          try { trigger(canvas.toDataURL('image/png'), false); }    // null -> data-URL fallback
          catch (e) { fail(e); }
        }, 'image/png');
      } else {
        trigger(canvas.toDataURL('image/png'), false);
      }
    } catch (e) { fail(e); }
  }

  // Instagram handles for everyone ON the flyer (hosts + catalog bill), the venue and IYF_IG, resolved with the SAME
  // resolveSlugs the flyer draws with - so the list always matches the faces shown and guests
  // (off-catalog, no instagram) are excluded for free. De-dupes case-insensitively, drops blanks.
  function flyerHandles(st) {
    var out = [], seen = {};
    function add(slug) {
      var c = findComedian(slug); if (!c) return;
      var h = instaHandle(c.instagram); if (!h) return;
      var k = h.toLowerCase(); if (seen[k]) return;
      seen[k] = 1; out.push(h);
    }
    var hostSlugs = resolveSlugs(hostsOf(st));
    hostSlugs.forEach(add);
    var raw = (st.type === 'split') ? st.first.concat(st.second) : st.lineup.slice();
    resolveSlugs(raw).filter(function (x) { return !hasNorm(hostSlugs, x); }).forEach(add);
    // Then the venue, last, so the room is tagged too (#iyf-shows venue_ig: the venue of the next date).
    var s = findShow(st.show), v = s ? instaHandle(s.venue_ig) : '';
    if (v && !seen[v.toLowerCase()]) { seen[v.toLowerCase()] = 1; out.push(v); }
    if (!seen[IYF_IG]) out.push(IYF_IG);
    return out;
  }
  // Clipboard payload: one "@handle " per comedian, each on its own line (space + newline),
  // ready to paste into an Instagram story/post to tag everyone.
  function flyerHandlesText(st) {
    return flyerHandles(st).map(function (h) { return '@' + h + ' \n'; }).join('');
  }

  function ensureFlyerCss() {
    if (document.getElementById('iyf-flyer-css')) return;
    var st = document.createElement('style');
    st.id = 'iyf-flyer-css';
    st.textContent =
      '.lineup-lab__flyer{margin-top:1.5rem;padding:1.25rem;border-radius:14px;background:#1A1A1D;color:#FFF3E0}' +
      '.lineup-lab__flyer .lineup-lab__outputs-title{margin-top:0}' +
      '.lineup-lab__canvas{display:block;width:100%;max-width:420px;height:auto;margin:1rem auto;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.4)}' +
      '.lineup-lab__flyer .btn-ticket{display:block;width:100%;max-width:420px;margin:0 auto}' +
      '.lineup-lab__flyer-ig{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.6rem;max-width:420px;margin:.85rem auto 0}' +
      '.lineup-lab__flyer-ig .lineup-lab__copy--quiet{flex:1 1 auto}' +
      '.lineup-lab__flyer .lineup-lab__copy-hint{max-width:420px;margin:.35rem auto 0;text-align:center}' +
      '.lineup-lab__flyer .lineup-lab__fmt-toggle{display:flex;justify-content:center;width:max-content;max-width:100%;margin:0 auto .75rem}' +
      '.lineup-lab__flyer p.lineup-lab__copy-status{display:block;text-align:center;max-width:420px;margin:.5rem auto}' +
      '.lineup-lab__style-toggle{display:flex;flex-wrap:wrap;justify-content:center;gap:.4rem;border:0;overflow:visible;max-width:440px;margin:0 auto .6rem}' +
      '.lineup-lab__style-toggle .lineup-lab__fmt-btn{border:2px solid var(--border-strong,rgba(255,243,224,.4));border-radius:8px;font-size:.82rem;padding:.4rem .6rem}' +
      '.lineup-lab__style-toggle .lineup-lab__archive-btn{border-style:dashed}';
    document.head.appendChild(st);
  }

  // The flyer style picker: [style key, button label]. FLYER_ARCHIVE holds the looks kept but
  // out of sight (seasonal, or made for one night); they still render and old links still work.
  var FLYER_PICKER = [['classic', '🎞️ Polaroid'], ['ticket', '🎟️ Ticket'], ['riso', '🖨️ Risograph'], ['neon', '🌃 Neon'], ['type', '🔠 Bold Type'],
    ['lava', '🫧 Lava'], ['swiss', '🔴 Swiss'], ['lineup', '📏 Lineup']];
  var FLYER_ARCHIVE = [['vice', '🌴 GTA'], ['snow', '❄️ Snow'], ['sinned', '🎅 Sinned']];

  // Build/refresh the flyer panel for a lineup snapshot. Format persists on the host.
  function openFlyer(container, st) {
    ensureFlyerCss();
    var fmt = container.__iyfFmt || 'story';
    var sty = container.__iyfStyle || 'classic';
    container.textContent = '';
    var panel = el('div', 'lineup-lab__flyer');
    panel.appendChild(el('h2', 'lineup-lab__outputs-title', '🎨 Share image'));
    panel.appendChild(el('p', 'lineup-lab__copy-hint',
      'A ready-to-post flyer built from this lineup. Pick a style + format and download.'));

    // Style toggle - eight everyday looks, then an Archive button that shows the retired ones
    // (seasonal or made for one night) on an extra click. The archive opens by itself when the
    // style in use is one of them. Style, format and the open archive persist on the host.
    var styleToggle = el('div', 'lineup-lab__fmt-toggle lineup-lab__style-toggle');
    function styleBtn(p) {
      var b = button('lineup-lab__fmt-btn' + (sty === p[0] ? ' is-on' : ''), p[1]);
      b.setAttribute('aria-pressed', sty === p[0] ? 'true' : 'false');
      b.addEventListener('click', function () { container.__iyfStyle = p[0]; openFlyer(container, st); });
      return b;
    }
    FLYER_PICKER.forEach(function (p) { styleToggle.appendChild(styleBtn(p)); });
    var inArchive = FLYER_ARCHIVE.some(function (p) { return p[0] === sty; });
    var archiveOpen = inArchive || !!container.__iyfArchive;
    var arch = button('lineup-lab__fmt-btn lineup-lab__archive-btn', '🗄️ Archive ' + (archiveOpen ? '▴' : '▾'));
    arch.setAttribute('aria-expanded', archiveOpen ? 'true' : 'false');
    // With an archived style in use the archive stays open: closing it would hide the pressed button.
    arch.disabled = inArchive;
    arch.addEventListener('click', function () { container.__iyfArchive = !archiveOpen; openFlyer(container, st); });
    styleToggle.appendChild(arch);
    if (archiveOpen) FLYER_ARCHIVE.forEach(function (p) { styleToggle.appendChild(styleBtn(p)); });
    panel.appendChild(styleToggle);

    var toggle = el('div', 'lineup-lab__fmt-toggle');
    [['story', '📱 Story 9:16'], ['post', '🖼️ Post 4:5']].forEach(function (p) {
      var b = button('lineup-lab__fmt-btn' + (fmt === p[0] ? ' is-on' : ''), p[1]);
      b.setAttribute('aria-pressed', fmt === p[0] ? 'true' : 'false');
      b.addEventListener('click', function () { container.__iyfFmt = p[0]; openFlyer(container, st); });
      toggle.appendChild(b);
    });
    panel.appendChild(toggle);

    var canvas = el('canvas', 'lineup-lab__canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Generated show flyer preview');
    panel.appendChild(canvas);

    var status = el('p', 'lineup-lab__copy-status', 'Rendering…');
    panel.appendChild(status);
    var dl = el('button', 'btn-ticket', '⬇️ Download PNG');
    dl.type = 'button';
    dl.disabled = true;
    panel.appendChild(dl);

    // Copy every on-flyer comedian's Instagram @handle (one per line) for tagging in a story/post.
    var igRow = el('div', 'lineup-lab__flyer-ig');
    var ig = el('button', 'lineup-lab__copy lineup-lab__copy--quiet', '＠ Copy Insta handles');
    ig.type = 'button';
    var igStatus = el('span', 'lineup-lab__copy-status', '');
    ig.addEventListener('click', function () {
      var text = flyerHandlesText(st);
      if (!text) { igStatus.textContent = 'No Instagram handles on this lineup.'; return; }
      igStatus.textContent = '…';
      copy(text, igStatus);
    });
    igRow.appendChild(ig);
    igRow.appendChild(igStatus);
    panel.appendChild(igRow);
    panel.appendChild(el('p', 'lineup-lab__copy-hint', 'Paste into your story to tag everyone on the bill, the venue and @' + IYF_IG + '. ' + IG_PASTE_HINT));

    container.appendChild(panel);

    drawFlyer(canvas, st, fmt, sty, function (err) {
      if (err) { status.textContent = 'Could not render the image — try again.'; return; }
      status.textContent = 'Looks good? Download and post it. 🎤';
      dl.disabled = false;
      dl.addEventListener('click', function () {
        downloadCanvas(canvas, st, fmt, function () { status.textContent = 'Download failed — long-press / right-click the image to save it.'; });
      });
    });
  }

  // ===========================================================================
  // WEEK STORY (/week/): the Sunday "shows this week" story and post, drawn from the
  // calendar data (every occurrence, not the one next date a post carries). Root is
  // #iyf-week; events come from #iyf-week-events and resolve against the shows catalog.
  // State lives in the URL: from=YYYY-MM-DD, style, format, v (copy variant).
  // ===========================================================================

  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parseYmd(s) {
    var mm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
    if (!mm) return null;
    var d = new Date(+mm[1], +mm[2] - 1, +mm[3]);
    return isNaN(d.getTime()) ? null : d;
  }
  // The from-day plus the following seven: eight calendar days inclusive, so a show this
  // Sunday and one next Sunday are both in. Pure; exported.
  function weekWindow(fromIso) {
    var d = parseYmd(fromIso) || new Date();
    var from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7);
    return { from: ymd(from), to: ymd(to) };
  }
  // Calendar events inside the window, earliest first. Pure; exported.
  function weekEvents(events, fromIso) {
    var w = weekWindow(fromIso);
    return (events || []).filter(function (e) {
      var d = String(e.date || '').slice(0, 10);
      return d >= w.from && d <= w.to;
    }).sort(function (a, b) {
      var ka = String(a.start || a.date || ''), kb = String(b.start || b.date || '');
      return ka < kb ? -1 : (ka > kb ? 1 : 0);
    });
  }
  // Headline pool. {n} is the number of shows in the window (lines with it are skipped when
  // there are fewer than two). The image carries no call to action: the link sticker Harry
  // adds in Instagram is the call to action. Pure; exported for review and tests.
  function weekHeadlines() {
    // Harry's rules (2026-09-12 review): nothing bossy, no "you" or "your".
    return ['THIS WEEK', 'COMEDY THIS WEEK', '{n} SHOWS, 7 NIGHTS', 'THE WEEK AHEAD', 'PLANS?',
      'PICK A NIGHT', 'THIS WEEK IN ZÜRICH', 'COMING UP', 'A WEEK OF LAUGHS', '{n} REASONS TO GO OUT',
      "WHAT'S ON", 'LAUGHTER, SCHEDULED'];
  }
  // Same week + same variant = same words. The page rolls a random variant on each fresh load
  // and writes it into the URL; "other words" bumps it. Pure; exported.
  function weekCopy(fromIso, variant, n, style) {
    var w = weekWindow(fromIso), v = (variant | 0), hs = style === 'halloween' ? weekHauntHeadlines() : style === 'xmas' ? weekXmasHeadlines() : weekHeadlines();
    var h = hs[ticketHash(w.from + '|week|head|' + v) % hs.length];
    n = (n == null) ? 0 : (n | 0);
    if (h.indexOf('{n}') >= 0) h = n >= 2 ? h.replace('{n}', String(n)) : hs[0];
    return { headline: h };
  }
  function weekShowFor(e, shows) {
    var k = norm(e && e.show);
    for (var i = 0; i < (shows || []).length; i++) if (norm(shows[i].slug) === k) return shows[i];
    return null;
  }
  function weekDayLabel(dateStr) { var d = parseYmd(dateStr); return d ? WD[d.getDay()].toUpperCase() : ''; }
  function weekDateLabel(dateStr) { var d = parseYmd(dateStr); return d ? d.getDate() + ' ' + MO[d.getMonth()].toUpperCase() : ''; }
  // The show page's second title: "Comedy Brew • English Stand-Up Comedy Open Mic • ..." gives
  // "English Stand-Up Comedy Open Mic"; a title without one gives ''. Pure; exported.
  function showTagline(t) {
    var parts = titleParts(t);
    return parts[1] || '';
  }
  // "15 Sept": the date the way the station board prints it. Pure; exported.
  function weekDateBoard(dateStr) {
    var d = parseYmd(dateStr), MB = ['Jan', 'Feb', 'March', 'April', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
    return d ? d.getDate() + ' ' + MB[d.getMonth()] : '';
  }
  // The calendar page's Info line for an event: the line assigned to that show on that date
  // by refresh-calendar-page.rb (so the story says what /calendar/ says). '' when none. Pure; exported.
  function weekInfoFor(infos, e) {
    var k = norm(e && e.show), d = String(e && e.date || '');
    for (var i = 0; i < (infos || []).length; i++) if (infos[i] && norm(infos[i].show) === k && String(infos[i].date) === d) return String(infos[i].info || '').trim();
    return '';
  }
  // Drop pictographs, variation selectors and joiners: for the objects that never show an emoji. Pure; exported.
  function stripEmoji(s) { return String(s || '').replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F100}-\u{1F1E5}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/\s+/g, ' ').trim(); }
  // The venue as the image prints it: the first two words (Harry: the museum's full name was
  // throwing the flyers off). The caption keeps the full name. Pure; exported.
  function weekVenueShort(venue) { return String(venue || '').trim().split(/\s+/).slice(0, 2).join(' '); }
  function weekDateNice(dateStr) { var d = parseYmd(dateStr); return d ? d.getDate() + ' ' + MO[d.getMonth()] : ''; }   // "13 Sep", for running text
  function weekTime(e) { var mm = /T(\d{2}:\d{2})/.exec(String(e && e.start || '')); return mm ? mm[1] : ''; }
  function weekShowName(e, shows) { var s = weekShowFor(e, shows); return s ? splitTitle(s.title) : String(e.name || e.show || ''); }
  // Instagram handles of the regular hosts of every show in the window, in show order,
  // de-duplicated. Shows without hosts (a one-off with a touring act) add nothing. Pure; exported.
  function weekHandles(events, shows, comedians) {
    var out = [], seen = {};
    (events || []).forEach(function (e) {
      var s = weekShowFor(e, shows);
      ((s && s.hosts) || []).forEach(function (slug) {
        var k = norm(slug), c = null;
        for (var i = 0; i < (comedians || []).length; i++) if (norm(comedians[i].slug) === k) { c = comedians[i]; break; }
        var h = c ? instaHandle(c.instagram) : '';
        if (!h) return;
        var hk = h.toLowerCase(); if (seen[hk]) return;
        seen[hk] = 1; out.push(h);
      });
    });
    // Then each venue once, after every host: the event's own venue (a touring show changes room), else the show's.
    (events || []).forEach(function (e) {
      var s = weekShowFor(e, shows), h = instaHandle(e.venue_ig || (s && s.venue_ig));
      if (!h) return;
      var hk = h.toLowerCase(); if (seen[hk]) return;
      seen[hk] = 1; out.push(h);
    });
    if ((events || []).length && !seen[IYF_IG]) out.push(IYF_IG);   // an empty week tags nobody
    return out;
  }
  function weekHandlesText(events, shows, comedians) {
    return weekHandles(events, shows, comedians).map(function (h) { return '@' + h + ' \n'; }).join('');
  }
  // Plain-text caption for a post: one line per show, then the tagged calendar link. Pure; exported.
  function weekCaption(events, shows, fromIso, infos) {
    var lines = ['This week at IN YOUR FACE Comedy 🎤', ''];
    (events || []).forEach(function (e) {
      var d = parseYmd(e.date);
      var when = d ? WD[d.getDay()] + ' ' + d.getDate() + ' ' + MO[d.getMonth()] : String(e.date || '');
      lines.push([when, weekTime(e), weekShowName(e, shows), e.venue].filter(Boolean).join(' · '));
      var info = weekInfoFor(infos, e);
      if (info) lines.push('   ' + info);
    });
    if (!(events || []).length) lines.push('No shows in this window. The calendar has the next ones.');
    lines.push('');
    lines.push('Full calendar + tickets: ' + WEEK_CAL_LINK);
    return lines.join('\n');
  }

  // --- week painters ----------------------------------------------------------
  // Model m: { rows: [{ e, name, day, date, time, venue, serial, thumb }], from, copy: {headline},
  //            logo, backdrop, n }.
  var WEEK_INK = '#0F0F10', WEEK_CREAM = '#FFF3E0', WEEK_YELLOW = '#FFD54F', WEEK_RED = '#E53935';

  function weekLogo(ctx, spec, m, top, h) {
    if (!m.logo) return top + h;
    var lw = h * (m.logo.width / m.logo.height);
    ctx.drawImage(m.logo, spec.w / 2 - lw / 2, top, lw, h);
    return top + h;
  }
  // Headline in the display face, at most two lines, centred. Returns the bottom Y.
  function weekHeadline(ctx, spec, text, topY, color, startPx, family, weight) {
    var maxW = spec.w - (spec.keySide + 20) * 2;
    var fam = family || FONT_DISPLAY, wt = weight || '400';
    var px = startPx, lines;
    while (px >= 48) {
      ctx.font = wt + ' ' + px + 'px ' + fam;
      lines = wrapWords(ctx, text, maxW);
      if (lines.length <= 2) break;
      px -= 4;
    }
    var lineH = px * 1.04;
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach(function (ln, i) { ctx.fillText(ln, spec.w / 2, topY + (i + 1) * lineH - lineH * 0.16); });
    return topY + lines.length * lineH;
  }
  // The rows stop this far above the key-area floor (the link sticker zone is below it).
  function weekFloor(spec) { return spec.h - spec.keyBottom - 24; }
    // Split a rows band: as many rows as events, capped, evenly spaced.
    function weekRowH(bandH, n, gap, cap) { return n ? Math.min(cap, (bandH - gap * (n - 1)) / n) : 0; }
  // The calendar's Info line for a row: at most maxLines lines (two by default), shrinking by
  // 2 px only when that many lines will not hold it. One fitted line of 64 characters in a
  // 600 px column lands at 18 px; two lines at 24 px read on a phone (1 canvas px is about
  // 0.36 pt on a story). Leaves ctx.font set to the chosen size. Exported.
  function weekInfoLines(ctx, text, maxW, startPx, minPx, weight, family, maxLines) {
    var str = String(text || '').trim(), cap = maxLines || 2;
    if (!str) return { px: startPx, lines: [] };
    var px = startPx, lines;
    for (;;) {
      ctx.font = (weight ? weight + ' ' : '') + px + 'px ' + family;
      lines = wrapWords(ctx, str, maxW);
      var fits = lines.length <= cap && lines.every(function (ln) { return ctx.measureText(ln).width <= maxW; });
      if (fits || px <= minPx) break;
      px -= 2;
    }
    return { px: px, lines: lines.slice(0, cap) };
  }
  // The show's own artwork (thumbnail, else card image) in a rounded square with a keyline,
  // centre-cropped: every thumbnail on the site is square or 4:5, so the crop keeps the subject.
  function weekThumb(ctx, img, x, y, s, ring, mono, fallbackText) {
    ctx.save();
    roundRect(ctx, x, y, s, s, Math.round(s * 0.12)); ctx.fillStyle = ring; ctx.fill();
    var k = 4;
    roundRect(ctx, x + k, y + k, s - 2 * k, s - 2 * k, Math.round(s * 0.09)); ctx.clip();
    if (img && mono) drawMono(ctx, img, x + k, y + k, s - 2 * k, s - 2 * k);
    else if (img) drawCover(ctx, img, x + k, y + k, s - 2 * k, s - 2 * k);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(s * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((fallbackText || '?').charAt(0).toUpperCase(), x + s / 2, y + s / 2 + 3);
    }
    ctx.restore();
  }
  function weekEmpty(ctx, spec, m, color, font) {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '400 ' + (spec.format === 'story' ? 64 : 56) + 'px ' + font;
    ctx.fillText('NO SHOWS THIS WEEK', spec.w / 2, spec.h / 2 - 30);
    ctx.font = '600 34px ' + FONT_BODY;
    ctx.fillText('The calendar has the next ones', spec.w / 2, spec.h / 2 + 40);
  }

  // STYLE: Bold Type. Ink field, giant weekday words, red CTA bar.
  function paintWeekType(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 14;
    ctx.fillStyle = WEEK_INK; ctx.fillRect(0, 0, W, H);
    var y = weekLogo(ctx, spec, m, spec.keyTop + 10, story ? 108 : 88) + (story ? 30 : 20);
    y = weekHeadline(ctx, spec, m.copy.headline, y, WEEK_CREAM, story ? 124 : 104) + (story ? 26 : 18);
    if (!m.rows.length) { weekEmpty(ctx, spec, m, WEEK_YELLOW, FONT_DISPLAY); return; }
    var bandTop = y, bandBot = weekFloor(spec), gap = 8;
    var rowH = weekRowH(bandBot - bandTop, m.rows.length, gap, story ? 200 : 156);
    var startY = bandTop + Math.max(0, (bandBot - bandTop - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    m.rows.forEach(function (row, i) {
      var top = startY + i * (rowH + gap), cy = top + rowH / 2;
      if (i) { ctx.fillStyle = '#2A2A2D'; ctx.fillRect(pad, top - gap / 2, W - pad * 2, 2); }
      // show artwork on the right
      var ts = Math.round(rowH * 0.8);
      weekThumb(ctx, row.thumb, W - pad - ts, cy - ts / 2, ts, WEEK_CREAM, false, row.name);
      var leftEdge = W - pad - ts - 24;
      // day word (rowH 0.62: the name column needs the width more than the day needs the size)
      var dayPx = Math.round(rowH * 0.62);
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + dayPx + 'px ' + FONT_DISPLAY;
      ctx.fillText(row.day, pad, cy + 2);
      var dayW = ctx.measureText(row.day).width;
      ctx.fillStyle = WEEK_CREAM; ctx.font = '700 ' + Math.round(rowH * 0.2) + 'px ' + FONT_BODY;
      ctx.fillText(row.date, pad + dayW + 14, cy - rowH * 0.14);
      ctx.fillStyle = '#B9B2A6';
      if (row.time) ctx.fillText(row.time, pad + dayW + 14, cy + rowH * 0.14);
      // name, venue, then the calendar's Info line in up to two lines; the stack is centred on the row
      var nx = pad + dayW + 14 + Math.max(ctx.measureText(row.date).width, ctx.measureText(row.time || '').width) + 30;
      var nameW = Math.max(120, leftEdge - nx);
      var info = row.info ? weekInfoLines(ctx, row.info, nameW, Math.round(rowH * 0.2), 16, '500', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.3 : 0.42, subH = k ? 0.15 : 0.17, pitch = 0.21, top = cy - rowH * (nameH + subH + pitch * k) / 2;
      ctx.fillStyle = WEEK_CREAM;
      fitFont(ctx, row.name.toUpperCase(), nameW, Math.round(rowH * nameH), 24, '400', FONT_DISPLAY);
      ctx.fillText(row.name.toUpperCase(), nx, top + rowH * nameH / 2 + 2);
      ctx.fillStyle = '#B9B2A6';
      var venue = String(row.venue || '').toUpperCase();
      fitFont(ctx, venue, nameW, Math.round(rowH * subH), 16, '600', FONT_BODY);
      ctx.fillText(venue, nx, top + rowH * (nameH + subH / 2));
      if (k) {
        ctx.fillStyle = WEEK_CREAM; ctx.globalAlpha = 0.92; ctx.font = '500 ' + info.px + 'px ' + FONT_BODY;
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, nx, top + rowH * (nameH + subH + pitch * (li + 0.5))); });
        ctx.globalAlpha = 1;
      }
    });
  }

  // STYLE: Swiss timetable. Near-white paper, small caps header, red rules, mono faces.
  function paintWeekSwiss(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 16, k = SWISS_RULE;
    ctx.fillStyle = SWISS_PAPER; ctx.fillRect(0, 0, W, H);
    var top = spec.keyTop + 10;
    // header: small caps left, logo right, 4px rule
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 26px ' + FONT_BODY; swissTrack(ctx, 4);
    ctx.fillText(spaced('IN YOUR FACE COMEDY'), pad, top + 40); swissTrack(ctx, 0);
    ctx.font = '500 26px ' + FONT_BODY; ctx.fillText('Zürich · ' + weekDateLabel(m.from) + ' to ' + weekDateLabel(weekWindow(m.from).to), pad, top + 78);
    if (m.logo) { var lh = 80, lw = lh * (m.logo.width / m.logo.height); ctx.drawImage(m.logo, W - pad - lw, top + 4, lw, lh); }
    ctx.fillStyle = WEEK_INK; ctx.fillRect(pad, top + 104, W - pad * 2, k);
    var y = top + 104 + (story ? 60 : 40);
    // headline with the red circle behind its end
    var hx = m.copy.headline.charAt(0) + m.copy.headline.slice(1).toLowerCase();
    var px = story ? 108 : 88; ctx.font = '700 ' + px + 'px ' + FONT_BODY;
    var lines = wrapWords(ctx, hx, W - pad * 2);
    while (lines.length > 2 && px > 56) { px -= 4; ctx.font = '700 ' + px + 'px ' + FONT_BODY; lines = wrapWords(ctx, hx, W - pad * 2); }
    var lastW = ctx.measureText(lines[lines.length - 1]).width;
    ctx.fillStyle = WEEK_RED; ctx.beginPath();
    ctx.arc(Math.min(pad + lastW + 10, W - spec.keySide - px * 0.42), y + (lines.length - 1) * px * 1.06 + px * 0.28, px * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'left';
    lines.forEach(function (ln, i) { ctx.fillText(ln, pad, y + (i + 1) * px * 1.06 - px * 0.14); });
    y += lines.length * px * 1.06 + (story ? 40 : 26);
    if (!m.rows.length) { weekEmpty(ctx, spec, m, WEEK_INK, FONT_BODY); return; }
    ctx.fillStyle = WEEK_RED; ctx.fillRect(pad, y, W - pad * 2, k); y += k + 6;
    var gap = 6, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 180 : 146);
    m.rows.forEach(function (row, i) {
      var t = y + i * (rowH + gap), cy = t + rowH / 2;
      // show artwork right, black and white with an ink keyline like the Swiss flyer's photos
      var s = Math.round(rowH * 0.8), x = W - pad - s;
      weekThumb(ctx, row.thumb, x, cy - s / 2, s, WEEK_INK, true, row.name);
      x -= s + 8;
      var rightLimit = x + s + 8 - 24;
      // day column
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillStyle = WEEK_RED; ctx.font = '700 ' + Math.round(rowH * 0.2) + 'px ' + FONT_BODY;
      ctx.fillText(row.day.charAt(0) + row.day.slice(1).toLowerCase(), pad, cy - rowH * 0.24);
      ctx.fillStyle = WEEK_INK; ctx.font = '700 ' + Math.round(rowH * 0.44) + 'px ' + FONT_BODY;
      var dnum = String(parseInt(row.date, 10) || '');
      ctx.fillText(dnum, pad, cy + rowH * 0.14);
      var dayColW = Math.max(ctx.measureText('30').width, 70) + 26;
      // name, then the time (bold) and venue (grey) on one line, then the calendar's Info line
      // in regular ink, up to two lines, emoji stripped: the timetable stays quiet
      var tx = pad + dayColW, nameW = Math.max(120, rightLimit - tx);
      var info = row.info ? weekInfoLines(ctx, stripEmoji(row.info), nameW, Math.round(rowH * 0.19), 15, '400', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.28 : 0.3, subH = k ? 0.16 : 0.19, pitch = 0.2, top = cy - rowH * (nameH + subH + pitch * k) / 2;
      ctx.fillStyle = WEEK_INK;
      fitFont(ctx, row.name, nameW, Math.round(rowH * nameH), 22, '700', FONT_BODY);
      ctx.fillText(row.name, tx, top + rowH * nameH / 2);
      var subPx = Math.round(rowH * subH), sy = top + rowH * (nameH + subH / 2), tw = 0;
      ctx.font = '700 ' + subPx + 'px ' + FONT_BODY;
      if (row.time) { ctx.fillText(row.time, tx, sy); tw = ctx.measureText(row.time + '   ').width; }
      ctx.fillStyle = '#5A5A5E';
      fitFont(ctx, String(row.venue || ''), nameW - tw, subPx, 14, '500', FONT_BODY);
      ctx.fillText(String(row.venue || ''), tx + tw, sy);
      if (k) {
        ctx.fillStyle = WEEK_INK; ctx.font = '400 ' + info.px + 'px ' + FONT_BODY;
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, tx, top + rowH * (nameH + subH + pitch * (li + 0.5))); });
      }
      if (i < m.rows.length - 1) { ctx.fillStyle = WEEK_INK; ctx.fillRect(pad, t + rowH + gap / 2 - 1, W - pad * 2, 2); }   // rules between rows only: the last one fell 2 px under the key floor
    });
  }

  // STYLE: Ticket strip. One admission stub per show on the show's dark paper, the crowd behind.
  function paintWeekTicket(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 10;
    var P = ticketPalette('week|' + m.from);
    ctx.fillStyle = P.paper; ctx.fillRect(0, 0, W, H);
    if (m.backdrop) { ctx.save(); ctx.globalAlpha = 0.16; drawMono(ctx, m.backdrop, 0, 0, W, H); ctx.restore(); }
    var y = weekLogo(ctx, spec, m, spec.keyTop + 10, story ? 116 : 92) + (story ? 30 : 20);
    y = weekHeadline(ctx, spec, m.copy.headline, y, P.ink, story ? 120 : 100) + (story ? 26 : 16);
    if (!m.rows.length) { weekEmpty(ctx, spec, m, P.ink, FONT_DISPLAY); return; }
    var gap = 10, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 190 : 148);
    var startY = y + Math.max(0, (bandBot - y - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    var stubCream = '#FBF7EE', stubInk = '#2B2B2B';
    m.rows.forEach(function (row, i) {
      var t = startY + i * (rowH + gap), x = pad, w = W - pad * 2, cy = t + rowH / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
      ctx.fillStyle = stubCream; roundRect(ctx, x, t, w, rowH, 10); ctx.fill();
      ctx.restore();
      // day block on the left, in the paper colour
      var dayW = Math.round(rowH * 1.05);
      ctx.save(); roundRect(ctx, x, t, w, rowH, 10); ctx.clip();
      ctx.fillStyle = P.paper; ctx.fillRect(x, t, dayW, rowH);
      ctx.restore();
      // perforation between the day block and the stub
      ctx.fillStyle = stubCream;
      for (var py = t + 10; py < t + rowH - 4; py += 18) { ctx.beginPath(); ctx.arc(x + dayW, py, 5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(rowH * 0.42) + 'px ' + FONT_DISPLAY;
      ctx.fillText(row.day, x + dayW / 2, cy - rowH * 0.12);
      ctx.font = '700 ' + Math.round(rowH * 0.18) + 'px ' + FONT_BODY;
      ctx.fillText(row.date, x + dayW / 2, cy + rowH * 0.24);
      // show artwork on the right, ink frame, mono like the ticket flyer's prints
      var s = Math.round(rowH * 0.76), fx = x + w - 16 - s;
      weekThumb(ctx, row.thumb, fx, cy - s / 2, s, stubInk, true, row.name);
      fx -= s + 8;
      var rightLimit = fx + s + 8 - 20;
      // name at the top of the stub, the time and venue under it, then the calendar's Info line
      // as the stub's small print in up to two lines (no serial: it read as noise)
      var nx = x + dayW + 22, nameW = Math.max(120, rightLimit - nx);
      ctx.textAlign = 'left';
      var info = row.info ? weekInfoLines(ctx, row.info, nameW, Math.round(rowH * 0.2), 16, '500', FONT_BODY) : { lines: [] };
      var three = info.lines.length > 0;
      ctx.fillStyle = stubInk;
      fitFont(ctx, row.name.toUpperCase(), nameW, Math.round(rowH * (three ? 0.3 : 0.38)), 22, '400', FONT_DISPLAY);
      ctx.fillText(row.name.toUpperCase(), nx, t + rowH * (three ? 0.22 : 0.38));
      var sub = [row.time, row.venue].filter(Boolean).join(' · ').toUpperCase();
      ctx.fillStyle = P.paper === '#2B2B2B' ? '#C43E33' : P.paper;
      fitFont(ctx, sub, nameW, Math.round(rowH * (three ? 0.15 : 0.16)), 14, '700', FONT_BODY);
      ctx.fillText(sub, nx, t + rowH * (three ? 0.45 : 0.7));
      if (three) {
        ctx.fillStyle = stubInk; ctx.globalAlpha = 0.85; ctx.font = '500 ' + info.px + 'px ' + FONT_BODY;
        var ly = t + rowH * (info.lines.length > 1 ? 0.64 : 0.74);
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, nx, ly + li * rowH * 0.21); });
        ctx.globalAlpha = 1;
      }
    });
  }

  // Polaroid for a show: the show's own artwork, the show name as caption, a yellow day tag
  // pinned to the corner. Own caption logic: firstName() would cut "Comedy Brew".
  function drawWeekPolaroid(ctx, row, cx, topY, w, tilt) {
    // Taller top border than a real polaroid: the day tag sits on the frame, never on the artwork.
    var frame = Math.round(w * 0.06), topF = Math.round(w * 0.17), photo = w - frame * 2, capH = Math.round(w * 0.24), h = topF + photo + capH;
    ctx.save();
    ctx.translate(cx, topY + h / 2); ctx.rotate(tilt * Math.PI / 180);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#FFF8EE'; roundRect(ctx, -w / 2, -h / 2, w, h, 8); ctx.fill();
    ctx.shadowColor = 'transparent';
    var px = -w / 2 + frame, py = -h / 2 + topF;
    ctx.save(); roundRect(ctx, px, py, photo, photo, 4); ctx.clip();
    ctx.fillStyle = WEEK_INK; ctx.fillRect(px, py, photo, photo);
    if (row.thumb) drawCover(ctx, row.thumb, px, py, photo, photo);
    else {
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(photo * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((row.name || '?').charAt(0).toUpperCase(), px + photo / 2, py + photo / 2 + 4);
    }
    ctx.restore();
    // caption: the show name, fitted whole
    var cap = row.name.toUpperCase();
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fitFont(ctx, cap, photo, Math.round(capH * 0.5), 16, '', FONT_ACCENT);
    var capY = -h / 2 + topF + photo;
    if (ctx.measureText(cap).width > photo) {
      // Long show name on a small card: two lines take the whole caption band, no sub line.
      ctx.font = Math.round(capH * 0.36) + 'px ' + FONT_ACCENT;
      var cl = wrapWords(ctx, cap, photo).slice(0, 2);
      cl.forEach(function (ln, li) { ctx.fillText(ln, 0, capY + capH * (cl.length === 1 ? 0.5 : 0.3 + li * 0.42)); });
    } else {
      ctx.fillText(cap, 0, capY + capH * 0.42);
      var sub = [row.time, row.venue].filter(Boolean).join(' · ');
      ctx.fillStyle = '#5A5A5E';
      fitFont(ctx, sub, photo, Math.round(capH * 0.2), 11, '600', FONT_BODY);
      ctx.fillText(sub, 0, capY + capH * 0.8);
    }
    // day tag, yellow, on the top border, a touch askew
    var tag = row.day + ' ' + parseInt(row.date, 10);
    ctx.font = '700 ' + Math.round(w * 0.09) + 'px ' + FONT_BODY;
    var tw = ctx.measureText(tag).width + 28, th = Math.round(w * 0.12);
    ctx.save(); ctx.translate(-w / 2 + frame + 2, -h / 2 + (topF - th) / 2 + 2); ctx.rotate(-3 * Math.PI / 180);
    ctx.fillStyle = WEEK_YELLOW; roundRect(ctx, 0, 0, tw, th, 6); ctx.fill();
    ctx.fillStyle = WEEK_INK; ctx.fillText(tag, tw / 2, th / 2 + 1);
    ctx.restore();
    ctx.restore();
    return h;
  }

  // STYLE: Polaroid wall. Dark field, one polaroid per show in a grid, yellow marker headline.
  function paintWeekPolaroid(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1A1A1D'); g.addColorStop(1, '#2A2A2D');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W / 2, H * 0.45, 50, W / 2, H * 0.45, H * 0.7);
    rg.addColorStop(0, 'rgba(183,28,28,0.28)'); rg.addColorStop(1, 'rgba(183,28,28,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    var y = weekLogo(ctx, spec, m, spec.keyTop + 10, story ? 130 : 100) + (story ? 30 : 18);
    y = weekHeadline(ctx, spec, m.copy.headline, y, WEEK_YELLOW, story ? 124 : 100) + (story ? 26 : 16);
    if (!m.rows.length) { weekEmpty(ctx, spec, m, WEEK_CREAM, FONT_DISPLAY); return; }
    var n = m.rows.length, bandTop = y, bandBot = weekFloor(spec), bandH = bandBot - bandTop, bandW = W - (spec.keySide + 18) * 2;   // tilted corners stay inside the sides
    var ratio = 1.47, gap = 24, best = 0, cols = 1, rows = n;
    for (var c = 1; c <= Math.min(n, 4); c++) {
      var rws = Math.ceil(n / c), bw = (bandW - gap * (c - 1)) / c, bh = (bandH - gap * (rws - 1)) / (rws * ratio);
      var cand = Math.min(bw, bh, story ? 520 : 420);
      if (cand > best) { best = cand; cols = c; rows = rws; }
    }
    var w = best, h = w * ratio, gridH = rows * h + (rows - 1) * gap;
    var startY = bandTop + Math.max(0, (bandH - gridH) / 2);
    for (var r = 0; r < rows; r++) {
      var items = m.rows.slice(r * cols, (r + 1) * cols);
      var rowW = items.length * w + (items.length - 1) * gap, x0 = W / 2 - rowW / 2;
      for (var i = 0; i < items.length; i++) {
        var idx = r * cols + i;
        drawWeekPolaroid(ctx, items[i], x0 + i * (w + gap) + w / 2, startY + r * (h + gap), w, TILTS[idx % TILTS.length]);
      }
    }
  }

  // STYLE: Lava list. The Lava Lamp flyer's field (ink warming to red-deep, stars, glowing
  // blobs seeded from the window) carrying a list: each event is a wobbly hot blob with the
  // weekday and date, the show name in cream on a smoked-glass pill, the artwork in a space
  // helmet. Blobs stay out of the headline band; the pills dim whatever swims behind a row.
  function weekLavaTitle(ctx, spec, text, topY, startPx) {
    var maxW = spec.w - (spec.keySide + 20) * 2, px = startPx, lines;
    while (px >= 48) {
      ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY;
      lines = wrapWords(ctx, text, maxW);
      if (lines.length <= 2) break;
      px -= 4;
    }
    var lineH = px * 1.04, off = Math.max(6, Math.round(px * 0.06)), cx = spec.w / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach(function (ln, i) {
      var y = topY + (i + 1) * lineH - lineH * 0.16;
      ctx.fillStyle = '#B71C1C'; ctx.fillText(ln, cx + off * 2, y + off * 2);
      ctx.fillStyle = WEEK_INK; ctx.fillText(ln, cx + off, y + off);
      ctx.fillStyle = WEEK_YELLOW; ctx.fillText(ln, cx, y);
    });
    return topY + lines.length * lineH;
  }
  // Artwork in a space helmet: cream rim, the print, a warm tint low, a highlight arc high left.
  function weekHelmet(ctx, img, cx, cy, r, fallbackText) {
    var ri = r - 6;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = WEEK_CREAM; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.arc(cx, cy, ri, 0, Math.PI * 2); ctx.clip();
    if (img) drawCover(ctx, img, cx - ri, cy - ri, 2 * ri, 2 * ri);
    else {
      ctx.fillStyle = '#2A2A2D'; ctx.fillRect(cx - ri, cy - ri, 2 * ri, 2 * ri);
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(ri) + 'px ' + FONT_DISPLAY;
      ctx.fillText((fallbackText || '?').charAt(0).toUpperCase(), cx, cy + 3);
    }
    var tint = ctx.createLinearGradient(0, cy - ri, 0, cy + ri);
    tint.addColorStop(0, 'rgba(255,243,224,0)'); tint.addColorStop(1, 'rgba(183,28,28,0.35)');
    ctx.fillStyle = tint; ctx.fillRect(cx - ri, cy - ri, 2 * ri, 2 * ri);
    ctx.strokeStyle = 'rgba(255,248,238,0.85)'; ctx.lineWidth = Math.max(4, ri * 0.09); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, ri * 0.78, Math.PI * 1.15, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
  }
  function paintWeekLava(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 14, key = 'week|' + m.from;
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0F0F10'); g.addColorStop(0.55, '#2A2A2D'); g.addColorStop(1, '#B71C1C');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    lavaStars(ctx, key, W, H);
    // measure the headline band first so the blobs stay out of it (the fitter only shrinks)
    var logoH = story ? 120 : 96, headPx = story ? 132 : 108;
    var headTop = spec.keyTop + 10 + logoH + (story ? 30 : 20);
    ctx.font = '400 ' + headPx + 'px ' + FONT_DISPLAY;
    var headLines = Math.min(2, wrapWords(ctx, m.copy.headline, W - (spec.keySide + 20) * 2).length);
    var headBottom = headTop + headLines * headPx * 1.04;
    lavaBlobs(ctx, lavaSeeds(key, W, H, [{ top: spec.keyTop - 20, bottom: headBottom + 10 }]));
    var y = weekLogo(ctx, spec, m, spec.keyTop + 10, logoH) + (story ? 30 : 20);
    y = weekLavaTitle(ctx, spec, m.copy.headline, y, headPx) + (story ? 34 : 22);
    if (!m.rows.length) { weekEmpty(ctx, spec, m, WEEK_YELLOW, FONT_DISPLAY); return; }
    var gap = 10, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 190 : 148);
    var startY = y + Math.max(0, (bandBot - y - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    var n = ticketHash(key + '|dayblobs');
    function rnd() { n = (n * 1103515245 + 12345) >>> 0; return (n >>> 8) / 16777216; }
    m.rows.forEach(function (row, i) {
      var t = startY + i * (rowH + gap), cy = t + rowH / 2;
      var br = rowH * 0.5, bx = pad + br;
      // smoked-glass pill from the blob's middle to the right margin
      var pillH = rowH * 0.92;
      ctx.fillStyle = 'rgba(15,15,16,0.78)'; roundRect(ctx, bx, cy - pillH / 2, W - pad - bx, pillH, pillH / 2); ctx.fill();
      // the day: a hot blob, its wobble seeded per window and row
      var b = { x: bx, y: cy, r: br * 0.9, wobble: 0.07 + rnd() * 0.07, phase: rnd() * Math.PI * 2, hot: true };
      ctx.save();
      ctx.shadowColor = 'rgba(255,179,0,0.55)'; ctx.shadowBlur = br * 0.5;
      var bg = ctx.createRadialGradient(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r * 1.15);
      bg.addColorStop(0, '#FFD54F'); bg.addColorStop(0.55, '#FFB300'); bg.addColorStop(1, '#E53935');
      ctx.fillStyle = bg; blobPath(ctx, b); ctx.fill();
      ctx.restore();
      ctx.fillStyle = WEEK_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(br * 0.62) + 'px ' + FONT_DISPLAY;
      ctx.fillText(row.day, bx, cy - br * 0.16);
      ctx.font = '700 ' + Math.round(br * 0.28) + 'px ' + FONT_BODY;
      ctx.fillText(row.date, bx, cy + br * 0.36);
      // artwork in a helmet on the right
      var hr = pillH * 0.44, hx = W - pad - 10 - hr;
      weekHelmet(ctx, row.thumb, hx, cy, hr, row.name);
      // name, the time and venue, then the calendar's Info line in up to two lines, centred on the pill
      var nx = bx + br + 22, nameW = Math.max(120, hx - hr - 18 - nx);
      var info = row.info ? weekInfoLines(ctx, row.info, nameW, Math.round(pillH * 0.2), 16, '500', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.32 : 0.42, subH = k ? 0.16 : 0.18, pitch = 0.22, top = cy - pillH * (nameH + subH + pitch * k) / 2;
      ctx.textAlign = 'left'; ctx.fillStyle = WEEK_CREAM;
      fitFont(ctx, row.name.toUpperCase(), nameW, Math.round(pillH * nameH), 22, '400', FONT_DISPLAY);
      ctx.fillText(row.name.toUpperCase(), nx, top + pillH * nameH / 2 + 2);
      var sub = [row.time, row.venue].filter(Boolean).join(' · ').toUpperCase();
      ctx.fillStyle = WEEK_YELLOW;
      fitFont(ctx, sub, nameW, Math.round(pillH * subH), 14, '700', FONT_BODY);
      ctx.fillText(sub, nx, top + pillH * (nameH + subH / 2));
      if (k) {
        ctx.fillStyle = WEEK_CREAM; ctx.globalAlpha = 0.92; ctx.font = '500 ' + info.px + 'px ' + FONT_BODY;
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, nx, top + pillH * (nameH + subH + pitch * (li + 0.5))); });
        ctx.globalAlpha = 1;
      }
    });
  }

  // STYLE: Comic page. Newsprint with a faint red dot screen, a yellow masthead with the
  // headline as the issue title (ink face, red offset) and the ISO week as the issue number,
  // then one bordered panel per event: the artwork as the drawing, a yellow caption box with
  // the when and where, a speech balloon with the show name lettered in the marker face.
  // ISO 8601 week number of a YYYY-MM-DD date (the comic's issue number). Pure; exported.
  function weekIsoWeek(dateStr) {
    var d = parseYmd(dateStr);
    if (!d) return 0;
    var u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    u.setUTCDate(u.getUTCDate() - ((u.getUTCDay() + 6) % 7) + 3);   // the Thursday of this week
    var thu = new Date(Date.UTC(u.getUTCFullYear(), 0, 4));
    thu.setUTCDate(thu.getUTCDate() - ((thu.getUTCDay() + 6) % 7) + 3);   // the Thursday of week 1
    return 1 + Math.round((u - thu) / 604800000);
  }
  // Panel rows for n events: a splash panel over the grid when the count is odd, three
  // across at most. Returns the panel count per row, summing to n. Pure; exported.
  function weekComicLayout(n) {
    n = Math.max(0, n | 0);
    var table = { 0: [], 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [1, 2, 2], 6: [2, 2, 2], 7: [1, 3, 3], 8: [2, 3, 3], 9: [3, 3, 3] };
    if (table[n]) return table[n];
    var out = [n % 3 || 3], sum = out[0];
    while (sum < n) { out.push(3); sum += 3; }
    return out;
  }
  var COMIC_PAPER = '#EFE7CF';
  function comicDots(ctx, W, H, color, alpha, pitch, r) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color;
    for (var y = 0, ri = 0; y < H; y += pitch, ri++) {
      for (var x = (ri % 2) * pitch / 2; x < W; x += pitch) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.restore();
  }
  // Speech balloon anchored by its bottom-right corner; the tail points down-left into the
  // drawing. Text in the marker face, up to two lines.
  function comicBalloon(ctx, text, right, bottom, maxTextW, startPx, minPx) {
    var px = fitFont(ctx, text, maxTextW, startPx, minPx, '', FONT_ACCENT), lines = [text];
    if (ctx.measureText(text).width > maxTextW) { ctx.font = px + 'px ' + FONT_ACCENT; lines = wrapWords(ctx, text, maxTextW).slice(0, 2); }
    var tw = 0; lines.forEach(function (ln) { tw = Math.max(tw, ctx.measureText(ln).width); });
    // a rounder balloon than the text box: comic lettering sits inside an oval with air around it
    var bw = tw + px * 1.6, bh = lines.length * px * 1.15 + px * 1.1;
    var rx = bw / 2, ry = bh / 2, cx = right - rx, cy = bottom - px * 0.7 - ry;
    // tail: leaves the rim between two angles low left, tip below and to the left
    var a1 = Math.PI * 0.60, a2 = Math.PI * 0.72, tx = cx - rx * 0.6, ty = cy + ry + px * 0.6;
    ctx.save();
    ctx.lineWidth = 4; ctx.strokeStyle = WEEK_INK; ctx.fillStyle = '#FFFFFF'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, a2, a1 + Math.PI * 2);   // the rim, leaving a gap for the tail
    ctx.lineTo(tx, ty);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = px + 'px ' + FONT_ACCENT;
    lines.forEach(function (ln, i) { ctx.fillText(ln, cx, cy + (i - (lines.length - 1) / 2) * px * 1.15 + 2); });
    ctx.restore();
    return { top: cy - ry, left: cx - rx };
  }
  function drawWeekPanel(ctx, row, x, y, w, h) {
    var k = 8, small = w < 420;
    ctx.fillStyle = WEEK_INK; ctx.fillRect(x, y, w, h);
    ctx.save(); ctx.beginPath(); ctx.rect(x + k, y + k, w - 2 * k, h - 2 * k); ctx.clip();
    ctx.fillStyle = '#2A2A2D'; ctx.fillRect(x, y, w, h);
    if (row.thumb) drawCover(ctx, row.thumb, x + k, y + k, w - 2 * k, h - 2 * k);
    else {
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(Math.min(w, h) * 0.5) + 'px ' + FONT_DISPLAY;
      ctx.fillText((row.name || '?').charAt(0).toUpperCase(), x + w / 2, y + h / 2 + 4);
    }
    // caption box, top left, flush to the border
    var l1 = row.day + ' ' + row.date, l2 = [row.time, row.venue].filter(Boolean).join(' · ').toUpperCase();
    var p1 = small ? 24 : 30, p2 = small ? 17 : 21, padc = small ? 10 : 14, maxBw = w - 2 * k - 16;
    ctx.font = '800 ' + p1 + 'px ' + FONT_BODY; var w1 = ctx.measureText(l1).width;
    p2 = fitFont(ctx, l2, maxBw - padc * 2, p2, 12, '700', FONT_BODY); var w2 = ctx.measureText(l2).width;
    var bw = Math.min(maxBw, Math.max(w1, w2) + padc * 2), bh = p1 + (l2 ? p2 + 6 : 0) + padc * 2 - 4;
    ctx.fillStyle = WEEK_INK; ctx.fillRect(x + k, y + k, bw + 4, bh + 4);
    ctx.fillStyle = WEEK_YELLOW; ctx.fillRect(x + k, y + k, bw, bh);
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '800 ' + p1 + 'px ' + FONT_BODY; ctx.fillText(l1, x + k + padc, y + k + padc - 2 + p1 * 0.82);
    if (l2) { ctx.font = '700 ' + p2 + 'px ' + FONT_BODY; ctx.fillText(l2, x + k + padc, y + k + padc + p1 + 2 + p2 * 0.82); }
    // the balloon, bottom right, kept clear of the caption box
    comicBalloon(ctx, row.name, x + w - k - 10, y + h - k - 10, Math.min(w * 0.62, 520), small ? 32 : 46, 18);
    if (row.info && w >= 800) {   // a splash panel has room for a second caption box with the calendar's Info line
      var cp = 22, cpad = 12; ctx.font = '700 ' + cp + 'px ' + FONT_BODY; cp = fitFont(ctx, row.info, w * 0.45 - cpad * 2, cp, 14, '700', FONT_BODY);
      var cw = ctx.measureText(row.info).width + cpad * 2, chh = cp + cpad * 2 - 4;
      ctx.fillStyle = WEEK_INK; ctx.fillRect(x + k, y + h - k - chh - 4, cw + 4, chh + 4);
      ctx.fillStyle = WEEK_YELLOW; ctx.fillRect(x + k, y + h - k - chh, cw, chh);
      ctx.fillStyle = WEEK_INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(row.info, x + k + cpad, y + h - k - chh + cpad - 2 + cp * 0.82);
    }
    ctx.restore();
  }
  function paintWeekComic(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 12, k = 6;
    ctx.fillStyle = COMIC_PAPER; ctx.fillRect(0, 0, W, H);
    comicDots(ctx, W, H, WEEK_RED, 0.09, 20, 3);
    // masthead: yellow banner in an ink frame; a strip with the logo and the issue line, a rule, the title
    var top = spec.keyTop + 8, mhH = story ? 224 : 176, stripH = story ? 68 : 56, win = weekWindow(m.from);
    ctx.fillStyle = WEEK_INK; ctx.fillRect(pad - k, top - k, W - pad * 2 + k * 2, mhH + k * 2);
    ctx.fillStyle = WEEK_YELLOW; ctx.fillRect(pad, top, W - pad * 2, mhH);
    if (m.logo) { var lh = stripH - 20, lw = lh * (m.logo.width / m.logo.height); ctx.drawImage(m.logo, pad + 16, top + 10, lw, lh); }
    ctx.fillStyle = WEEK_INK; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.font = '800 ' + (story ? 24 : 21) + 'px ' + FONT_BODY;
    ctx.fillText('Nº ' + weekIsoWeek(m.from) + '  ·  ZÜRICH  ·  ' + weekDateLabel(m.from) + ' TO ' + weekDateLabel(win.to), W - pad - 16, top + stripH / 2);
    ctx.fillRect(pad, top + stripH, W - pad * 2, 4);
    // the title: Anton, ink face over a red offset, at most two lines in the banner
    var titleTop = top + stripH + 8, avail = mhH - stripH - 16, maxW = W - pad * 2 - 40;
    var px = story ? 128 : 100, lines;
    for (;;) {
      ctx.font = '400 ' + px + 'px ' + FONT_DISPLAY;
      lines = wrapWords(ctx, m.copy.headline, maxW);
      if ((lines.length <= 2 && lines.length * px * 1.0 <= avail) || px <= 48) break;
      px -= 4;
    }
    var lineH = px * 1.0, blockTop = titleTop + (avail - lines.length * lineH) / 2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    lines.forEach(function (ln, i) {
      var y = blockTop + (i + 1) * lineH - lineH * 0.16;
      ctx.fillStyle = WEEK_RED; ctx.fillText(ln, W / 2 + 7, y + 7);
      ctx.fillStyle = WEEK_INK; ctx.fillText(ln, W / 2, y);
    });
    var y0 = top + mhH + k + (story ? 28 : 20), gutter = 18, bandBot = weekFloor(spec);
    if (!m.rows.length) {
      // one empty panel with the news in a balloon
      var eh = Math.min(bandBot - y0, story ? 520 : 400);
      ctx.fillStyle = WEEK_INK; ctx.fillRect(pad, y0, W - pad * 2, eh);
      ctx.fillStyle = COMIC_PAPER; ctx.fillRect(pad + 8, y0 + 8, W - pad * 2 - 16, eh - 16);
      comicBalloon(ctx, 'NO SHOWS THIS WEEK', W / 2 + 300, y0 + eh / 2 + 60, 600, 56, 24);
      ctx.fillStyle = WEEK_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 28px ' + FONT_BODY; ctx.fillText('The calendar has the next ones', W / 2, y0 + eh - 40);
      return;
    }
    // panel sizes follow the weights: within a row the widths, across rows the heights
    var layout = weekComicLayout(m.rows.length), rows = layout.length, idx = 0;
    var rowItems = layout.map(function (cols) { var it = m.rows.slice(idx, idx + cols); idx += cols; return it; });
    var rowW = rowItems.map(function (it) { return it.reduce(function (a, row) { return a + weekComicWeight(row); }, 0) / it.length; });
    var sumW = rowW.reduce(function (a, b) { return a + b; }, 0);
    var bandH = Math.min(bandBot - y0, rows * (story ? 560 : 430) + gutter * (rows - 1)) - gutter * (rows - 1);
    var yy = y0;
    rowItems.forEach(function (it, r) {
      var ph = bandH * rowW[r] / sumW, tot = it.reduce(function (a, row) { return a + weekComicWeight(row); }, 0), xx = pad;
      it.forEach(function (row) {
        var pw = (W - pad * 2 - gutter * (it.length - 1)) * weekComicWeight(row) / tot;
        drawWeekPanel(ctx, row, xx, yy, pw, ph);
        xx += pw + gutter;
      });
      yy += ph + gutter;
    });
  }

  // STYLE: Departures board. A split-flap board (the kind Zürich HB used to have): a dark
  // casing, one tall tile per character (Anton, condensed) with the split line across its middle, cream glyphs,
  // the headline in yellow tiles, a few tiles caught mid-flip so it reads as a machine. Per
  // event a large tile row with the show name, a smaller dim row with the when and where,
  // and the artwork on a split tile at the right.
  var FLAP_FACE = '#1E1E22';
  function flapTile(ctx, ch, x, y, w, h, color, prev) {
    var r = Math.max(3, w * 0.09);
    ctx.fillStyle = '#0A0A0B'; roundRect(ctx, x, y, w, h, r); ctx.fill();
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#2C2C31'); g.addColorStop(0.5, '#222226'); g.addColorStop(0.5, '#161619'); g.addColorStop(1, FLAP_FACE);
    ctx.fillStyle = g; roundRect(ctx, x + 1, y + 1, w - 2, h - 2, r); ctx.fill();
    if (ch && ch !== ' ') {
      ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(h * 0.8) + 'px ' + FONT_DISPLAY;   // condensed glyphs: tall tiles stay legible at 21 tiles across
      if (prev) {
        // mid-flip: the top half already shows the new glyph, the lower flap still carries
        // the old one, squashed as it swings
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h / 2); ctx.clip(); ctx.fillText(ch, x + w / 2, y + h / 2 + 1); ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.rect(x, y + h / 2, w, h / 2); ctx.clip();
        ctx.translate(x + w / 2, y + h / 2); ctx.scale(1, 0.5); ctx.globalAlpha = 0.75;
        ctx.fillText(prev, 0, 2); ctx.restore();
        ctx.fillStyle = 'rgba(255,243,224,0.3)'; ctx.fillRect(x + 2, y + h / 2, w - 4, 2);
      } else ctx.fillText(ch, x + w / 2, y + h / 2 + 1);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fillRect(x, y + h / 2 - 1, w, 2);
  }
  // A row of tiles for text, left-aligned at x. rnd drives the mid-flip tiles. Returns the end x.
  function flapRow(ctx, text, x, y, w, h, gap, color, rnd) {
    var chars = String(text).toUpperCase().split(''), AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    chars.forEach(function (ch, i) {
      var prev = (rnd && /[A-Z0-9]/.test(ch) && rnd() < 0.06) ? AZ.charAt(Math.floor(rnd() * 26)) : '';
      flapTile(ctx, ch, x + i * (w + gap), y, w, h, color, prev);
    });
    return x + chars.length * (w + gap) - gap;
  }
  // A show name on the board: one line up to 20 tiles (the width is the literal: exported helpers cannot read vars below the test seam), else two lines split at a word
  // boundary (a long name must not shrink every other row). Pure; exported.
  function flapLines(name) {
    var s = String(name || '').toUpperCase();
    if (s.length <= 20) return [s];
    var words = s.split(' '), a = '', b = '';
    words.forEach(function (w) { if (!b && (a + ' ' + w).trim().length <= 20) a = (a + ' ' + w).trim(); else b = (b + ' ' + w).trim(); });
    if (!a) { a = b.slice(0, 20); b = b.slice(20); }
    return b ? [a, b] : [a];
  }
  // Tile width that lets `len` tiles fit in availW at the given gap, never above base.
  function flapFit(len, availW, base, gap, min) { return Math.max(min, Math.min(base, (availW + gap) / Math.max(1, len) - gap)); }
  // The artwork as a flap: a square tile, the print inset, the split across its middle.
  function flapArt(ctx, img, x, y, s, fallbackText) {
    ctx.fillStyle = '#0A0A0B'; roundRect(ctx, x, y, s, s, Math.max(3, s * 0.06)); ctx.fill();
    ctx.save(); roundRect(ctx, x + 3, y + 3, s - 6, s - 6, Math.max(2, s * 0.05)); ctx.clip();
    if (img) drawCover(ctx, img, x + 3, y + 3, s - 6, s - 6);
    else {
      ctx.fillStyle = FLAP_FACE; ctx.fillRect(x, y, s, s);
      ctx.fillStyle = WEEK_YELLOW; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + Math.round(s * 0.5) + 'px ' + FONT_BODY;
      ctx.fillText((fallbackText || '?').charAt(0).toUpperCase(), x + s / 2, y + s / 2 + 2);
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fillRect(x, y + s / 2 - 1, s, 2);
    ctx.fillStyle = 'rgba(255,243,224,0.18)'; ctx.fillRect(x + 3, y + s / 2 + 1, s - 6, 1);
  }
  function paintWeekFlap(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 14, win = weekWindow(m.from);
    ctx.fillStyle = WEEK_INK; ctx.fillRect(0, 0, W, H);
    var n = ticketHash('week|' + m.from + '|flaps');
    function rnd() { n = (n * 1103515245 + 12345) >>> 0; return (n >>> 8) / 16777216; }
    var y = weekLogo(ctx, spec, m, spec.keyTop + 10, story ? 110 : 88) + (story ? 26 : 18);
    // the casing: a slightly lighter panel with a bevelled edge, from here to the key floor
    var caseTop = y, caseBot = weekFloor(spec) + 12;
    ctx.fillStyle = '#2A2A2D'; roundRect(ctx, pad - 14, caseTop, W - (pad - 14) * 2, caseBot - caseTop, 14); ctx.fill();
    ctx.fillStyle = '#151518'; roundRect(ctx, pad - 10, caseTop + 4, W - (pad - 10) * 2, caseBot - caseTop - 8, 12); ctx.fill();
    y += story ? 22 : 16;
    // board header line: small yellow caps, the week number at the right
    ctx.fillStyle = WEEK_YELLOW; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + (story ? 22 : 19) + 'px ' + FONT_BODY; swissTrack(ctx, 3);
    ctx.textAlign = 'left'; ctx.fillText('ABFAHRT · DEPARTURES', pad, y + 12);
    ctx.textAlign = 'right'; ctx.fillText('WOCHE ' + weekIsoWeek(m.from) + ' · ' + weekDateLabel(m.from) + ' TO ' + weekDateLabel(win.to), W - pad, y + 12);
    swissTrack(ctx, 0);
    y += story ? 44 : 36;
    // the headline in yellow tiles, wrapped by tile count
    var availW = W - pad * 2, hGap = 4, hBase = story ? 56 : 46;
    var words = m.copy.headline.toUpperCase().split(' '), hLines = [], cur = '';
    var perLine = Math.floor((availW + hGap) / ((story ? 36 : 32) + hGap));   // shrink the tiles before wrapping; wrap only past ~23 tiles
    words.forEach(function (wd) { var t = cur ? cur + ' ' + wd : wd; if (t.length <= perLine || !cur) cur = t; else { hLines.push(cur); cur = wd; } });
    if (cur) hLines.push(cur);
    hLines.forEach(function (ln) {
      var tw = flapFit(ln.length, availW, hBase, hGap, 16), th = Math.round(tw * 1.75);
      flapRow(ctx, ln, pad, y, tw, th, hGap, WEEK_YELLOW, rnd);
      y += th + 6;
    });
    y += story ? 22 : 14;
    ctx.fillStyle = '#2A2A2D'; ctx.fillRect(pad, y, availW, 2); y += story ? 20 : 14;
    var bandBot = weekFloor(spec);
    if (!m.rows.length) {
      var ew = flapFit(18, availW, 44, 4, 16), eh = Math.round(ew * 1.75);
      flapRow(ctx, 'NO SHOWS THIS WEEK', pad, y + 20, ew, eh, 4, WEEK_CREAM, null);
      var sw = flapFit(30, availW, 26, 3, 12);
      flapRow(ctx, 'THE CALENDAR HAS THE NEXT ONES', pad, y + 20 + eh + 12, sw, Math.round(sw * 1.75), 3, '#C9C2B6', null);
      return;
    }
    // row geometry: base tile sizes scaled to fill the band, capped by the longest lines
    var big = story ? 38 : 32, bGap = 3, small = story ? 27 : 23, sGap = 2, artPad = 18;
    var longest = 0, longestSub = 0;
    // The sub row keeps its tiles legible: when day, time and venue would need more tiles
    // than fit at the small size, the venue is left off (the board abbreviates, it never shrinks).
    var maxSub = Math.floor((availW - Math.round(big * 1.75) - 6 - Math.round(small * 1.75) - artPad + sGap) / (small + sGap));
    var names = m.rows.map(function (row) { return flapLines(row.name); }), extra = 0;
    var subs = m.rows.map(function (row, i) {
      var s = [row.day + ' ' + parseInt(row.date, 10), row.time, row.venue].filter(Boolean).join(' · ').toUpperCase();
      if (s.length > maxSub) s = [row.day + ' ' + row.date, row.time].filter(Boolean).join(' · ').toUpperCase();
      names[i].forEach(function (ln) { longest = Math.max(longest, ln.length); });
      if (names[i].length > 1) extra++;
      longestSub = Math.max(longestSub, s.length);
      return s;
    });
    var rowGap = story ? 18 : 14, baseRow = Math.round(big * 1.75) + 6 + Math.round(small * 1.75);
    var kH = (bandBot - y - rowGap * (m.rows.length - 1)) / (m.rows.length * (baseRow + 4) + extra * (Math.round(big * 1.75) + 4));
    var artS0 = baseRow, textW = availW - artS0 - artPad;
    var kW = Math.min((textW + bGap) / (longest * (big + bGap)), (textW + sGap) / (longestSub * (small + sGap)));
    var kk = Math.max(0.55, Math.min(1.5, kH, kW));
    var bw = Math.round(big * kk), bh = Math.round(bw * 1.75), sw2 = Math.round(small * kk), sh = Math.round(sw2 * 1.75);
    var artS = bh + 6 + sh, nR = m.rows.length;
    var heights = names.map(function (ls) { return ls.length * bh + (ls.length - 1) * 4 + 6 + sh; });
    var total = heights.reduce(function (a, b) { return a + b; }, 0);
    // when the width, not the height, capped the tiles, spread the rows over the board instead of leaving slack
    if (nR > 1) rowGap = Math.min(rowGap * 2.6, Math.max(rowGap, (bandBot - y - total) / (nR - 1)));
    var t = y + Math.max(0, (bandBot - y - (total + rowGap * (nR - 1))) / 2);
    m.rows.forEach(function (row, i) {
      names[i].forEach(function (ln, li) { flapRow(ctx, ln, pad, t + li * (bh + 4), bw, bh, bGap, WEEK_CREAM, null); });   // never mid-flip inside a name, date or time
      flapRow(ctx, subs[i], pad, t + heights[i] - sh, sw2, sh, sGap, '#C9C2B6', null);
      flapArt(ctx, row.thumb, W - pad - artS, t, artS, row.name);
      t += heights[i] + rowGap;
    });
  }

  // STYLE: Station board. The look of the Swiss station general display boards, drawn from
  // the reference graphic: an indigo board on a black surround, a red notice banner with a
  // pictogram box and a bold lead-in, a light grey column strip, white rows with the type in
  // a white box, thin white separators, a Hinweis column with red boxes. Here the weekday is
  // the type, the show the destination, the venue the via, the date the Gleis, "15 Sept" the
  // Hinweis with a red Heute / Morgen box for the story day and the day after, and the show's
  // tagline the yellow info line under the row. No prices, no artwork: the reference has none.
  var STATION_BLUE = '#2D3184', STATION_GREY = '#D6D6D6';
  function paintWeekStation(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', win = weekWindow(m.from);
    ctx.fillStyle = WEEK_INK; ctx.fillRect(0, 0, W, H);
    var y = weekLogo(ctx, spec, m, spec.keyTop + 6, story ? 100 : 80) + (story ? 22 : 16);
    // the board rectangle, inside the key sides, down to just past the key floor
    var bx = spec.keySide + 4, bw = W - bx * 2, bTop = y, bBot = weekFloor(spec) + 10;
    ctx.fillStyle = STATION_BLUE; ctx.fillRect(bx, bTop, bw, bBot - bTop);
    var pad = bx + 14, innerW = W - pad * 2;
    // red notice banner: pictogram box left, bold lead-in then the rest in regular
    var banH = story ? 168 : 140;
    ctx.fillStyle = WEEK_RED; ctx.fillRect(bx, y, bw, banH);
    var pb = Math.round(banH * 0.42), px0 = pad, py0 = y + (banH - pb) / 2;
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.strokeRect(px0, py0, pb, pb);
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '400 ' + Math.round(pb * 0.7) + 'px ' + FONT_DISPLAY; ctx.fillText('★', px0 + pb / 2, py0 + pb / 2 + 2);
    var tx = px0 + pb + 22, tw = W - pad - tx;
    var lead = m.copy.headline.charAt(0) + m.copy.headline.slice(1).toLowerCase() + ':';
    var rest = (/\d/.test(m.copy.headline) ? '' : m.n + ' show' + (m.n === 1 ? '' : 's') + ' in ') + 'Zürich, ' + weekDateNice(m.from) + ' to ' + weekDateNice(win.to) + '.';   // headlines that carry the count do not repeat it
    var bpx = story ? 40 : 33; ctx.textAlign = 'left';
    ctx.font = '700 ' + bpx + 'px ' + FONT_BODY;
    var lines = [], leadW = ctx.measureText(lead + ' ').width;
    ctx.font = '400 ' + bpx + 'px ' + FONT_BODY;
    var words = rest.split(' '), cur = '', firstW = tw - leadW;
    words.forEach(function (w) { var t = cur ? cur + ' ' + w : w; var lim = lines.length ? tw : firstW; if (ctx.measureText(t).width <= lim || !cur) cur = t; else { lines.push(cur); cur = w; } });
    if (cur) lines.push(cur);
    var lh = bpx * 1.2, blockTop = y + (banH - lh * lines.length) / 2;
    ctx.fillStyle = '#FFFFFF';
    lines.forEach(function (ln, i) {
      var ly = blockTop + lh * (i + 0.5);
      if (i === 0) { ctx.font = '700 ' + bpx + 'px ' + FONT_BODY; ctx.fillText(lead, tx, ly); ctx.font = '400 ' + bpx + 'px ' + FONT_BODY; ctx.fillText(ln, tx + leadW, ly); }
      else ctx.fillText(ln, tx, ly);
    });
    y += banH;
    // grey column strip: the week at the left like the clock, then Nach, Gleis, Hinweis
    var stripH = story ? 46 : 38, typeW = story ? 118 : 96, timeW = story ? 136 : 118, gleisW = story ? 72 : 62, hintW = story ? 146 : 122;
    ctx.fillStyle = STATION_GREY; ctx.fillRect(bx, y, bw, stripH);
    ctx.fillStyle = STATION_BLUE; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + (story ? 24 : 20) + 'px ' + FONT_BODY;
    ctx.fillText('Woche ' + weekIsoWeek(m.from), pad, y + stripH / 2);
    ctx.fillText('Nach', pad + typeW + timeW, y + stripH / 2);
    ctx.textAlign = 'right';
    ctx.fillText('Gleis', W - pad - hintW - 10, y + stripH / 2);
    ctx.textAlign = 'left'; ctx.fillText('Hinweis', W - pad - hintW + 16, y + stripH / 2);
    y += stripH;
    if (!m.rows.length) {
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + (story ? 56 : 48) + 'px ' + FONT_BODY; ctx.fillText('Keine Abfahrten', W / 2, y + 140);
      ctx.font = '400 30px ' + FONT_BODY; ctx.fillText('No shows this week · the calendar has the next ones', W / 2, y + 200);
      return;
    }
    var bandBot = weekFloor(spec), n = m.rows.length, today = m.from, tmr = parseYmd(m.from); if (tmr) tmr.setDate(tmr.getDate() + 1); var tomorrow = tmr ? ymd(tmr) : '';
    var rowH = weekRowH(bandBot - y, n, 0, story ? 160 : 126);
    var fs = Math.round(Math.min(rowH * 0.27, story ? 38 : 32)), small = Math.round(fs * 0.74);
    var nx = pad + typeW + timeW, right = W - pad - hintW - gleisW - 16, nameW = right - nx, lineW = W - pad - nx;
    // pre-pass: the name and via share a line when they fit together at fs down to 0.8 fs;
    // otherwise the via takes its own white line. One line grid for the whole board.
    var plan = m.rows.map(function (row) {
      var via = row.venue ? '  via  ' + row.venue : '', px = fs, fits = false;
      while (px >= fs * 0.8) {
        ctx.font = '700 ' + px + 'px ' + FONT_BODY; var nw = ctx.measureText(row.name).width;
        ctx.font = '400 ' + px + 'px ' + FONT_BODY; var vw = via ? ctx.measureText(via).width : 0;
        if (nw + vw <= nameW) { fits = true; break; }
        px -= 1;
      }
      var sell = stripEmoji(row.info) || row.tagline;   // the calendar's Info line first (no emoji on a board), else the tagline
      return { via: via, px: fits ? px : fs, viaBelow: !!via && !fits, sell: sell };
    });
    var anyThree = plan.some(function (q) { return q.viaBelow && q.sell; }), anyTwo = plan.some(function (q) { return q.viaBelow || q.sell; });
    var lineA0 = anyThree ? 0.26 : (anyTwo ? 0.36 : 0.5);
    m.rows.forEach(function (row, i) {
      var t = y + i * rowH, q = plan[i], lineA = t + rowH * lineA0;
      // type box: the weekday, bold blue on white
      var tb = Math.round(fs * 1.25);
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(pad, lineA - tb / 2, typeW - 18, tb);
      ctx.fillStyle = STATION_BLUE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + Math.round(fs * 0.9) + 'px ' + FONT_BODY; ctx.fillText(row.day, pad + (typeW - 18) / 2, lineA + 1);
      // time, then the destination in bold with the via in regular on the same line when they fit
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left';
      ctx.font = '700 ' + fs + 'px ' + FONT_BODY; ctx.fillText(row.time || '', pad + typeW, lineA + 1);
      var lineB = t + rowH * (anyThree ? 0.54 : 0.7);
      if (!q.viaBelow) {
        ctx.font = '700 ' + q.px + 'px ' + FONT_BODY; ctx.fillText(row.name, nx, lineA + 1);
        var nw = ctx.measureText(row.name).width;
        if (q.via) { ctx.font = '400 ' + q.px + 'px ' + FONT_BODY; ctx.fillText(q.via, nx + nw, lineA + 1); }
      } else {
        fitFont(ctx, row.name, nameW, fs, 18, '700', FONT_BODY); ctx.fillText(row.name, nx, lineA + 1);
        // the via on its own white line under the name
        var viaLine = 'via  ' + row.venue;
        fitFont(ctx, viaLine, lineW, small, 14, '400', FONT_BODY); ctx.fillText(viaLine, nx, lineB);
        lineB = t + rowH * 0.8;
      }
      // the Info line in yellow, directly under the name (under the via when that wrapped), like the board's remark line
      if (q.sell) {
        ctx.fillStyle = WEEK_YELLOW;
        fitFont(ctx, q.sell, lineW, small, 16, '400', FONT_BODY);
        ctx.fillText(q.sell, nx, lineB);
      }
      // Gleis: the date number
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'right'; ctx.font = '700 ' + fs + 'px ' + FONT_BODY;
      ctx.fillText(String(parseInt(row.date, 10) || ''), W - pad - hintW - 10, lineA + 1);
      // Hinweis: the date as the board prints it, or a red remark box for today and tomorrow
      var remark = row.e.date === today ? 'Heute' : (row.e.date === tomorrow ? 'Morgen' : '');
      if (remark) {
        var hh = Math.round(fs * 1.2), hw = hintW - 16;
        ctx.fillStyle = WEEK_RED; ctx.fillRect(W - pad - hw, lineA - hh / 2, hw, hh);
        ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; fitFont(ctx, remark, hw - 22, Math.round(fs * 0.9), 14, '400', FONT_BODY);   // Morgen must sit inside its box
        ctx.fillText(remark, W - pad - hw + 11, lineA + 1);
      } else {
        ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.font = '400 ' + Math.round(fs * 0.9) + 'px ' + FONT_BODY;
        ctx.fillText(weekDateBoard(row.e.date), W - pad - hintW + 16, lineA + 1);
      }
      if (i < n - 1) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(bx, t + rowH - 1, bw, 1); }
    });
  }
  function measureBold(ctx, text, fs) { var f = ctx.font; ctx.font = '700 ' + fs + 'px ' + FONT_BODY; var w = ctx.measureText(text).width; ctx.font = f; return w; }

  // Comic panel weight: a bigger frame for Comedy Brew (Harry: always a bit bigger) and for
  // Friday and Saturday shows (people go out). Pure; exported.
  function weekComicWeight(row) {
    var w = 1, slug = norm(row && row.e && row.e.show), day = String(row && row.day || '').toUpperCase();
    if (slug === 'comedybrew') w += 0.35;
    if (day === 'FRI' || day === 'SAT') w += 0.25;
    return w;
  }

  // STYLE: Chalkboard. A black board wall to wall, chalk dust, a hand-drawn chalk frame,
  // the headline and rows lettered in the marker face with soft chalky edges, white and
  // chalk yellow only. No artwork: a chalkboard is lettering.
  var CHALK_BOARD = '#1C201D', CHALK_WHITE = '#F2EFE6', CHALK_YELLOW = '#F5E6A3';
  function chalkRnd(seed) { var n = ticketHash(seed); return function () { n = (n * 1103515245 + 12345) >>> 0; return (n >>> 8) / 16777216; }; }
  // Text with chalky edges: three faint offset passes under one solid pass, then a sprinkle of
  // board-coloured specks over it so the strokes look dragged rather than printed.
  function chalkText(ctx, text, x, y, font, color, align, rnd) {
    ctx.font = font; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    ctx.save();
    ctx.fillStyle = color; ctx.globalAlpha = 0.3;
    ctx.fillText(text, x - 1.2, y + 0.8); ctx.fillText(text, x + 1.1, y - 0.7); ctx.fillText(text, x + 0.4, y + 1.4);
    ctx.globalAlpha = 0.92; ctx.fillText(text, x, y);
    var w = ctx.measureText(text).width, px = parseInt(font, 10) || 30, x0 = align === 'center' ? x - w / 2 : (align === 'right' ? x - w : x);
    ctx.globalAlpha = 0.55; ctx.fillStyle = CHALK_BOARD;
    var n = Math.round(w * px / 260);
    for (var i = 0; i < n; i++) { var sx = x0 + rnd() * w, sy = y - px * 0.85 + rnd() * px; ctx.fillRect(sx, sy, 1 + rnd() * 1.5, 1); }
    ctx.restore();
    return w;
  }
  function chalkLine(ctx, x1, y1, x2, y2, color, width, rnd) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    var steps = 8;
    for (var i = 1; i <= steps; i++) { var t = i / steps; ctx.lineTo(x1 + (x2 - x1) * t + (rnd() - 0.5) * 2, y1 + (y2 - y1) * t + (rnd() - 0.5) * 3); }
    ctx.stroke(); ctx.restore();
  }
  function paintWeekChalk(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 26;
    var rnd = chalkRnd('week|' + m.from + '|chalk'), bg = chalkRnd('chalk|board');   // the board itself is the same every week; only the writing changes
    ctx.fillStyle = CHALK_BOARD; ctx.fillRect(0, 0, W, H);
    var vg = ctx.createRadialGradient(W / 2, H * 0.4, H * 0.1, W / 2, H * 0.5, H * 0.8);
    vg.addColorStop(0, 'rgba(255,255,255,0.05)'); vg.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // chalk dust and a couple of wiped smudges
    ctx.save(); ctx.fillStyle = CHALK_WHITE;
    for (var i = 0; i < 900; i++) { ctx.globalAlpha = 0.03 + bg() * 0.09; ctx.fillRect(bg() * W, bg() * H, 1 + bg() * 2, 1 + bg() * 2); }
    for (var s = 0; s < 4; s++) { ctx.globalAlpha = 0.035; ctx.beginPath(); ctx.ellipse(bg() * W, bg() * H, 120 + bg() * 220, 40 + bg() * 60, bg() * Math.PI, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // hand-drawn chalk frame inside the key area
    var fx = spec.keySide + 8, fy = spec.keyTop - 6, fw = W - fx * 2, fh = H - spec.keyBottom - fy + 4;
    chalkLine(ctx, fx, fy, fx + fw, fy, CHALK_WHITE, 3, bg); chalkLine(ctx, fx + fw, fy, fx + fw, fy + fh, CHALK_WHITE, 3, bg);
    chalkLine(ctx, fx + fw, fy + fh, fx, fy + fh, CHALK_WHITE, 3, bg); chalkLine(ctx, fx, fy + fh, fx, fy, CHALK_WHITE, 3, bg);
    // the logo in chalk (mono, a touch faded)
    var y = spec.keyTop + 16, lh = story ? 110 : 88;
    if (m.logo) { var lw = lh * (m.logo.width / m.logo.height); ctx.save(); ctx.globalAlpha = 0.9; drawMono(ctx, m.logo, W / 2 - lw / 2, y, lw, lh); ctx.restore(); }
    y += lh + (story ? 34 : 24);
    // headline in chalk yellow, wrapped to two lines, underlined by hand
    var maxW = W - pad * 2, px = story ? 104 : 84, lines;
    for (;;) { ctx.font = px + 'px ' + FONT_ACCENT; lines = wrapWords(ctx, m.copy.headline, maxW); if (lines.length <= 2 || px <= 48) break; px -= 4; }
    lines.forEach(function (ln, i) { chalkText(ctx, ln, W / 2, y + (i + 1) * px * 1.1 - px * 0.2, px + 'px ' + FONT_ACCENT, CHALK_YELLOW, 'center', rnd); });
    y += lines.length * px * 1.1;
    var lastW = ctx.measureText(lines[lines.length - 1]).width;
    chalkLine(ctx, W / 2 - lastW / 2, y + 4, W / 2 + lastW / 2, y + 8, CHALK_YELLOW, 4, rnd);
    y += story ? 44 : 30;
    if (!m.rows.length) {
      chalkText(ctx, 'no shows this week', W / 2, H / 2, (story ? 64 : 56) + 'px ' + FONT_ACCENT, CHALK_WHITE, 'center', rnd);
      chalkText(ctx, 'the calendar has the next ones', W / 2, H / 2 + 60, '600 30px ' + FONT_BODY, CHALK_WHITE, 'center', rnd);
      return;
    }
    var gap = 10, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 190 : 148);
    var startY = y + Math.max(0, (bandBot - y - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    m.rows.forEach(function (row, i) {
      var t = startY + i * (rowH + gap), cy = t + rowH / 2;
      // day and date in yellow chalk on the left
      var dpx = Math.round(rowH * 0.34);
      chalkText(ctx, row.day, pad, cy - rowH * 0.02, dpx + 'px ' + FONT_ACCENT, CHALK_YELLOW, 'left', rnd);
      chalkText(ctx, String(parseInt(row.date, 10) || ''), pad, cy + rowH * 0.3, Math.round(rowH * 0.26) + 'px ' + FONT_ACCENT, CHALK_YELLOW, 'left', rnd);
      ctx.font = dpx + 'px ' + FONT_ACCENT; var dayW = Math.max(ctx.measureText(row.day).width, ctx.measureText('WED').width) + 28;
      // show name in white chalk, time and venue below in a plainer hand
      var nx = pad + dayW, nameW = W - pad - nx;
      var sell = stripEmoji(row.info);
      var info = sell ? weekInfoLines(ctx, sell, nameW, Math.round(rowH * 0.19), 15, '500', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.32 : 0.36, subH = k ? 0.15 : 0.18, pitch = 0.2, top = cy - rowH * (nameH + subH + pitch * k) / 2;
      var npx = fitFont(ctx, row.name, nameW, Math.round(rowH * nameH), 22, '', FONT_ACCENT);
      chalkText(ctx, row.name, nx, top + rowH * nameH / 2 + npx * 0.35, npx + 'px ' + FONT_ACCENT, CHALK_WHITE, 'left', rnd);
      var sub = [row.time, row.venue].filter(Boolean).join('  ·  ');
      var spx = fitFont(ctx, sub, nameW, Math.round(rowH * subH), 14, '600', FONT_BODY);
      ctx.save(); ctx.globalAlpha = 0.85; chalkText(ctx, sub, nx, top + rowH * (nameH + subH / 2) + spx * 0.35, '600 ' + spx + 'px ' + FONT_BODY, CHALK_WHITE, 'left', rnd); ctx.restore();
      if (k) {   // the calendar's Info line, a smaller hand, up to two lines
        ctx.save(); ctx.globalAlpha = 0.85;
        info.lines.forEach(function (ln, li) { chalkText(ctx, ln, nx, top + rowH * (nameH + subH + pitch * (li + 0.5)) + info.px * 0.35, '500 ' + info.px + 'px ' + FONT_BODY, CHALK_WHITE, 'left', rnd); });
        ctx.restore();
      }
      if (i < m.rows.length - 1) chalkLine(ctx, pad, t + rowH + gap / 2, W - pad, t + rowH + gap / 2, CHALK_WHITE, 1.5, rnd);
    });
  }

  // STYLE: Haunted (Halloween). A night sky with stars and a moon, cobwebs in both top corners,
  // a spider on a thread and bats in the margin above the key area, the headline from its own
  // pool in pumpkin capitals with an ink outline, then one row per show: the weekday and date on
  // a pumpkin, the name in bone white, time and venue in pumpkin, the Info line in pale lavender,
  // a sagging web strand between rows. A graveyard skyline sits under the floor, where the link
  // sticker goes. No artwork, like the chalkboard and the menu.
  var HAUNT_TOP = '#2A1540', HAUNT_BOT = '#0B0710', HAUNT_PUMPKIN = '#FF7A1A', HAUNT_BONE = '#F3E9FF', HAUNT_LAV = '#CDB8E8', HAUNT_WEB = '#E9E1F2', HAUNT_INK = '#2A1206';
  // Harry's headline rules hold here too: nothing bossy, no "you" or "your". Pure; exported.
  function weekHauntHeadlines() {
    return ['NOBODY HAUNTS ALONE', 'ALL TREATS, NO TRICKS', 'DIE LAUGHING', 'LAUGHS AFTER DARK', 'A FRIGHTFULLY FUNNY WEEK',
      '{n} SHOWS, NO TRICKS', 'SPOOKY WEEK AHEAD', 'SCREAMS AND LAUGHS', 'THE HAUNTED WEEK'];
  }
  // A corner cobweb: spokes fanning out of (cx, cy) between two angles, joined by rings that sag
  // toward the centre.
  function hauntWeb(ctx, cx, cy, r, a0, a1, spokes, rings, width) {
    var ang = [], i, k;
    for (i = 0; i < spokes; i++) ang.push(a0 + (a1 - a0) * i / (spokes - 1));
    function pt(a, d) { return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; }
    ctx.save(); ctx.strokeStyle = HAUNT_WEB; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ang.forEach(function (a) { var p = pt(a, r); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); });
    for (k = 1; k <= rings; k++) {
      var d = r * k / (rings + 0.4), p0 = pt(ang[0], d);
      ctx.moveTo(p0[0], p0[1]);
      for (i = 0; i < ang.length - 1; i++) {
        var p2 = pt(ang[i + 1], d), mid = pt((ang[i] + ang[i + 1]) / 2, d * 0.86);
        ctx.quadraticCurveTo(mid[0], mid[1], p2[0], p2[1]);
      }
    }
    ctx.stroke(); ctx.restore();
  }
  function hauntSpider(ctx, x, y, size, threadTop) {
    ctx.save();
    ctx.strokeStyle = HAUNT_WEB; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.moveTo(x, threadTop); ctx.lineTo(x, y - size * 0.5); ctx.stroke();
    ctx.globalAlpha = 1; ctx.strokeStyle = HAUNT_BOT; ctx.fillStyle = HAUNT_BOT; ctx.lineWidth = size * 0.11; ctx.lineCap = 'round';
    [-1, 1].forEach(function (side) {
      for (var i = 0; i < 4; i++) {
        var ly = y - size * 0.1, fx = x + side * size * (1.25 + (i === 1 || i === 2 ? 0.25 : 0)), fy = y + (i - 1.5) * size * 0.6;
        ctx.beginPath(); ctx.moveTo(x, ly); ctx.quadraticCurveTo(x + side * size * 0.75, Math.min(ly, fy) - size * 0.45, fx, fy); ctx.stroke();
      }
    });
    ctx.beginPath(); ctx.ellipse(x, y + size * 0.15, size * 0.5, size * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - size * 0.45, size * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = HAUNT_PUMPKIN;
    ctx.beginPath(); ctx.arc(x - size * 0.12, y - size * 0.5, size * 0.07, 0, Math.PI * 2); ctx.arc(x + size * 0.12, y - size * 0.5, size * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  var HAUNT_BAT = 'M0 0 C-6 -8 -18 -10 -30 -4 C-24 -2 -22 2 -22 6 C-17 2 -12 3 -9 7 C-7 3 -3 2 0 4 C3 2 7 3 9 7 C12 3 17 2 22 6 C22 2 24 -2 30 -4 C18 -10 6 -8 0 0 Z M-2 -3 L-3 -8 L-1 -5 L1 -5 L3 -8 L2 -3 Z';
  function hauntBat(ctx, x, y, s, fill) {
    if (typeof Path2D === 'undefined') return;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = fill; ctx.fill(new Path2D(HAUNT_BAT)); ctx.restore();
  }
  // A pumpkin of five lobes (darker at the sides) with a stem; rw and rh are the half sizes.
  function hauntPumpkin(ctx, cx, cy, rw, rh) {
    ctx.save();
    ctx.fillStyle = '#4E7A2A'; roundRect(ctx, cx - rw * 0.08, cy - rh * 1.14, rw * 0.16, rh * 0.32, rw * 0.04); ctx.fill();
    [[-0.42, 0.62, '#D9560A'], [0.42, 0.62, '#D9560A'], [-0.2, 0.7, '#EE6A10'], [0.2, 0.7, '#EE6A10'], [0, 0.6, HAUNT_PUMPKIN]].forEach(function (l) {
      ctx.fillStyle = l[2]; ctx.beginPath(); ctx.ellipse(cx + l[0] * rw, cy, rw * l[1], rh, 0, 0, Math.PI * 2); ctx.fill();
    });
    ctx.restore();
  }
  // The graveyard along the bottom edge: a rolling ground line, headstones, a cross, two pumpkins.
  function hauntGround(ctx, W, H, gh) {
    var g = H - gh;
    ctx.save(); ctx.fillStyle = '#05030A';
    ctx.beginPath(); ctx.moveTo(0, g + gh * 0.3);
    ctx.quadraticCurveTo(W * 0.15, g - gh * 0.05, W * 0.3, g + gh * 0.25);
    ctx.quadraticCurveTo(W * 0.5, g + gh * 0.45, W * 0.7, g + gh * 0.2);
    ctx.quadraticCurveTo(W * 0.86, g + gh * 0.02, W, g + gh * 0.22);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    [[0.2, 0.34, 0.5], [0.62, 0.28, 0.42], [0.8, 0.3, 0.55]].forEach(function (s) {   // headstones: x share, width share of gh, height share
      var w = gh * s[1], h = gh * s[2], x = W * s[0] - w / 2, b = g + gh * 0.3;
      ctx.beginPath(); ctx.moveTo(x, b); ctx.lineTo(x, b - h + w / 2); ctx.arc(x + w / 2, b - h + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, b); ctx.closePath(); ctx.fill();
    });
    var cxr = W * 0.42, cb = g + gh * 0.38;   // a cross
    ctx.fillRect(cxr - gh * 0.04, cb - gh * 0.6, gh * 0.08, gh * 0.6); ctx.fillRect(cxr - gh * 0.17, cb - gh * 0.45, gh * 0.34, gh * 0.08);
    ctx.restore();
    hauntPumpkin(ctx, W * 0.08, g + gh * 0.42, gh * 0.2, gh * 0.15);
    hauntPumpkin(ctx, W * 0.93, g + gh * 0.36, gh * 0.16, gh * 0.12);
  }
  function paintWeekHaunt(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 20;
    var sky = chalkRnd('haunt|sky');   // the sky is the same every week; only the writing changes
    var bgr = ctx.createLinearGradient(0, 0, 0, H);
    bgr.addColorStop(0, HAUNT_TOP); bgr.addColorStop(1, HAUNT_BOT);
    ctx.fillStyle = bgr; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.fillStyle = '#FFFFFF';
    for (var i = 0; i < 140; i++) { ctx.globalAlpha = 0.15 + sky() * 0.5; ctx.beginPath(); ctx.arc(sky() * W, sky() * H * 0.85, 0.8 + sky() * 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // the moon, top right, with a glow
    var mx = W - spec.keySide - (story ? 120 : 100), my = spec.keyTop + (story ? 40 : 20), mr = story ? 72 : 56;
    var glow = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 2.4);
    glow.addColorStop(0, 'rgba(255,231,176,0.45)'); glow.addColorStop(1, 'rgba(255,231,176,0)');
    ctx.fillStyle = glow; ctx.fillRect(mx - mr * 2.4, my - mr * 2.4, mr * 4.8, mr * 4.8);
    ctx.fillStyle = '#FFE7B0'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#F2D592';
    [[0.35, -0.2, 0.17], [-0.3, 0.3, 0.12], [0.15, 0.5, 0.09]].forEach(function (c) { ctx.beginPath(); ctx.arc(mx + c[0] * mr, my + c[1] * mr, c[2] * mr, 0, Math.PI * 2); ctx.fill(); });
    // webs, spider and bats live mostly in the margin above the key area
    var wr = story ? 300 : 230;
    hauntWeb(ctx, 0, 0, wr, 0, Math.PI / 2, 7, 6, 2);
    hauntWeb(ctx, W, 0, wr * 0.8, Math.PI / 2, Math.PI, 6, 5, 1.8);
    hauntSpider(ctx, wr * 0.55, story ? spec.keyTop - 30 : spec.keyTop - 40, story ? 26 : 18, wr * 0.3);
    var bs = story ? 1.6 : 1.2;
    hauntBat(ctx, mx - mr * 2.2, my - mr * 0.9, bs, HAUNT_BOT); hauntBat(ctx, mx - mr * 2.6, my + mr * 0.5, bs * 0.7, HAUNT_BOT);
    hauntBat(ctx, mx + mr * 0.2, my - mr * 0.15, bs * 0.9, HAUNT_BOT); hauntBat(ctx, W * 0.38, spec.keyTop * 0.55, bs * 0.6, '#1A0F26');
    hauntGround(ctx, W, H, story ? 170 : 100);
    // logo, then the headline in pumpkin capitals with an ink outline
    var y = weekLogo(ctx, spec, m, spec.keyTop + 6, story ? 100 : 80) + (story ? 30 : 20);
    var ttl = fitTitle(ctx, m.copy.headline, W - pad * 2, story ? 132 : 104, 60, 2, FONT_DISPLAY);
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ttl.lines.forEach(function (ln, li) {
      var by = y + ttl.px * (li + 0.88) + li * ttl.px * 0.08;
      ctx.lineWidth = Math.max(8, ttl.px * 0.1); ctx.strokeStyle = HAUNT_BOT; ctx.strokeText(ln, W / 2, by);
      ctx.fillStyle = HAUNT_PUMPKIN; ctx.fillText(ln, W / 2, by);
    });
    y += ttl.lines.length * ttl.px * 1.08 + (story ? 36 : 22);
    if (!m.rows.length) {
      ctx.fillStyle = HAUNT_BONE; ctx.font = '400 ' + (story ? 72 : 60) + 'px ' + FONT_DISPLAY; ctx.fillText('NO SHOWS THIS WEEK', W / 2, H / 2);
      ctx.fillStyle = HAUNT_LAV; ctx.font = '600 30px ' + FONT_BODY; ctx.fillText('the calendar has the next ones', W / 2, H / 2 + 60);
      return;
    }
    var gap = 14, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 200 : 150);
    var startY = y + Math.max(0, (bandBot - y - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    m.rows.forEach(function (row, i) {
      var t = startY + i * (rowH + gap), cy = t + rowH / 2;
      // weekday and date on a pumpkin at the left
      var pr = Math.min(rowH * 0.42, story ? 84 : 64), pw = pr * 1.15, pcx = pad + pw;
      hauntPumpkin(ctx, pcx, cy + pr * 0.08, pw, pr);
      ctx.fillStyle = HAUNT_INK; ctx.textAlign = 'center';
      ctx.font = '400 ' + Math.round(pr * 0.6) + 'px ' + FONT_DISPLAY; ctx.fillText(row.day, pcx, cy + pr * 0.02);
      ctx.font = '400 ' + Math.round(pr * 0.56) + 'px ' + FONT_DISPLAY; ctx.fillText(String(parseInt(row.date, 10) || ''), pcx, cy + pr * 0.6);
      // name in bone, time and venue in pumpkin, the Info line in lavender
      var nx = pad + pw * 2 + (story ? 30 : 22), nameW = W - pad - nx;
      var info = row.info ? weekInfoLines(ctx, row.info, nameW, Math.round(rowH * 0.18), 15, '500', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.32 : 0.38, subH = k ? 0.16 : 0.2, pitch = 0.19, top = cy - rowH * (nameH + subH + pitch * k) / 2;
      ctx.textAlign = 'left';
      var npx = fitFont(ctx, row.name, nameW, Math.round(rowH * nameH), 24, '400', FONT_DISPLAY);
      ctx.fillStyle = HAUNT_BONE; ctx.fillText(row.name, nx, top + rowH * nameH / 2 + npx * 0.36);
      var sub = [row.time, row.venue].filter(Boolean).join('  ·  ');
      var spx = fitFont(ctx, sub, nameW, Math.max(24, Math.round(rowH * subH * 0.9)), 15, '700', FONT_BODY);
      ctx.fillStyle = HAUNT_PUMPKIN; ctx.fillText(sub, nx, top + rowH * (nameH + subH / 2) + spx * 0.36);
      if (k) {
        ctx.fillStyle = HAUNT_LAV; ctx.font = '500 ' + info.px + 'px ' + FONT_BODY;
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, nx, top + rowH * (nameH + subH + pitch * (li + 0.5)) + info.px * 0.36); });
      }
      if (i < m.rows.length - 1) {   // a web strand between rows
        var sy = t + rowH + gap / 2;
        ctx.save(); ctx.strokeStyle = HAUNT_WEB; ctx.globalAlpha = 0.35; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(pad, sy - 4); ctx.quadraticCurveTo(W / 2, sy + 8, W - pad, sy - 4); ctx.stroke(); ctx.restore();
      }
    });
  }

  // STYLE: Christmas. The night of the Sinned flyer without its one show: a deep red sky
  // closing to ink, the fairy lights along the top, seeded snow, firs on a drift under the
  // floor (where the link sticker goes). The headline comes from its own pool in yellow
  // capitals with a red drop and a Santa hat on its first letter, then one row per show: the
  // weekday and date on a red bauble, the name in cream, time and venue in yellow, the Info
  // line in a warm pale pink. No artwork, like Halloween.
  var XMAS_TOP = '#7A1518', XMAS_BOT = '#140809', XMAS_CREAM = '#FFF3E0', XMAS_YELLOW = '#FFD54F', XMAS_PINK = '#F6D9C8', XMAS_RED = '#E53935', XMAS_INK = '#0F0F10';
  // Harry's headline rules hold here too: nothing bossy, no "you" or "your". Pure; exported.
  function weekXmasHeadlines() {
    return ['HO HO HA HA', 'JINGLE ALL THE WEEK', 'MERRY AND LOUD', 'A VERY FUNNY CHRISTMAS', 'SILENT NIGHT? NOT HERE',
      '{n} SHOWS BEFORE CHRISTMAS', 'THE NAUGHTY LIST', 'LAUGHS UNDER THE LIGHTS', 'ALL IS CALM? NOT THIS WEEK'];
  }
  // A bauble of radius r centred on (cx, cy): a gold cap and ring, a red ball, a highlight.
  function xmasBauble(ctx, cx, cy, r) {
    ctx.save();
    ctx.strokeStyle = XMAS_YELLOW; ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath(); ctx.arc(cx, cy - r * 1.2, r * 0.13, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#E0A82E'; roundRect(ctx, cx - r * 0.2, cy - r * 1.1, r * 0.4, r * 0.22, r * 0.05); ctx.fill();
    var g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    g.addColorStop(0, XMAS_RED); g.addColorStop(1, '#9E1616');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.05); ctx.strokeStyle = XMAS_INK; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r * 0.08; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, Math.PI * 1.08, Math.PI * 1.36); ctx.stroke();
    ctx.restore();
  }
  // The drift along the bottom edge with three firs standing in it.
  function xmasGround(ctx, W, H, gh, rnd) {
    var g = H - gh;
    snowFir(ctx, W * 0.1, g + gh * 0.55, gh * 1.0, rnd);
    snowFir(ctx, W * 0.9, g + gh * 0.5, gh * 0.85, rnd);
    snowFir(ctx, W * 0.22, g + gh * 0.6, gh * 0.6, rnd);
    var snow = ctx.createLinearGradient(0, g, 0, H);
    snow.addColorStop(0, '#FFFFFF'); snow.addColorStop(1, '#E9C9C4');
    ctx.save(); ctx.fillStyle = snow;
    ctx.beginPath(); ctx.moveTo(0, g + gh * 0.45);
    ctx.quadraticCurveTo(W * 0.18, g + gh * 0.2, W * 0.38, g + gh * 0.5);
    ctx.quadraticCurveTo(W * 0.6, g + gh * 0.75, W * 0.78, g + gh * 0.42);
    ctx.quadraticCurveTo(W * 0.92, g + gh * 0.28, W, g + gh * 0.5);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function paintWeekXmas(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 20;
    var sky = chalkRnd('xmas|sky');   // the night is the same every week; only the writing changes
    var bgr = ctx.createLinearGradient(0, 0, 0, H);
    bgr.addColorStop(0, XMAS_TOP); bgr.addColorStop(0.55, '#3A0A0E'); bgr.addColorStop(1, XMAS_BOT);
    ctx.fillStyle = bgr; ctx.fillRect(0, 0, W, H);
    [0, W].forEach(function (gx) {
      var glow = ctx.createRadialGradient(gx, 0, 0, gx, 0, W * 0.55);
      glow.addColorStop(0, 'rgba(229,57,53,0.3)'); glow.addColorStop(1, 'rgba(229,57,53,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, W * 0.55);
    });
    sinnedSnow(ctx, spec, sky, story ? 130 : 100, 2.2, null, 0);   // the far snow, behind everything
    xmasGround(ctx, W, H, story ? 190 : 110, sky);
    drawSinnedLights(ctx, spec, story ? spec.keyTop - 170 : 0);
    // logo, then the headline in yellow capitals with a red drop, an ink outline and the hat
    var y = weekLogo(ctx, spec, m, spec.keyTop + 6, story ? 100 : 80) + (story ? 34 : 24);
    var ttl = fitTitle(ctx, m.copy.headline, W - pad * 2, story ? 132 : 104, 60, 2, FONT_DISPLAY);
    var drop = Math.max(4, ttl.px * 0.05);
    ctx.font = '400 ' + ttl.px + 'px ' + FONT_DISPLAY; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    ttl.lines.forEach(function (ln, li) {
      var by = y + ttl.px * (li + 0.88) + li * ttl.px * 0.08;
      ctx.lineWidth = Math.max(8, ttl.px * 0.1); ctx.strokeStyle = XMAS_INK;
      ctx.strokeText(ln, W / 2 + drop, by + drop); ctx.fillStyle = XMAS_RED; ctx.fillText(ln, W / 2 + drop, by + drop);
      ctx.strokeText(ln, W / 2, by); ctx.fillStyle = XMAS_YELLOW; ctx.fillText(ln, W / 2, by);
    });
    if (ttl.lines.length) {
      var l0 = ttl.lines[0], tw = ctx.measureText(l0).width, c0 = ctx.measureText(l0.charAt(0)).width;
      var asc = ctx.measureText('H').actualBoundingBoxAscent || ttl.px * 0.86;
      drawSantaHat(ctx, W / 2 - tw / 2 + c0 * 0.28, y + ttl.px * 0.88 - asc + ttl.px * 0.05, ttl.px * 0.8);
    }
    y += ttl.lines.length * ttl.px * 1.08 + (story ? 36 : 22);
    if (!m.rows.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = XMAS_CREAM; ctx.font = '400 ' + (story ? 72 : 60) + 'px ' + FONT_DISPLAY; ctx.fillText('NO SHOWS THIS WEEK', W / 2, H / 2);
      ctx.fillStyle = XMAS_PINK; ctx.font = '600 30px ' + FONT_BODY; ctx.fillText('the calendar has the next ones', W / 2, H / 2 + 60);
      return;
    }
    var gap = 14, bandBot = weekFloor(spec);
    var rowH = weekRowH(bandBot - y, m.rows.length, gap, story ? 200 : 150);
    var startY = y + Math.max(0, (bandBot - y - (rowH * m.rows.length + gap * (m.rows.length - 1))) / 2);
    m.rows.forEach(function (row, i) {
      var t = startY + i * (rowH + gap), cy = t + rowH / 2;
      // weekday and date on a bauble at the left
      var pr = Math.min(rowH * 0.4, story ? 80 : 62), pcx = pad + pr;
      xmasBauble(ctx, pcx, cy + pr * 0.1, pr);
      ctx.fillStyle = XMAS_CREAM; ctx.textAlign = 'center';
      ctx.font = '400 ' + Math.round(pr * 0.58) + 'px ' + FONT_DISPLAY; ctx.fillText(row.day, pcx, cy + pr * 0.02);
      ctx.font = '400 ' + Math.round(pr * 0.56) + 'px ' + FONT_DISPLAY; ctx.fillText(String(parseInt(row.date, 10) || ''), pcx, cy + pr * 0.62);
      // name in cream, time and venue in yellow, the Info line in pale pink
      var nx = pad + pr * 2 + (story ? 30 : 22), nameW = W - pad - nx;
      var info = row.info ? weekInfoLines(ctx, row.info, nameW, Math.round(rowH * 0.18), 15, '500', FONT_BODY) : { lines: [] };
      var k = info.lines.length, nameH = k ? 0.32 : 0.38, subH = k ? 0.16 : 0.2, pitch = 0.19, top = cy - rowH * (nameH + subH + pitch * k) / 2;
      ctx.textAlign = 'left';
      var npx = fitFont(ctx, row.name, nameW, Math.round(rowH * nameH), 24, '400', FONT_DISPLAY);
      ctx.fillStyle = XMAS_CREAM; ctx.fillText(row.name, nx, top + rowH * nameH / 2 + npx * 0.36);
      var sub = [row.time, row.venue].filter(Boolean).join('  ·  ');
      var spx = fitFont(ctx, sub, nameW, Math.max(24, Math.round(rowH * subH * 0.9)), 15, '700', FONT_BODY);
      ctx.fillStyle = XMAS_YELLOW; ctx.fillText(sub, nx, top + rowH * (nameH + subH / 2) + spx * 0.36);
      if (k) {
        ctx.fillStyle = XMAS_PINK; ctx.font = '500 ' + info.px + 'px ' + FONT_BODY;
        info.lines.forEach(function (ln, li) { ctx.fillText(ln, nx, top + rowH * (nameH + subH + pitch * (li + 0.5)) + info.px * 0.36); });
      }
      if (i < m.rows.length - 1) {   // a dotted line of snow between rows
        ctx.save(); ctx.fillStyle = XMAS_CREAM; ctx.globalAlpha = 0.3;
        for (var dx = pad; dx <= W - pad; dx += 18) { ctx.beginPath(); ctx.arc(dx, t + rowH + gap / 2, 1.8, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
    });
  }

  // STYLE: Restaurant menu. A paper card with double rules on a deep red cover, the headline
  // as the menu title, one course heading per day, items with dotted leaders to the price
  // (the calendar's price: FREE when it is 0), the time and venue as the item's description.
  // Price label for the menu leader. Pure; exported.
  function weekMenuPrice(price) {
    if (price === null || price === undefined || price === '') return '';
    var n = Number(price);
    if (isNaN(n)) return '';
    return n <= 0 ? 'FREE' : 'CHF ' + n;
  }
  var MENU_PAPER = '#FBF4E4', MENU_GREY = '#5A5A5E', MENU_RED = '#B71C1C';
  var DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function menuLeader(ctx, x1, x2, y, color) {
    ctx.save(); ctx.fillStyle = color;
    for (var x = x1 + 8; x < x2 - 4; x += 9) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  function paintWeekMenu(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', win = weekWindow(m.from);
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#7A1010'); g.addColorStop(1, '#B71C1C');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // the crowd behind the cover, like the Ticket style, multiplied into the red so it stays red
    if (m.backdrop) { ctx.save(); ctx.globalAlpha = 0.45; ctx.globalCompositeOperation = 'multiply'; drawMono(ctx, m.backdrop, 0, 0, W, H); ctx.restore(); }
    // the card, inside the key sides, with double rules
    var cx0 = spec.keySide + 6, cw = W - cx0 * 2, cy0 = spec.keyTop - 10, ch = H - spec.keyBottom - cy0 + 70;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10;
    ctx.fillStyle = MENU_PAPER; ctx.fillRect(cx0, cy0, cw, ch); ctx.restore();
    ctx.strokeStyle = WEEK_INK; ctx.lineWidth = 3; ctx.strokeRect(cx0 + 16, cy0 + 16, cw - 32, ch - 32);
    ctx.lineWidth = 1; ctx.strokeRect(cx0 + 24, cy0 + 24, cw - 48, ch - 48);
    var pad = cx0 + 48, innerW = W - pad * 2;
    var y = cy0 + 40 + weekLogo(ctx, spec, m, cy0 + 40, story ? 84 : 68) - (cy0 + 40) + (story ? 22 : 16);
    // title block
    ctx.fillStyle = MENU_RED; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = '700 ' + (story ? 22 : 19) + 'px ' + FONT_BODY; swissTrack(ctx, 5);
    ctx.fillText('ZÜRICH  ·  ' + weekDateLabel(m.from).toUpperCase() + ' TO ' + weekDateLabel(win.to).toUpperCase(), W / 2, y + 18); swissTrack(ctx, 0);
    y += story ? 44 : 36;
    var hpx = story ? 108 : 86, lines;
    for (;;) { ctx.font = '400 ' + hpx + 'px ' + FONT_DISPLAY; lines = wrapWords(ctx, m.copy.headline, innerW); if (lines.length <= 2 || hpx <= 48) break; hpx -= 4; }
    ctx.fillStyle = WEEK_INK;
    lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, y + (i + 1) * hpx * 1.02 - hpx * 0.14); });
    y += lines.length * hpx * 1.02 + (story ? 14 : 8);
    // ornament: rule, diamond, rule
    ctx.fillStyle = MENU_RED; ctx.fillRect(W / 2 - 140, y + 6, 120, 2); ctx.fillRect(W / 2 + 20, y + 6, 120, 2);
    ctx.save(); ctx.translate(W / 2, y + 7); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
    y += story ? 44 : 32;
    if (!m.rows.length) {
      ctx.fillStyle = WEEK_INK; ctx.textAlign = 'center';
      ctx.font = '400 ' + (story ? 60 : 52) + 'px ' + FONT_DISPLAY; ctx.fillText('KITCHEN CLOSED THIS WEEK', W / 2, y + 120);
      ctx.fillStyle = MENU_GREY; ctx.font = '600 28px ' + FONT_BODY; ctx.fillText('The calendar has the next ones', W / 2, y + 170);
      return;
    }
    // sections per day; sizes scaled so the whole card fits above the key floor
    var groups = [], last = null;
    m.rows.forEach(function (row) { if (!last || last.date !== row.e.date) { last = { date: row.e.date, day: row.day, label: row.date, items: [] }; groups.push(last); } last.items.push(row); });
    var bandBot = weekFloor(spec) - 8;
    // sizes at scale 1: the name line carries the time and venue in grey after the name, the
    // calendar's Info line sits under it in regular ink (emoji stripped); a second Info line
    // only when the week is quiet enough. Three passes settle the scale k against the real
    // line counts: assume two lines, measure at that k, measure again at the resulting k.
    var base = story ? 1 : 0.85, headH0 = 56 * base, gapG0 = 12 * base, nameH0 = 46 * base, infoH0 = 32 * base, itemGap0 = 10 * base;
    var infos = m.rows.map(function (r) { return stripEmoji(r.info); });
    var kCap = story ? 1.3 : 1.15;
    function needFor(counts) { var n = groups.length * (headH0 + gapG0); m.rows.forEach(function (r, i) { n += nameH0 + infoH0 * counts[i] + itemGap0; }); return n; }
    function countsAt(k, cap) { return infos.map(function (t) { return t ? weekInfoLines(ctx, t, innerW, Math.round(28 * k), Math.round(20 * k), '400', FONT_BODY, cap).lines.length : 0; }); }
    var k = Math.min(kCap, (bandBot - y) / needFor(infos.map(function (t) { return t ? 2 : 0; })));
    var maxLines = k >= 0.9 ? 2 : 1;
    if (maxLines === 1) k = Math.min(kCap, (bandBot - y) / needFor(infos.map(function (t) { return t ? 1 : 0; })));
    var counts = countsAt(k, maxLines); k = Math.min(kCap, (bandBot - y) / needFor(counts));
    counts = countsAt(k, maxLines); k = Math.min(k, (bandBot - y) / needFor(counts));
    var headH = headH0 * k, gapG = gapG0 * k;
    groups.forEach(function (gr) {
      var d = parseYmd(gr.date), full = d ? DAY_FULL[d.getDay()] : gr.day;
      ctx.fillStyle = MENU_RED; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var hp = Math.round(22 * k);
      ctx.font = '700 ' + hp + 'px ' + FONT_BODY; swissTrack(ctx, 4);
      var label = (full + '  ' + gr.label).toUpperCase(), lw = ctx.measureText(label).width + 40;
      ctx.fillText(label, W / 2, y + headH / 2); swissTrack(ctx, 0);
      ctx.fillRect(pad, y + headH / 2, (innerW - lw) / 2 - 12, 1.5); ctx.fillRect(W - pad - ((innerW - lw) / 2 - 12), y + headH / 2, (innerW - lw) / 2 - 12, 1.5);
      y += headH;
      gr.items.forEach(function (row) {
        var i = m.rows.indexOf(row), sell = infos[i], nameH = nameH0 * k, py = y + nameH * 0.5;
        var price = weekMenuPrice(row.price);
        ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = WEEK_INK;
        ctx.font = '800 ' + Math.round(32 * k) + 'px ' + FONT_BODY;
        var pw = price ? ctx.measureText(price).width : 0;
        if (price) ctx.fillText(price, W - pad, py);
        ctx.textAlign = 'left';
        // the time and venue after the name in grey; a long venue shrinks to at most 55 percent
        // of the line before the name shrinks, so neither can run into the price
        var sub = [row.time, row.venue].filter(Boolean).join(' · '), subPx = Math.round(22 * k);
        if (sub) subPx = fitFont(ctx, sub, (innerW - pw - 70) * 0.55, subPx, Math.round(14 * k), '500', FONT_BODY);
        var sw = sub ? ctx.measureText(sub).width + 16 : 0;
        var nameW = innerW - pw - sw - 70;
        fitFont(ctx, row.name, nameW, Math.round(36 * k), 20, '800', FONT_BODY);
        ctx.fillText(row.name, pad, py);
        var nw = ctx.measureText(row.name).width;
        ctx.fillStyle = MENU_GREY; ctx.font = '500 ' + subPx + 'px ' + FONT_BODY;
        if (sub) ctx.fillText(sub, pad + nw + 16, py + 2);
        if (price) menuLeader(ctx, pad + nw + sw + 6, W - pad - pw - 8, py + 6, MENU_GREY);
        y += nameH;
        if (sell) {   // the calendar's Info line as the dish description
          var info = weekInfoLines(ctx, sell, innerW, Math.round(28 * k), Math.round(20 * k), '400', FONT_BODY, maxLines);
          ctx.fillStyle = WEEK_INK; ctx.font = '400 ' + info.px + 'px ' + FONT_BODY;
          info.lines.forEach(function (ln, li) { ctx.fillText(ln, pad, y + infoH0 * k * (li + 0.5)); });
          y += infoH0 * k * info.lines.length;
        }
        y += itemGap0 * k;
      });
      y += gapG;
    });
  }

  var WEEK_STYLES = { classic: paintWeekPolaroid, ticket: paintWeekTicket, swiss: paintWeekSwiss, type: paintWeekType, lava: paintWeekLava, comic: paintWeekComic, flap: paintWeekFlap, station: paintWeekStation, chalk: paintWeekChalk, menu: paintWeekMenu, halloween: paintWeekHaunt, xmas: paintWeekXmas };
  var WEEK_EVENTS = parseCatalog('iyf-week-events');
  var WEEK_INFO = parseCatalog('iyf-week-info');   // the calendar's Info line per show and date

  // Build the model for a window and paint it. wk = { from, v }. Exposed on window for previews.
  function drawWeek(canvas, wk, format, style, done) {
    var paint = WEEK_STYLES[style] || paintWeekPolaroid;
    var spec = flyerSpec(format);
    canvas.width = spec.w; canvas.height = spec.h;
    var ctx = canvas.getContext('2d');
    var win = weekWindow(wk.from), evs = weekEvents(WEEK_EVENTS, win.from);
    var copy = weekCopy(win.from, wk.v, evs.length, style);
    var srcs = ['/assets/img/inyourface.png', assetURL(pickBackdrop())];
    // Rows carry the show's own artwork (the post's thumbnail, else its card image, else the
    // feature image); the hosts stay off the image and only their handles are offered.
    var rows = evs.map(function (e) {
      var s = weekShowFor(e, SHOWS);
      srcs.push(assetURL((s && (s.thumb || s.image || s.img)) || ''));
      return {
        e: e, name: weekShowName(e, SHOWS), day: weekDayLabel(e.date), date: weekDateLabel(e.date), time: weekTime(e),
        venue: weekVenueShort(e.venue || (s && s.venue) || ''), serial: 'Nº ' + showCode(e.show, e.start || e.date), price: e.price, tagline: s ? showTagline(s.title) : '', info: stripEmoji(weekInfoFor(WEEK_INFO, e)),   // no emoji on any image (Harry); the caption keeps them
        thumb: null, thumbAt: srcs.length - 1
      };
    });
    loadBrandFonts()
      .then(function () { return Promise.all(srcs.map(loadImg)); })
      .then(function (imgs) {
        rows.forEach(function (row) { row.thumb = imgs[row.thumbAt]; });
        paint(ctx, spec, { rows: rows, from: win.from, copy: copy, logo: imgs[0], backdrop: imgs[1], n: rows.length, nowMs: Date.now() });
        if (done) done(null);
      })
      .catch(function (e) { if (done) done(e); });
  }

  function ensureWeekCss() {
    if (document.getElementById('iyf-week-css')) return;
    var st = document.createElement('style');
    st.id = 'iyf-week-css';
    st.textContent =
      '.iyf-week__from{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:.6rem;margin:0 auto 1rem}' +
      '.iyf-week__from input{font:inherit;padding:.45rem .6rem;border-radius:8px;border:2px solid rgba(255,243,224,.4);background:#0F0F10;color:#FFF3E0}' +
      '.iyf-week__from label{font-weight:700}' +
      '.iyf-week__list{max-width:420px;margin:.5rem auto 1rem;padding:0;list-style:none;font-size:.9rem}' +
      '.iyf-week__list li{padding:.25rem 0;border-bottom:1px solid rgba(255,243,224,.15)}' +
      '.iyf-week__actions{display:flex;flex-wrap:wrap;justify-content:center;gap:.6rem;max-width:420px;margin:.85rem auto 0}' +
      '.iyf-week__actions .lineup-lab__copy{flex:1 1 45%}' +
      '.iyf-week__row{max-width:420px;margin:.6rem auto 0;text-align:center}';
    document.head.appendChild(st);
  }

  // The /week/ page. Everything re-renders in place; the URL mirrors the state.
  function renderWeek() {
    ensureFlyerCss(); ensureWeekCss();
    var p = new URLSearchParams(window.location.search);
    var wk = {
      from: (p.get('from') || '').trim(),
      style: (p.get('style') || '').trim().toLowerCase(),
      format: (p.get('format') || '').trim().toLowerCase(),
      v: parseInt(p.get('v') || '', 10)
    };
    // A fresh load (no v in the URL) rolls a new headline each time, so reloading is a way to
    // try another; the URL then carries v, so a copied link re-opens the same words.
    if (isNaN(wk.v) || wk.v < 0) wk.v = Math.floor(Math.random() * 1000);
    if (!parseYmd(wk.from)) wk.from = ymd(new Date());
    if (!WEEK_STYLES[wk.style]) wk.style = 'classic';
    if (wk.format !== 'post') wk.format = 'story';
    function sync() {
      var q = 'from=' + enc(wk.from) + '&style=' + enc(wk.style) + '&format=' + enc(wk.format) + '&v=' + wk.v;
      try { window.history.replaceState(null, '', window.location.pathname + '?' + q); } catch (e) { /* file: or sandbox */ }
      try { window.__lineupMakerLastURL = window.location.pathname + '?' + q; } catch (e) { /* read-only env */ }
    }
    function paint() { sync(); build(); }
    function build() {
      weekRoot.textContent = '';
      var win = weekWindow(wk.from), evs = weekEvents(WEEK_EVENTS, win.from);
      var head = el('div', 'lineup-lab__head');
      head.appendChild(el('h1', 'lineup-lab__title', '📅 Week Story'));
      weekRoot.appendChild(head);
      weekRoot.appendChild(el('p', 'lineup-lab__sub', 'The Sunday story: every show from the chosen day through the next seven days, ready to post with the calendar link sticker.'));

      var fromRow = el('div', 'iyf-week__from');
      var lab = el('label', '', 'Week starting'); lab.htmlFor = 'iyf-week-from';
      var inp = document.createElement('input'); inp.type = 'date'; inp.id = 'iyf-week-from'; inp.value = wk.from;
      inp.addEventListener('change', function () { if (parseYmd(inp.value)) { wk.from = inp.value; paint(); } });
      fromRow.appendChild(lab); fromRow.appendChild(inp);
      fromRow.appendChild(el('span', 'lineup-lab__copy-hint', win.from === wk.from ? 'to ' + win.to : ''));
      weekRoot.appendChild(fromRow);

      var list = el('ul', 'iyf-week__list');
      if (!evs.length) list.appendChild(el('li', '', 'No shows in this window.'));
      evs.forEach(function (e) {
        list.appendChild(el('li', '', [weekDayLabel(e.date) + ' ' + weekDateLabel(e.date), weekTime(e), weekShowName(e, SHOWS), e.venue].filter(Boolean).join(' · ')));
      });
      weekRoot.appendChild(list);

      var panel = el('div', 'lineup-lab__flyer');
      panel.appendChild(el('h2', 'lineup-lab__outputs-title', '🎨 Share image'));
      var styleToggle = el('div', 'lineup-lab__fmt-toggle lineup-lab__style-toggle');
      [['classic', '🎞️ Polaroid'], ['ticket', '🎟️ Ticket'], ['swiss', '🔴 Swiss'], ['type', '🔠 Bold Type'], ['lava', '🌋 Lava'], ['comic', '💥 Comic'], ['flap', '🛫 Departures'], ['station', '🚉 Station'], ['chalk', '🖍️ Chalkboard'], ['menu', '🍽️ Menu'], ['halloween', '🎃 Halloween'], ['xmas', '🎄 Christmas']].forEach(function (pr) {
        var b = button('lineup-lab__fmt-btn' + (wk.style === pr[0] ? ' is-on' : ''), pr[1]);
        b.setAttribute('aria-pressed', wk.style === pr[0] ? 'true' : 'false');
        b.addEventListener('click', function () { wk.style = pr[0]; paint(); });
        styleToggle.appendChild(b);
      });
      panel.appendChild(styleToggle);
      var toggle = el('div', 'lineup-lab__fmt-toggle');
      [['story', '📱 Story 9:16'], ['post', '🖼️ Post 4:5']].forEach(function (pr) {
        var b = button('lineup-lab__fmt-btn' + (wk.format === pr[0] ? ' is-on' : ''), pr[1]);
        b.setAttribute('aria-pressed', wk.format === pr[0] ? 'true' : 'false');
        b.addEventListener('click', function () { wk.format = pr[0]; paint(); });
        toggle.appendChild(b);
      });
      panel.appendChild(toggle);

      var canvas = el('canvas', 'lineup-lab__canvas');
      canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Generated week story preview');
      panel.appendChild(canvas);
      var status = el('p', 'lineup-lab__copy-status', 'Rendering…');
      panel.appendChild(status);
      var dl = el('button', 'btn-ticket', '⬇️ Download PNG'); dl.type = 'button'; dl.disabled = true;
      panel.appendChild(dl);
      var shuffleRow = el('div', 'iyf-week__row');
      var shuffle = button('lineup-lab__copy lineup-lab__copy--quiet', '🔀 Other words');
      shuffle.addEventListener('click', function () { wk.v = wk.v + 1; paint(); });
      shuffleRow.appendChild(shuffle);
      shuffleRow.appendChild(el('span', 'lineup-lab__copy-hint', ' A different headline, same shows.'));
      panel.appendChild(shuffleRow);

      var actions = el('div', 'iyf-week__actions');
      function addCopy(label, getter, empty) {
        var b = button('lineup-lab__copy lineup-lab__copy--quiet', label);
        b.addEventListener('click', function () {
          var text = getter();
          if (!text) { status.textContent = empty || 'Nothing to copy.'; return; }
          status.textContent = '…'; copy(text, status);
        });
        actions.appendChild(b);
      }
      addCopy('＠ Copy Insta handles', function () { return weekHandlesText(evs, SHOWS, COMEDIANS); }, 'No Instagram handles for these hosts or venues.');
      addCopy('🔗 Copy calendar link', function () { return WEEK_CAL_LINK; });
      addCopy('💬 Copy caption', function () { return weekCaption(evs, SHOWS, win.from, WEEK_INFO); });
      panel.appendChild(actions);
      panel.appendChild(el('p', 'lineup-lab__copy-hint', 'Handles tag the hosts, venues and @' + IYF_IG + ' in the story; the calendar link goes in the link sticker (that is the call to action); the caption is for a post. ' + IG_PASTE_HINT));
      weekRoot.appendChild(panel);

      drawWeek(canvas, wk, wk.format, wk.style, function (err) {
        if (err) { status.textContent = 'Could not render the image, try again.'; return; }
        status.textContent = evs.length ? 'Looks good? Download, add the link sticker, post it. 🎤' : 'No shows in this window: pick another start day.';
        dl.disabled = false;
        dl.addEventListener('click', function () {
          downloadPng(canvas, 'week-' + win.from + '-' + wk.format + '.png', function () { status.textContent = 'Download failed, long-press / right-click the image to save it.'; });
        });
      });
    }
    paint();
  }

  // --- Ad Card (/adcard/): one headline over a photo or on a brand field --------------------
  // The Meta ads bank (meta-ads/creative-bank-plan.md) is evergreen: no names, no dates, no
  // prices, one sentence that names a person. Six looks, all in the flyer palette, all with
  // the text inside the key-content area so a story or a reel does not crop it. Painted by
  // drawAdCard(canvas, ad, format, done) with ad = { headline, sub, style, photo }; exposed as
  // window.__iyfDrawAdCard for script/meta-bank.ts.
  var AD_INK = '#0F0F10', AD_CREAM = '#FFF3E0', AD_YELLOW = '#FFD54F', AD_RED = '#E53935', AD_SCRIM = '#1A1A1D';
  var AD_WINTER_INK = '#2A0E0B', AD_GOLD = '#E8B84A';   // the winter look: ember scrim, gold rule (season=winter)
  function adcardSeasons() { return ['winter', 'xmas']; }
  // Where drawCover puts the focus point of an iw x ih photo on a W x H card, in card pixels.
  // focus = [x, y], 0 to 1 of the photo. Pure; exported.
  function adFocusPoint(iw, ih, W, H, focus) {
    if (!focus || !iw || !ih) return null;
    var ir = iw / ih, rr = W / H;
    if (ir > rr) { var sw = ih * rr; return [(focus[0] * iw - (iw - sw) * focus[0]) * (W / sw), focus[1] * H]; }
    var sh = iw / rr;
    return [focus[0] * W, (focus[1] * ih - (ih - sh) * focus[1]) * (H / sh)];
  }
  // The box of the post-it on a photo card: upper part, the side away from the face (right
  // without one), under the logo when it goes left, never below limitY (the top of the words).
  // A face is taken as a circle of 0.17 of the card width: the note stays beside it or above
  // it, whichever leaves the bigger note. tight says neither left 240 px. Pure; exported.
  function adPostitBox(spec, face, logoBottom, limitY, want) {
    var W = spec.w, edge = spec.keySide + 26, right = !face || face[0] < W / 2;
    var top = right ? spec.keyTop + 24 : logoBottom + 24;
    var s = Math.max(0, Math.min(want, limitY - top, W - edge * 2)), tight = false;
    if (face) {
      var R = W * 0.17;
      var beside = right ? (W - edge) - (face[0] + R) : (face[0] - R) - edge, above = face[1] - R - top;
      if (face[1] + R > top && face[1] - R < top + s) s = Math.min(s, Math.max(beside, above));
      if (s < 240) { tight = true; s = Math.min(240, Math.max(0, limitY - top)); }
    }
    return { x: right ? W - edge - s : edge, y: top, s: s, right: right, tight: tight };
  }
  function adcardStyles() { return ['photo', 'swiss', 'type', 'chalk', 'station', 'logo']; }
  var AD_STATION_BG = '/assets/img/uploads/comedybrew_featured.png';   // the station board's default backdrop; bg= in the URL overrides, empty for none
  // Shrink from startPx until the text fits in maxLines (or minPx). Returns { px, lines }.
  function adFit(ctx, text, maxW, startPx, minPx, maxLines, weight, family) {
    var px = startPx, lines;
    for (;;) { ctx.font = weight + ' ' + px + 'px ' + family; lines = wrapWords(ctx, text, maxW); if (lines.length <= maxLines || px <= minPx) break; px -= 4; }
    return { px: px, lines: lines };
  }
  function adLines(ctx, fit, x, y, color, align, lh) {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    var lineH = fit.px * (lh || 1.08);
    fit.lines.forEach(function (ln, i) { ctx.fillText(ln, x, y + (i + 1) * lineH - lineH * 0.2); });
    return y + fit.lines.length * lineH;
  }
  function adLogo(ctx, m, x, y, h, mono) {
    if (!m.logo) return 0;
    var w = h * (m.logo.width / m.logo.height);
    if (mono) drawMono(ctx, m.logo, x, y, w, h); else ctx.drawImage(m.logo, x, y, w, h);
    return w;
  }
  // 1. Photo: the room, a dark scrim from the middle down, the headline in Anton on it.
  // The rule for these ads (meta-ads/creative-bank-plan.md): one laughing audience face, large,
  // and a headline that reads as that person's caption. m.focus = [x, y] (0 to 1, from the top
  // left of the photo) keeps the face in frame when the 4:5 and 9:16 crops cut the sides.
  // m.season = 'winter' (the December and January lines, meta-ads/winter-plan.md) warms the
  // scrim: ember red where the plain look is grey ink, and a thin gold rule above the headline.
  // The photo, the face and the words are untouched; no snow, no stars, no red-and-green.
  // m.season = 'xmas' (the Christmas Special, 17 December 2026) keeps the ember scrim and ties
  // the card to the Sinned flyer: its fairy lights along the top, its red ribbon where winter
  // draws the gold rule, a little seeded snow that stays off the face, the note and the words.
  // m.postit (any season) sticks a confession on the photo: the flyer's post-it, see adPostit.
  function paintAdPhoto(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 30, maxW = W - pad * 2;
    var xmas = m.season === 'xmas', winter = m.season === 'winter' || xmas;
    ctx.fillStyle = winter ? AD_WINTER_INK : AD_INK; ctx.fillRect(0, 0, W, H);
    if (m.photo) drawCover(ctx, m.photo, 0, 0, W, H, m.focus ? m.focus[0] : undefined, m.focus ? m.focus[1] : undefined);
    var g = ctx.createLinearGradient(0, H * 0.3, 0, H);
    if (winter) { g.addColorStop(0, 'rgba(96,28,14,0)'); g.addColorStop(0.45, 'rgba(96,28,14,0.74)'); g.addColorStop(1, 'rgba(42,14,11,0.96)'); }
    else { g.addColorStop(0, 'rgba(15,15,16,0)'); g.addColorStop(0.45, 'rgba(15,15,16,0.72)'); g.addColorStop(1, 'rgba(15,15,16,0.95)'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (xmas) drawSinnedLights(ctx, spec, story ? 112 : 6);
    var logoH = story ? 130 : 100, logoW = adLogo(ctx, m, pad - 10, spec.keyTop + 10, logoH);
    var bottom = H - spec.keyBottom - 26;
    var sub = m.sub ? adFit(ctx, m.sub, maxW, story ? 46 : 40, 30, 2, '600', FONT_BODY) : null;
    var subH = sub ? sub.lines.length * sub.px * 1.2 + 18 : 0;
    var head = adFit(ctx, m.headline, maxW, story ? 124 : 108, 56, 3, '400', FONT_DISPLAY);
    var headH = head.lines.length * head.px * 1.04;
    var y = bottom - subH - headH;
    var wordsTop = y - 10, ribH = story ? 58 : 50;
    if (xmas) { wordsTop = y - 14 - ribH - 8; drawSinnedRibbon(ctx, 0, y - 14 - ribH / 2, ribH, pad); }
    else if (winter) { ctx.fillStyle = AD_GOLD; ctx.fillRect(pad, y - (story ? 34 : 28), Math.round(maxW * 0.22), story ? 8 : 6); }
    ctx.font = '400 ' + head.px + 'px ' + FONT_DISPLAY;
    adLines(ctx, head, pad, y, AD_CREAM, 'left', 1.04);
    if (sub) { ctx.font = '600 ' + sub.px + 'px ' + FONT_BODY; adLines(ctx, sub, pad, bottom - subH + 10, AD_YELLOW, 'left', 1.2); }
    if (!xmas && !m.postit) return;
    var face = m.photo ? adFocusPoint(m.photo.width, m.photo.height, W, H, m.focus) : null;
    var keep = [{ x: 0, y: wordsTop, w: W, h: H - wordsTop }, { x: pad - 20, y: spec.keyTop, w: logoW + 30, h: logoH + 20 }];
    if (face) keep.push({ x: face[0] - W * 0.2, y: face[1] - W * 0.24, w: W * 0.4, h: W * 0.5 });
    if (m.postit) keep.push(adPostit(ctx, spec, m.postit, face, spec.keyTop + 10 + logoH, wordsTop - 14));
    if (xmas) sinnedSnow(ctx, spec, snowRand(ticketHash(m.headline + '|xmas')), story ? 110 : 80, 5, keep, 0);
  }
  // The post-it on a photo card: the flyer's sheet and fold, the confession in marker ink,
  // tilted by a seed of its own words. As big as its box allows up to 400 px (story 430), then
  // shrunk to the text so a short line does not sit on an empty sheet. Returns its box.
  function adPostit(ctx, spec, text, face, logoBottom, limitY) {
    var story = spec.format === 'story', box = adPostitBox(spec, face, logoBottom, limitY, story ? 430 : 400);
    var rnd = snowRand(ticketHash(text + '|postit')), fit = null, s = box.s;
    function fitAt(size) {
      var iw = size * 0.82, ih = size * 0.7;
      for (var px = story ? 64 : 60; px >= 24; px -= 2) {
        ctx.font = px + 'px ' + FONT_ACCENT;
        var lines = wrapWords(ctx, text, iw), wide = 0;
        lines.forEach(function (ln) { wide = Math.max(wide, ctx.measureText(ln).width); });
        if (lines.length * px * 1.14 <= ih && wide <= iw) return { px: px, lines: lines, wide: wide };
      }
      return { px: 24, lines: wrapWords(ctx, text, iw), wide: iw };
    }
    fit = fitAt(s);
    var need = Math.max(fit.wide / 0.82, fit.lines.length * fit.px * 1.14 / 0.7, 260);
    if (need < s) { s = Math.round(need); fit = fitAt(s); }
    var cx = box.right ? box.x + box.s - s / 2 : box.x + s / 2, cy = box.y + s / 2;
    var fold = Math.round(s * 0.14), sx = box.right ? -1 : 1, lh = fit.px * 1.14;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate((box.right ? 1 : -1) * (2.5 + rnd() * 2) * Math.PI / 180);
    sinnedPaper(ctx, s, s, fold, sx);
    sinnedFold(ctx, s, s, fold, sx);
    ctx.fillStyle = AD_INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = fit.px + 'px ' + FONT_ACCENT;
    var ty = -s * 0.02 - (fit.lines.length - 1) * lh / 2;
    fit.lines.forEach(function (ln, i) { ctx.fillText(ln, 0, ty + i * lh); });
    ctx.restore();
    return { x: cx - s / 2 - 14, y: cy - s / 2 - 14, w: s + 28, h: s + 34 };
  }
  // 2. Swiss: the near-white paper, one red circle, Inter 800 flush left in ink.
  function paintAdSwiss(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 34, maxW = W - pad * 2;
    ctx.fillStyle = SWISS_PAPER; ctx.fillRect(0, 0, W, H);
    var r = Math.round(W * 0.21);
    ctx.fillStyle = AD_RED; ctx.beginPath(); ctx.arc(W - pad - r * 0.55, spec.keyTop + r * 0.85, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = AD_RED; ctx.font = '700 ' + (story ? 40 : 34) + 'px ' + FONT_BODY; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('ZÜRICH', pad, spec.keyTop + (story ? 60 : 50));
    ctx.fillStyle = AD_INK; ctx.fillRect(pad, spec.keyTop + (story ? 84 : 70), Math.round(maxW * 0.28), 6);
    var y = spec.keyTop + r * 1.9 + (story ? 60 : 30);
    var head = adFit(ctx, m.headline, maxW, story ? 118 : 100, 52, 4, '800', FONT_BODY);
    ctx.font = '800 ' + head.px + 'px ' + FONT_BODY;
    y = adLines(ctx, head, pad, y, AD_INK, 'left', 1.02) + (story ? 34 : 24);
    if (m.sub) { var sub = adFit(ctx, m.sub, maxW, story ? 46 : 40, 30, 2, '600', FONT_BODY); ctx.font = '600 ' + sub.px + 'px ' + FONT_BODY; y = adLines(ctx, sub, pad, y, AD_RED, 'left', 1.2); }
    // The logo sits on the key-content floor, or under the words when they reach that far
    // (the story card's floor is high, for Reels).
    var lh = story ? 96 : 80, logoY = H - spec.keyBottom - lh - 10;
    if (y + 20 > logoY) logoY = y + 20;
    adLogo(ctx, m, pad, logoY, lh);
  }
  // 3. Bold Type: ink field, the headline in Anton capitals as big as it goes, a red bar for the sub.
  function paintAdType(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 30, maxW = W - pad * 2;
    ctx.fillStyle = AD_INK; ctx.fillRect(0, 0, W, H);
    var lh = story ? 120 : 96, lw = adLogo(ctx, m, 0, 0, 0);   // measured below
    if (m.logo) { lw = lh * (m.logo.width / m.logo.height); ctx.drawImage(m.logo, W / 2 - lw / 2, spec.keyTop + 8, lw, lh); }
    var barH = m.sub ? (story ? 150 : 120) : 0, barY = H - spec.keyBottom - barH;
    var top = spec.keyTop + lh + (story ? 60 : 36), avail = barY - top - (story ? 40 : 24);
    var head = adFit(ctx, String(m.headline).toUpperCase(), maxW, story ? 176 : 150, 64, 4, '400', FONT_DISPLAY);
    var lineH = head.px * 1.0, blockH = head.lines.length * lineH;
    while (blockH > avail && head.px > 64) { head = adFit(ctx, String(m.headline).toUpperCase(), maxW, head.px - 8, 64, 4, '400', FONT_DISPLAY); lineH = head.px * 1.0; blockH = head.lines.length * lineH; }
    ctx.font = '400 ' + head.px + 'px ' + FONT_DISPLAY;
    var y = top + (avail - blockH) / 2;
    ctx.fillStyle = AD_CREAM; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    head.lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, y + (i + 1) * lineH - lineH * 0.14); });
    if (m.sub) {
      ctx.fillStyle = AD_RED; ctx.fillRect(0, barY, W, barH);
      var sub = adFit(ctx, m.sub, maxW, story ? 48 : 42, 30, 2, '700', FONT_BODY);
      ctx.font = '700 ' + sub.px + 'px ' + FONT_BODY; ctx.fillStyle = AD_CREAM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var sl = sub.px * 1.15, sy = barY + barH / 2 - (sub.lines.length - 1) * sl / 2;
      sub.lines.forEach(function (ln, i) { ctx.fillText(ln, W / 2, sy + i * sl); });
    }
  }
  // 4. Chalkboard: the week story's board, the headline in chalk marker, the sub in chalk white.
  function paintAdChalk(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 40, maxW = W - pad * 2;
    var rnd = chalkRnd('adcard|' + m.headline), bg = chalkRnd('chalk|board');
    ctx.fillStyle = CHALK_BOARD; ctx.fillRect(0, 0, W, H);
    var vg = ctx.createRadialGradient(W / 2, H * 0.4, H * 0.1, W / 2, H * 0.5, H * 0.8);
    vg.addColorStop(0, 'rgba(255,255,255,0.05)'); vg.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.fillStyle = CHALK_WHITE;
    for (var i = 0; i < 900; i++) { ctx.globalAlpha = 0.03 + bg() * 0.09; ctx.fillRect(bg() * W, bg() * H, 1 + bg() * 2, 1 + bg() * 2); }
    for (var s = 0; s < 4; s++) { ctx.globalAlpha = 0.035; ctx.beginPath(); ctx.ellipse(bg() * W, bg() * H, 120 + bg() * 220, 40 + bg() * 60, bg() * Math.PI, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    var fx = spec.keySide + 8, fy = spec.keyTop - 6, fw = W - fx * 2, fh = H - spec.keyBottom - fy + 4;
    chalkLine(ctx, fx, fy, fx + fw, fy, CHALK_WHITE, 3, bg); chalkLine(ctx, fx + fw, fy, fx + fw, fy + fh, CHALK_WHITE, 3, bg);
    chalkLine(ctx, fx + fw, fy + fh, fx, fy + fh, CHALK_WHITE, 3, bg); chalkLine(ctx, fx, fy + fh, fx, fy, CHALK_WHITE, 3, bg);
    var lh = story ? 120 : 96;
    if (m.logo) { var lw = lh * (m.logo.width / m.logo.height); ctx.save(); ctx.globalAlpha = 0.9; drawMono(ctx, m.logo, W / 2 - lw / 2, spec.keyTop + 18, lw, lh); ctx.restore(); }
    var head = adFit(ctx, m.headline, maxW, story ? 112 : 96, 52, 3, '400', FONT_ACCENT);
    var sub = m.sub ? adFit(ctx, m.sub, maxW, story ? 52 : 46, 32, 2, '400', FONT_ACCENT) : null;
    var lineH = head.px * 1.12, blockH = head.lines.length * lineH + (sub ? 40 + sub.lines.length * sub.px * 1.2 : 0);
    var top = spec.keyTop + lh + 40, floor = H - spec.keyBottom - 30;
    var y = top + Math.max(0, (floor - top - blockH) / 2);
    head.lines.forEach(function (ln, i) { chalkText(ctx, ln, W / 2, y + (i + 1) * lineH - lineH * 0.2, head.px + 'px ' + FONT_ACCENT, CHALK_YELLOW, 'center', rnd); });
    y += head.lines.length * lineH;
    ctx.font = head.px + 'px ' + FONT_ACCENT;
    var lastW = ctx.measureText(head.lines[head.lines.length - 1]).width;
    chalkLine(ctx, W / 2 - lastW / 2, y + 2, W / 2 + lastW / 2, y + 6, CHALK_YELLOW, 4, rnd);
    if (sub) { y += 40; sub.lines.forEach(function (ln, i) { chalkText(ctx, ln, W / 2, y + (i + 1) * sub.px * 1.2 - sub.px * 0.2, sub.px + 'px ' + FONT_ACCENT, CHALK_WHITE, 'center', rnd); }); }
  }
  // 5. Station board: the indigo board with a red notice banner carrying the headline; the sub
  //    lines (split on " | ") are the white rows, the last row gets the red "DO" box.
  function paintAdStation(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story';
    ctx.fillStyle = WEEK_INK; ctx.fillRect(0, 0, W, H);
    // A subtle backdrop (Harry, 2026-09-13): the show photo behind the board, most of the way to ink.
    if (m.bg) { drawCover(ctx, m.bg, 0, 0, W, H); ctx.fillStyle = 'rgba(15,15,16,0.8)'; ctx.fillRect(0, 0, W, H); }
    var lh = story ? 100 : 80, y = spec.keyTop + 6;
    if (m.logo) { var lw = lh * (m.logo.width / m.logo.height); ctx.drawImage(m.logo, W / 2 - lw / 2, y, lw, lh); }
    y += lh + (story ? 22 : 16);
    var bx = spec.keySide + 4, bw = W - bx * 2;
    var pad = bx + 14, innerW = W - pad * 2;
    var head = adFit(ctx, m.headline, innerW - (story ? 110 : 90), story ? 56 : 46, 30, 3, '700', FONT_BODY);
    var banH = Math.max(story ? 168 : 140, head.lines.length * head.px * 1.2 + 40);
    // The board is as tall as its rows (banner, strip, rows, a foot), centred in the room left
    // under the logo, so three rows do not sit on an empty field.
    var rows = String(m.sub || '').split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    var stripH = story ? 60 : 50, rowH = story ? 118 : 96, rpx = story ? 44 : 38;
    var boardH = banH + stripH + rows.length * rowH + (story ? 40 : 30), floor = H - spec.keyBottom - 14;
    y += Math.max(0, Math.floor((floor - y - boardH) / 2));
    ctx.fillStyle = STATION_BLUE; ctx.fillRect(bx, y, bw, boardH);
    ctx.fillStyle = WEEK_RED; ctx.fillRect(bx, y, bw, banH);
    var pb = Math.round((story ? 168 : 140) * 0.42), px0 = pad, py0 = y + (banH - pb) / 2;
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.strokeRect(px0, py0, pb, pb);
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '400 ' + Math.round(pb * 0.7) + 'px ' + FONT_DISPLAY; ctx.fillText('★', px0 + pb / 2, py0 + pb / 2 + 2);
    ctx.font = '700 ' + head.px + 'px ' + FONT_BODY; ctx.textAlign = 'left';
    var tx = px0 + pb + 22, hl = head.px * 1.2, hTop = y + (banH - hl * head.lines.length) / 2;
    head.lines.forEach(function (ln, i) { ctx.fillText(ln, tx, hTop + hl * (i + 0.5)); });
    y += banH;
    ctx.fillStyle = STATION_GREY; ctx.fillRect(bx, y, bw, stripH);
    ctx.fillStyle = STATION_BLUE; ctx.font = '700 ' + (story ? 30 : 26) + 'px ' + FONT_BODY; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText('Zürich', pad, y + stripH / 2); ctx.textAlign = 'right'; ctx.fillText('Nach · Gleis · Hinweis', W - pad, y + stripH / 2);
    y += stripH;
    rows.forEach(function (row, i) {
      var ry = y + i * rowH;
      ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.font = '700 ' + rpx + 'px ' + FONT_BODY;
      var fit = adFit(ctx, row, innerW - (i === rows.length - 1 ? 150 : 0), rpx, 26, 2, '700', FONT_BODY);
      ctx.font = '700 ' + fit.px + 'px ' + FONT_BODY;
      var rl = fit.px * 1.15, rTop = ry + rowH / 2 - (fit.lines.length - 1) * rl / 2;
      fit.lines.forEach(function (ln, k) { ctx.fillText(ln, pad, rTop + k * rl); });
      if (i === rows.length - 1) { ctx.fillStyle = WEEK_RED; var boxW = 120, boxH = rowH - 28; ctx.fillRect(W - pad - boxW, ry + 14, boxW, boxH); ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.font = '700 ' + (story ? 40 : 34) + 'px ' + FONT_BODY; ctx.fillText('DO', W - pad - boxW / 2, ry + rowH / 2); }
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(bx + 10, ry + rowH - 1, bw - 20, 1);
    });
  }
  // 6. Logo: brand red, the logo big, the headline under it in Anton cream, the sub in ink.
  function paintAdLogo(ctx, spec, m) {
    var W = spec.w, H = spec.h, story = spec.format === 'story', pad = spec.keySide + 30, maxW = W - pad * 2;
    ctx.fillStyle = AD_RED; ctx.fillRect(0, 0, W, H);
    var sub = m.sub ? adFit(ctx, m.sub, maxW, story ? 46 : 40, 30, 2, '700', FONT_BODY) : null;
    var head = adFit(ctx, m.headline, maxW, story ? 116 : 100, 56, 3, '400', FONT_DISPLAY);
    var headH = head.lines.length * head.px * 1.04, subH = sub ? sub.lines.length * sub.px * 1.2 + 20 : 0;
    var lw = Math.round(W * (story ? 0.56 : 0.5)), lh = m.logo ? lw * (m.logo.height / m.logo.width) : lw;
    var total = lh + (story ? 60 : 44) + headH + subH, top = spec.keyTop + Math.max(0, (H - spec.keyTop - spec.keyBottom - total) / 2);
    if (m.logo) ctx.drawImage(m.logo, W / 2 - lw / 2, top, lw, lh);
    var y = top + lh + (story ? 60 : 44);
    ctx.font = '400 ' + head.px + 'px ' + FONT_DISPLAY;
    y = adLines(ctx, head, W / 2, y, AD_CREAM, 'center', 1.04);
    if (sub) { ctx.font = '700 ' + sub.px + 'px ' + FONT_BODY; adLines(ctx, sub, W / 2, y + 20, AD_INK, 'center', 1.2); }
  }
  var AD_STYLES = { photo: paintAdPhoto, swiss: paintAdSwiss, type: paintAdType, chalk: paintAdChalk, station: paintAdStation, logo: paintAdLogo };

  // "0.3,0.4" or [0.3, 0.4] to a clamped pair; anything else is no focus (centre crop).
  function parseFocus(v) {
    var a = typeof v === 'string' ? v.split(',') : Array.isArray(v) ? v : null;
    if (!a || a.length !== 2) return null;
    var x = parseFloat(a[0]), y = parseFloat(a[1]);
    if (isNaN(x) || isNaN(y)) return null;
    return [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  }
  // ad = { headline, sub, style, photo, focus, season, postit } (photo a root-relative gallery
  // path or empty; focus "x,y" or [x, y], the point of the photo to keep in frame; season one of
  // adcardSeasons(); postit a handwritten line of up to 60 characters; the last three photo look only).
  function drawAdCard(canvas, ad, format, done) {
    var paint = AD_STYLES[ad.style] || paintAdPhoto;
    // Ad cards also run on Reels, whose own controls cover the bottom third and the top strip:
    // a story card keeps its words above that (Stories and Reels safe zone), post cards as before.
    var spec = format === 'story' ? Object.assign({}, flyerSpec(format), { keyTop: 270, keyBottom: 690 }) : flyerSpec(format);
    canvas.width = spec.w; canvas.height = spec.h;
    var ctx = canvas.getContext('2d');
    var bg = ad.bg !== undefined ? ad.bg : (ad.style === 'station' ? AD_STATION_BG : '');
    var srcs = ['/assets/img/inyourface.png', assetURL(ad.photo || ''), assetURL(bg || '')];
    loadBrandFonts()
      .then(function () { return Promise.all(srcs.map(function (s) { return s ? loadImg(s) : Promise.resolve(null); })); })
      .then(function (imgs) {
        paint(ctx, spec, { headline: stripEmoji(ad.headline || ''), sub: stripEmoji(ad.sub || ''), logo: imgs[0], photo: imgs[1], bg: imgs[2], focus: parseFocus(ad.focus), season: adcardSeasons().indexOf(ad.season) >= 0 ? ad.season : '', postit: stripEmoji(String(ad.postit || '')).trim().slice(0, 60) });
        if (done) done(null);
      })
      .catch(function (e) { if (done) done(e); });
  }

  // The /adcard/ page: a small form, the canvas, a download button; the URL mirrors the state.
  function renderAdcard() {
    ensureFlyerCss(); ensureWeekCss();
    var p = new URLSearchParams(window.location.search);
    var ad = { headline: (p.get('headline') || 'Lost in Zürich? Find your funny.').trim(), sub: (p.get('sub') || '').trim(), style: (p.get('style') || 'photo').trim().toLowerCase(), photo: (p.get('photo') || '').trim(), focus: (p.get('focus') || '').trim(), bg: p.has('bg') ? (p.get('bg') || '').trim() : undefined, season: (p.get('season') || '').trim().toLowerCase(), postit: (p.get('postit') || '').trim().slice(0, 60), format: (p.get('format') || 'post').trim().toLowerCase() };
    if (!AD_STYLES[ad.style]) ad.style = 'photo';
    if (adcardSeasons().indexOf(ad.season) < 0) ad.season = '';
    if (ad.format !== 'story') ad.format = 'post';
    function sync() {
      var q = 'headline=' + enc(ad.headline) + '&sub=' + enc(ad.sub) + '&style=' + enc(ad.style) + '&photo=' + enc(ad.photo) + (ad.focus ? '&focus=' + enc(ad.focus) : '') + (ad.bg !== undefined ? '&bg=' + enc(ad.bg) : '') + (ad.season ? '&season=' + enc(ad.season) : '') + (ad.postit ? '&postit=' + enc(ad.postit) : '') + '&format=' + enc(ad.format);
      try { window.history.replaceState(null, '', window.location.pathname + '?' + q); } catch (e) { /* sandbox */ }
    }
    function build() {
      adRoot.textContent = '';
      var head = el('div', 'lineup-lab__head');
      head.appendChild(el('h1', 'lineup-lab__title', '🪧 Ad Card'));
      adRoot.appendChild(head);
      adRoot.appendChild(el('p', 'lineup-lab__sub', 'One headline, one line under it, one look. The Meta ads bank renders through this page; by hand it makes one image.'));
      var form = el('div', 'iyf-week__from');
      function field(label, key, wide) {
        var lab = el('label', '', label); var inp = document.createElement('input'); inp.type = 'text'; inp.value = ad[key]; inp.style.minWidth = wide ? '320px' : '200px';
        inp.addEventListener('change', function () { ad[key] = inp.value.trim(); paint(); }); lab.appendChild(inp); form.appendChild(lab);
      }
      field('Headline', 'headline', true); field('Sub', 'sub', true); field('Photo path', 'photo', true); field('Focus x,y (0 to 1, the face)', 'focus', false); field('Post-it (photo look, 60 characters)', 'postit', true);
      adRoot.appendChild(form);
      var styles = el('div', 'iyf-week__actions');
      adcardStyles().forEach(function (s) { var b = el('button', 'lineup-lab__copy' + (s === ad.style ? ' is-active' : ''), s); b.type = 'button'; b.addEventListener('click', function () { ad.style = s; paint(); }); styles.appendChild(b); });
      ['post', 'story'].forEach(function (f) { var b = el('button', 'lineup-lab__copy' + (f === ad.format ? ' is-active' : ''), f); b.type = 'button'; b.addEventListener('click', function () { ad.format = f; paint(); }); styles.appendChild(b); });
      // The season tint, photo look only: plain, or one of adcardSeasons().
      [''].concat(adcardSeasons()).forEach(function (s) { var b = el('button', 'lineup-lab__copy' + (s === ad.season ? ' is-active' : ''), s || 'plain'); b.type = 'button'; b.addEventListener('click', function () { ad.season = s; paint(); }); styles.appendChild(b); });
      adRoot.appendChild(styles);
      var canvas = document.createElement('canvas'); canvas.className = 'lineup-lab__flyer'; canvas.style.maxWidth = '420px'; canvas.style.width = '100%'; canvas.style.display = 'block'; canvas.style.margin = '1rem auto';
      adRoot.appendChild(canvas);
      var row = el('div', 'iyf-week__row');
      var dl = el('a', 'lineup-lab__copy', 'Download PNG'); dl.href = '#'; dl.addEventListener('click', function (ev) { ev.preventDefault(); var a = document.createElement('a'); a.download = 'adcard-' + ad.style + '-' + ad.format + '.png'; a.href = canvas.toDataURL('image/png'); a.click(); });
      row.appendChild(dl); adRoot.appendChild(row);
      drawAdCard(canvas, ad, ad.format, function (e) { if (e) adRoot.appendChild(el('p', 'lineup-lab__sub', 'Could not draw: ' + e)); });
    }
    function paint() { sync(); build(); }
    paint();
  }

  // Test/preview seam: expose the flyer entry points on window (browser-only, mirrors
  // __lineupMakerLastURL). Lets a harness render a flyer headlessly without walking the
  // wizard UI. No-op in read-only envs.
  try {
    window.__iyfDrawFlyer = drawFlyer; window.__iyfOpenFlyer = openFlyer; window.__iyfDrawWeek = drawWeek; window.__iyfDrawAdCard = drawAdCard;
    window.__iyfFlyerHandles = flyerHandles; window.__iyfFlyerHandlesText = flyerHandlesText;
  } catch (e) { /* read-only env */ }

  // --- route -----------------------------------------------------------------
  function render() {
    root.textContent = '';
    var stage = state.stage || inferStage();
    if (stage === 'order') return renderOrder();
    if (stage === 'pick') return show ? renderPick() : renderShowPicker();
    if (stage === 'format') return show ? renderFormat() : renderShowPicker();
    return renderShowPicker();
  }
  if (adRoot) renderAdcard(); else if (weekRoot) renderWeek(); else render();
})();
