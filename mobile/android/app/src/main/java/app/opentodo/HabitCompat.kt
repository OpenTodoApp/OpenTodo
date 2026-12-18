package app.opentodo

import org.json.JSONObject

/**
 * Compatibility bridge for OpenTodo servers whose web bundle predates `habits` in `publishWidget`
 * (android-habit-widget):
 * - When an older server publishes widget data without `habits` (and the account is unlocked),
 *   [enrichScript] reads active habits, occurrence records, and tallies directly from the page's
 *   own `opentodo` IndexedDB database (read-only) and republishes them through `publishWidget`.
 * - When the user taps a Habit widget against an older server, [toggleScript] activates on
 *   `/habits?habit=...` and clicks the server's own `[data-check-in]` button so the toggle is
 *   written as genuine op-log entries and synced through the web app.
 *
 * Against an updated server that publishes `habits` natively, [needsEnrich] is false and neither
 * script takes any action.
 */
object HabitCompat {
    const val COMPAT_FLAG = "_habitCompat"

    /** Parsed wire entry `<id>@<YYYY-MM-DD>:<check|tiny|uncheck>` queued by [WidgetStore.toggleHabit]. */
    data class HabitAction(val id: String, val date: String, val op: String, val amount: Double? = null)

    private val WIRE_RE = Regex("^(.+)@(\\d{4}-\\d{2}-\\d{2}):(check|tiny|uncheck)$")

    fun parseWireEntry(entry: String): HabitAction? {
        val m = WIRE_RE.matchEntire(entry.substringBefore("~")) ?: return null
        val amount = if ("~" in entry) entry.substringAfter("~").toDoubleOrNull()?.takeIf { it.isFinite() && it >= 0 } ?: return null else null
        return HabitAction(m.groupValues[1], m.groupValues[2], m.groupValues[3], amount)
    }

    /**
     * JSON body for `POST /api/v1/habits/{id}/log` matching `internal/httpapi/habits.go`.
     * Sends no plaintext note, so it also succeeds on end-to-end encrypted accounts.
     */
    fun restLogBody(action: HabitAction, habit: HabitModel.Habit?, timezone: String): String =
        JSONObject().apply {
            put("date", action.date)
            if (timezone.isNotEmpty()) put("timezone", timezone)
            if (action.amount != null) {
                put("set_amount", action.amount)
            } else if (habit?.isAmount == true) {
                if (action.op == HabitPending.OP_UNCHECK) {
                    put("set_amount", 0)
                } else {
                    put("set_amount", (habit.amount ?: 0.0) + (habit.step ?: 1.0))
                }
            } else {
                val state = when (action.op) {
                    HabitPending.OP_TINY -> "tiny"
                    HabitPending.OP_UNCHECK -> "clear"
                    else -> "done"
                }
                put("state", state)
            }
        }.toString()

    /** True when [json] is an unlocked widget payload that lacks a `habits` array and hasn't been enriched yet. */
    fun needsEnrich(json: String?): Boolean {
        if (json.isNullOrEmpty()) return false
        val o = try { JSONObject(json) } catch (e: Exception) { return false }
        if (o.optBoolean("locked", false)) return false
        if (o.optBoolean(COMPAT_FLAG, false)) return false
        return !o.has("habits")
    }

    /** True when [json] was natively published with `habits` by an updated server (not our compat enricher). */
    fun hasNativeHabits(json: String?): Boolean {
        if (json.isNullOrEmpty()) return false
        val o = try { JSONObject(json) } catch (e: Exception) { return false }
        return o.has("habits") && !o.optBoolean(COMPAT_FLAG, false)
    }

    /**
     * JS evaluated in the WebView after an older server calls `publishWidget(rawJson)`.
     * Reads `opentodo` IndexedDB (read-only) and posts the enriched payload back via `opentodoNative`.
     */
    private val metricsScript by lazy {
        requireNotNull(HabitCompat::class.java.getResourceAsStream("/habit-metrics.js")).bufferedReader().use { it.readText() }
    }

