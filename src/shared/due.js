// Classic script shared by the page (side-effect import) and the service worker (importScripts).
// No import/export statements here on purpose: service workers load it with importScripts().
// Exposes globalThis.PetalDue.
(function (root) {
  var EARLY_MS = 3 * 60 * 60 * 1000; // a reminder may show up to 3 h early (background checks are irregular)
  var KEEP_DAYS = 60; // how long delivered ids are remembered after their event

  function utcDay(y, m, d) {
    return Math.round(Date.UTC(y, m - 1, d) / 86400000);
  }

  function daysLeft(eventDay, nowMs) {
    var p = eventDay.split('-').map(Number);
    var n = new Date(nowMs);
    return utcDay(p[0], p[1], p[2]) - utcDay(n.getFullYear(), n.getMonth() + 1, n.getDate());
  }

  function sameLocalDay(a, b) {
    var x = new Date(a);
    var y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  }

  // Reminders to handle now, as groups: { entry, ids, silent }.
  // - Several pending reminders for the same event collapse into one (the one closest to the event);
  //   `ids` lists all of them so the caller marks every one as delivered.
  // - silent: true when another reminder for the same event is still coming LATER TODAY. Mark it
  //   delivered but do not show it (avoids a stale "1 week before" alert plus the 09:00 one on the day).
  function pickDue(schedule, delivered, nowMs) {
    var groups = new Map();
    var laterToday = new Set();
    for (var i = 0; i < schedule.length; i++) {
      var e = schedule[i];
      if (delivered[e.id] || nowMs >= e.endAt) continue;
      if (nowMs < e.fireAt - EARLY_MS) {
        if (sameLocalDay(e.fireAt, nowMs)) laterToday.add(e.eventKey);
        continue;
      }
      var g = groups.get(e.eventKey);
      if (!g) groups.set(e.eventKey, { entry: e, ids: [e.id], silent: false });
      else {
        g.ids.push(e.id);
        if (e.fireAt > g.entry.fireAt) g.entry = e;
      }
    }
    var out = [];
    groups.forEach(function (g, key) {
      g.silent = laterToday.has(key);
      out.push(g);
    });
    return out;
  }

  // "in 3 days" / "pēc 3 dienām" in the reminder's own language (the page stores tpl.locale).
  function inDays(n, locale) {
    try {
      return new Intl.RelativeTimeFormat(locale || 'en', { numeric: 'auto' }).format(n, 'day');
    } catch (e) {
      return 'in ' + n + ' days';
    }
  }

  function titleFor(entry, nowMs) {
    var n = daysLeft(entry.eventDay, nowMs);
    if (n <= 0) return entry.tpl.today;
    if (n === 1) return entry.tpl.tomorrow;
    // {in} -> "in 3 days" in the entry's language; {n} -> the bare number (schedules saved by older versions)
    return entry.tpl.future.replace('{in}', inDays(n, entry.tpl.locale)).replace('{n}', String(n));
  }

  // delivered = { [entryId]: eventDay }. Mutates and returns it.
  function markDelivered(delivered, groups) {
    groups.forEach(function (g) {
      g.ids.forEach(function (id) { delivered[id] = g.entry.eventDay; });
    });
    return delivered;
  }

  function prune(delivered, nowMs) {
    Object.keys(delivered).forEach(function (id) {
      if (daysLeft(delivered[id], nowMs) < -KEEP_DAYS) delete delivered[id];
    });
    return delivered;
  }

  root.PetalDue = { EARLY_MS: EARLY_MS, daysLeft: daysLeft, pickDue: pickDue, titleFor: titleFor, markDelivered: markDelivered, prune: prune };
})(typeof self !== 'undefined' ? self : globalThis);