    fun enrichScript(rawJson: String): String {
        val quoted = JSONObject.quote(rawJson)
        return """
            (function () {
              if (!window.opentodoNative || !window.indexedDB) return;
              $metricsScript
              var data;
              try { data = JSON.parse($quoted); } catch (e) { return; }
              if (!data || data.locked || Array.isArray(data.habits)) return;
              window.__opentodoLegacyHabits = true;
              function pad(n) { return n < 10 ? '0' + n : '' + n; }
              function isoLocal(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
              function dayNum(iso) {
                var p = iso.split('-');
                return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000);
              }
              function isoFromNum(z) { return new Date(z * 86400000).toISOString().slice(0, 10); }
              var today = (typeof data.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.today)) ? data.today : isoLocal(new Date());
              var todayZ = dayNum(today);

              var sent = false;
              function emit(obj) {
                if (sent) return;
                sent = true;
                try {
                  obj.$COMPAT_FLAG = true;
                  window.opentodoNative.postMessage(JSON.stringify({ method: 'publishWidget', args: [JSON.stringify(obj)] }));
                } catch (e) {}
              }
              var req;
              try { req = indexedDB.open('opentodo'); } catch (e) { emit(data); return; }
              // Only the web app may create its schema on a fresh install.
              req.onupgradeneeded = function () { req.transaction.abort(); };
              req.onerror = function () { emit(data); };
              req.onsuccess = function () {
                var db = req.result;
                try {
                  if (!db.objectStoreNames.contains('tasks')) { db.close(); emit(data); return; }
                  var hasTallies = db.objectStoreNames.contains('habitTallies');
                  var stores = hasTallies ? ['tasks', 'habitTallies'] : ['tasks'];
                  var tx = db.transaction(stores, 'readonly');
                  var tasksReq = tx.objectStore('tasks').getAll();
                  var talliesReq = hasTallies ? tx.objectStore('habitTallies').getAll() : null;
                  tx.oncomplete = function () {
                    try {
                      var tasks = tasksReq.result || [];
                      var tallies = talliesReq ? (talliesReq.result || []) : [];
                      var byId = {};
                      for (var i = 0; i < tasks.length; i++) {
                        if (tasks[i] && tasks[i].id) byId[tasks[i].id] = tasks[i];
                      }
                      var active = [];
                      for (var i = 0; i < tasks.length; i++) {
                        var t = tasks[i];
                        if (t && t.habit && !t.deleted_at && !t.completed_at && !t.series_id && !t.habit_graduated_at) {
                          active.push(t);
                        }
                      }
                      active.sort(function (a, b) { return (a.position || 0) - (b.position || 0); });

                      function lineageIds(series) {
                        var set = {};
                        var cur = series;
                        var guard = 0;
                        while (cur && cur.id && !set[cur.id] && guard++ < 32) {
                          set[cur.id] = true;
                          var prev = cur.split_from && cur.split_from.series ? byId[cur.split_from.series] : null;
                          cur = prev;
                        }
                        return set;
                      }

                      // Legacy occurrence ids may differ from the engine's deterministic ids.
                      var metricRows = tasks.map(function (row) {
                        if (!row || !row.series_id || !row.occurrence_date) return row;
                        var id = widgetMetrics.occurrenceId(row.series_id, row.occurrence_date);
                        return row.id === id ? row : Object.assign({}, row, { id: id });
                      });
                      var rowsOf = widgetMetrics.habitRowsOf(metricRows);
                      var habits = [];
                      for (var i = 0; i < active.length && habits.length < 50; i++) {
                        var h = active[i];
                        var lin = lineageIds(h);
                        var recByDate = {};
                        for (var j = 0; j < tasks.length; j++) {
                          var r = tasks[j];
                          if (!r || r.deleted_at || !r.series_id || !lin[r.series_id]) continue;
                          var d = r.occurrence_date || (r.due && r.due.date) || (r.completed_at ? isoLocal(new Date(r.completed_at)) : null);
                          if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
                          if (r.skipped) { if (!recByDate[d]) recByDate[d] = 'skipped'; }
                          else if (r.tiny) { if (recByDate[d] !== 'done') recByDate[d] = 'tiny'; }
                          else if (r.completed_at) { recByDate[d] = 'done'; }
                        }
                        var amtByDate = {};
                        for (var j = 0; j < tallies.length; j++) {
                          var tl = tallies[j];
                          if (!tl || tl.deleted_at || !tl.series_id || !lin[tl.series_id] || !tl.date) continue;
                          amtByDate[tl.date] = (amtByDate[tl.date] || 0) + (Number(tl.count) || 0);
                        }
                        var goal = Number(h.habit_amount) > 0 ? Number(h.habit_amount) : 0;
                        var step = Number(h.habit_step) > 0 ? Number(h.habit_step) : 1;
                        var createdDay = h.created_at ? isoLocal(new Date(h.created_at)) : null;

                        function stateFor(iso) {
                          var rec = recByDate[iso];
                          if (goal > 0) {
                            var amt = amtByDate[iso] || 0;
                            if (amt >= goal) return 'done';
                            if (amt > 0) return 'partial';
                            if (rec === 'skipped') return 'skipped';
                            if (rec === 'done' || rec === 'tiny') return rec;
                            if (iso === today) return 'pending';
                            if (createdDay && iso < createdDay) return 'blank';
                            return 'missed';
                          }
                          if (rec === 'done' || rec === 'tiny' || rec === 'skipped') return rec;
                          if (iso === today) return 'pending';
                          if (createdDay && iso < createdDay) return 'blank';
                          return 'missed';
                        }

                        var days = [];
                        for (var k = 27; k >= 0; k--) {
                          var iso = isoFromNum(todayZ - k);
                          days.push({ day: iso, state: stateFor(iso) });
                        }
                        var todayState = stateFor(today);
                        var checked = todayState === 'done' || todayState === 'tiny';

                        // Walk back consecutive kept days from today (or yesterday if today is pending).
                        var streak = 0;
                        for (var cursor = checked ? todayZ : todayZ - 1; ; cursor--) {
                          var st = stateFor(isoFromNum(cursor));
                          if (st === 'done' || st === 'tiny') streak++;
                          else if (st === 'skipped') continue;
                          else break;
                        }

                        if (h.recurrence && h.due && h.due.date) {
                          var options = { tallies: tallies, weekStart: data.calendar && data.calendar.weekStart };
                          var rows = rowsOf(h);
                          var stats = widgetMetrics.habitStats(h, rows, today, options);
                          if (stats) {
                            streak = stats.current;
                            days = widgetMetrics.habitDays(h, rows, isoFromNum(todayZ - 27), today, today, options)
                              .map(function (cell) { return { day: cell.date, state: cell.state }; });
                            todayState = days[days.length - 1].state;
                            checked = todayState === 'done' || todayState === 'tiny';
                          }
                        }

                        var entry = {
                          id: h.id,
                          title: typeof h.title === 'string' ? h.title : '',
                          checked: checked,
                          state: todayState,
                          streak: streak,
                          days: days
                        };
                        if (h.habit_color) entry.color = String(h.habit_color);
                        if (goal > 0) {
                          entry.goal = goal;
                          entry.amount = amtByDate[today] || 0;
                          entry.step = step;
                          if (h.habit_unit) entry.unit = String(h.habit_unit);
                        }
                        if (Number(h.habit_target) > 0) {
                          entry.target = Number(h.habit_target);
                          if (h.habit_period) entry.period = String(h.habit_period);
                        }
                        habits.push(entry);
                      }

                      data.habits = habits;
                      var actions = Array.isArray(data.actions) ? data.actions.slice() : [];
                      if (actions.indexOf('habit-check') < 0) actions.push('habit-check');
                      data.actions = actions;
                      emit(data);
                    } catch (e) { emit(data); }
                    db.close();
                  };
                  tx.onerror = function () { db.close(); emit(data); };
                } catch (e) { try { db.close(); } catch (x) {} emit(data); }
              };
            })();
        """.trimIndent()
    }

    /**
     * Document-start script injected ONLY into a background [HiddenRun] carrying `?habit=...`.
     * Against an older server (that does not natively publish `habits`), waits for `/habits` to
     * render `[data-check-in="<id>"]` buttons, toggles each requested habit via the server's own
     * check-in button so genuine op-log entries are created and synced, waits for the IndexedDB
     * `outbox` to drain, and notifies Android via `compatHabitDone`.
     */
    fun toggleScript(today: String = java.time.LocalDate.now().toString()): String {
        val logicalDay = JSONObject.quote(today)
        return """
        (function () {
          if (window.__opentodoHabitCompatToggle) return;
          window.__opentodoHabitCompatToggle = true;
          var params = new URLSearchParams(location.search);
          var raw = params.getAll('habit');
          if (!raw.length) return;
          var entries = [];
          for (var i = 0; i < raw.length; i++) {
            var m = /^(.+)@(\d{4}-\d{2}-\d{2}):(check|tiny|uncheck)$/.exec(raw[i]);
            if (m) entries.push({ id: m[1], date: m[2], op: m[3] });
          }
          if (!entries.length || entries.length !== raw.length) return;
          // The legacy page's button always acts on today. Leave other dates queued for the dated API.
          var publishedToday = $logicalDay;
          if (entries.some(function (e) { return e.date !== publishedToday; })) return;

          var doneSent = false;
          function finish() {
            if (doneSent) return;
            doneSent = true;
            try {
              window.opentodoNative && window.opentodoNative.postMessage(JSON.stringify({ method: 'compatHabitDone', args: [] }));
            } catch (e) {}
          }

          function outboxCount(cb) {
            try {
              var req = indexedDB.open('opentodo');
              // Only the web app may create its schema on a fresh install.
              req.onupgradeneeded = function () { req.transaction.abort(); };
              req.onerror = function () { cb(null); };
              req.onsuccess = function () {
                var db = req.result;
                if (!db.objectStoreNames.contains('outbox')) { db.close(); cb(null); return; }
                var tx = db.transaction(['outbox'], 'readonly');
                var c = tx.objectStore('outbox').count();
                c.onsuccess = function () { db.close(); cb(c.result || 0); };
                c.onerror = function () { db.close(); cb(null); };
              };
            } catch (e) { cb(null); }
          }

          var started = Date.now();
          var clicked = false;
          var clickAt = 0;
          function tick() {
            if (doneSent) return;
            if (window.__opentodoNativeHabits) return;
            if (!window.__opentodoLegacyHabits) {
              if (Date.now() - started < 15000) setTimeout(tick, 250);
              return;
            }
            if (!clicked) {
              if (Date.now() - started > 15000) return;
              var ready = 0;
              for (var i = 0; i < entries.length; i++) {
                var sel = '[data-check-in="' + entries[i].id.replace(/"/g, '\\"') + '"]';
                if (document.querySelector(sel)) ready++;
              }
              if (ready === entries.length) {
                clicked = true;
                clickAt = Date.now();
                for (var i = 0; i < entries.length; i++) {
                  var e = entries[i];
                  var btn = document.querySelector('[data-check-in="' + e.id.replace(/"/g, '\\"') + '"]');
                  if (!btn) continue;
                  var kept = btn.hasAttribute('data-kept');
                  if (e.op === 'tiny') {
                    (function (id, wasKept) {
                      function fireLongPress() {
                        var b = document.querySelector('[data-check-in="' + id.replace(/"/g, '\\"') + '"]');
                        if (!b) return;
                        try {
                          b.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true, cancelable: true }));
                          setTimeout(function () {
                            try { b.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true, cancelable: true })); } catch (x) {}
                          }, 650);
                        } catch (x) { b.click(); }
                      }
                      if (wasKept) {
                        btn.click();
                        setTimeout(fireLongPress, 350);
                      } else {
                        fireLongPress();
                      }
                    })(e.id, kept);
                  } else if (e.op === 'check') {
                    if (!kept) {
                      btn.click();
                    } else {
                      // If switching from tiny to full on an older server, uncheck then check.
                      (function (id) {
                        var b = document.querySelector('[data-check-in="' + id.replace(/"/g, '\\"') + '"]');
                        if (!b) return;
                        var row = b.closest('li, [data-habit-row], tr') || b.parentElement;
                        if (row && row.querySelector('[data-day="' + publishedToday + '"][data-state="tiny"], [data-check-in] [data-ring="tiny"]')) {
                          b.click();
                          setTimeout(function () {
                            var b2 = document.querySelector('[data-check-in="' + id.replace(/"/g, '\\"') + '"]');
                            if (b2 && !b2.hasAttribute('data-kept')) b2.click();
                          }, 350);
                        }
                      })(e.id);
                    }
                  } else if (e.op === 'uncheck' && kept) {
                    btn.click();
                  }
                }
              }
              setTimeout(tick, 250);
              return;
            }
            // Wait briefly for the op to be written & pushed to server, and publishWidget to fire.
            var elapsed = Date.now() - clickAt;
            if (elapsed < 1800) { setTimeout(tick, 250); return; }
            if (elapsed > 12000) return;
            outboxCount(function (n) {
              if (n === 0) setTimeout(finish, 700);
              else setTimeout(tick, 350);
            });
          }
          setTimeout(tick, 500);
        })();
    """.trimIndent()
    }
}
