package app.opentodo

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Configurable left and right swipe actions for Android task rows (android-swipe-actions).
 * Each side supports 0..[SwipeActions.MAX_PER_SIDE] (3) ordered actions:
 * - 1 action: swipe past threshold commits immediately.
 * - 2..3 actions: short swipe snaps open a tappable multi-action tray; full swipe triggers action #1.
 */
enum class SwipeAction(val wire: String, val tone: String) {
    COMPLETE("complete", "success"),
    SCHEDULE("schedule", "accent"),
    TODAY("today", "accent"),
    TOMORROW("tomorrow", "info"),
    NEXT_WEEK("next-week", "info"),
    EDIT_TITLE("edit-title", "info"),
    PRIORITY("priority", "warn"),
    MOVE("move", "muted"),
    LABELS("labels", "muted"),
    DUPLICATE("duplicate", "muted"),
    DELETE("delete", "danger"),
    ;

    companion object {
        fun fromWire(s: String?): SwipeAction? = entries.firstOrNull { it.wire == s }
    }
}

data class SwipeActionsConfig(
    val right: List<SwipeAction> = DEFAULT_RIGHT,
    val left: List<SwipeAction> = DEFAULT_LEFT,
) {
    fun isDefault(): Boolean = right == DEFAULT_RIGHT && left == DEFAULT_LEFT

    fun toJson(): String = JSONObject().apply {
        put("right", JSONArray(right.distinct().take(MAX_PER_SIDE).map { it.wire }))
        put("left", JSONArray(left.distinct().take(MAX_PER_SIDE).map { it.wire }))
    }.toString()

    companion object {
        const val MAX_PER_SIDE = 3
        val DEFAULT_RIGHT = listOf(SwipeAction.COMPLETE)
        val DEFAULT_LEFT = listOf(SwipeAction.EDIT_TITLE, SwipeAction.SCHEDULE)

        fun parse(json: String?): SwipeActionsConfig {
            if (json.isNullOrEmpty()) return SwipeActionsConfig()
            val o = try { JSONObject(json) } catch (e: Exception) { return SwipeActionsConfig() }
            return SwipeActionsConfig(
                right = parseList(o.optJSONArray("right"), DEFAULT_RIGHT),
                left = parseList(o.optJSONArray("left"), DEFAULT_LEFT),
            )
        }

        private fun parseList(arr: JSONArray?, fallback: List<SwipeAction>): List<SwipeAction> {
            if (arr == null) return fallback
            val out = ArrayList<SwipeAction>(MAX_PER_SIDE)
            for (i in 0 until arr.length()) {
                val a = SwipeAction.fromWire(arr.optString(i)) ?: continue
                if (a !in out) out += a
                if (out.size == MAX_PER_SIDE) break
            }
            return out
        }
    }
}

object SwipeActions {
    fun configured(context: Context): SwipeActionsConfig = SwipeActionsConfig.parse(Prefs(context).swipeActions)

    fun save(context: Context, config: SwipeActionsConfig) {
        val clean = SwipeActionsConfig(
            right = config.right.distinct().take(SwipeActionsConfig.MAX_PER_SIDE),
            left = config.left.distinct().take(SwipeActionsConfig.MAX_PER_SIDE),
        )
        Prefs(context).swipeActions = if (clean.isDefault()) null else clean.toJson()
    }

    fun labelRes(action: SwipeAction): Int = when (action) {
        SwipeAction.COMPLETE -> R.string.action_done
        SwipeAction.SCHEDULE -> R.string.swipe_action_schedule
        SwipeAction.TODAY -> R.string.widget_today
        SwipeAction.TOMORROW -> R.string.widget_tomorrow
        SwipeAction.NEXT_WEEK -> R.string.swipe_action_next_week
        SwipeAction.EDIT_TITLE -> R.string.swipe_action_edit_title
        SwipeAction.PRIORITY -> R.string.swipe_action_priority
        SwipeAction.MOVE -> R.string.swipe_action_move
        SwipeAction.LABELS -> R.string.swipe_action_labels
        SwipeAction.DUPLICATE -> R.string.swipe_action_duplicate
        SwipeAction.DELETE -> R.string.swipe_action_delete
    }

    fun statusSummary(context: Context): String {
        val cfg = configured(context)
        val r = if (cfg.right.isEmpty()) context.getString(R.string.swipe_actions_off) else cfg.right.joinToString(", ") { context.getString(labelRes(it)) }
        val l = if (cfg.left.isEmpty()) context.getString(R.string.swipe_actions_off) else cfg.left.joinToString(", ") { context.getString(labelRes(it)) }
        return "→ $r  ·  ← $l"
    }

    /** JSON payload handed to the web view containing active sides + localized labels & tones. */
    fun runtimePayloadJson(context: Context): String {
        val cfg = configured(context)
        fun sideArray(list: List<SwipeAction>): JSONArray = JSONArray().apply {
            for (a in list) {
                put(JSONObject().put("id", a.wire).put("label", context.getString(labelRes(a))).put("tone", a.tone))
            }
        }
        return JSONObject()
            .put("custom", !cfg.isDefault())
            .put("right", sideArray(cfg.right))
            .put("left", sideArray(cfg.left))
            .toString()
    }

    /**
     * Document-start script injected into `MainActivity`:
     * 1. Handles configurable single- and multi-action left/right swipes on `li[data-task-id][data-swipeable]`
     *    rows (short swipe opens a tappable tray when 2..3 actions are configured; full swipe runs the
     *    primary action immediately; every action executes through OpenTodo's own UI/menu op-log handlers).
     * 2. Injects a native-styled Settings card into Settings → General → Tasks and Settings → Appearance → Task details.
     */
    fun script(
        payloadJson: String,
        settingsTitle: String,
        configureLabel: String,
        status: String,
    ): String {
        val qPayload = JSONObject.quote(payloadJson)
        val qTitle = JSONObject.quote(settingsTitle)
        val qBtn = JSONObject.quote(configureLabel)
        val qStatus = JSONObject.quote(status)
        return """
            (function () {
              if (window.__opentodoSwipeActions) return;
              window.__opentodoSwipeActions = true;
              var cfg = { custom: false, right: [], left: [] };
              try { cfg = JSON.parse($qPayload); } catch (e) {}
              var curStatus = $qStatus;

              window.__opentodoSwipeUpdate = function (payloadStr, statusStr) {
                try { cfg = JSON.parse(payloadStr); } catch (e) {}
                if (typeof statusStr === 'string') curStatus = statusStr;
                document.querySelectorAll('[data-opentodo-swipe-status]').forEach(function (el) { el.textContent = curStatus; });
                closeOpenTray();
              };

              var TONE_BG = {
                success: '#16a34a',
                accent: '#2563eb',
                info: '#0284c7',
                warn: '#d97706',
                muted: '#64748b',
                danger: '#dc2626'
              };

              var openTrayRow = null;
              function closeOpenTray() {
                if (!openTrayRow) return;
                var r = openTrayRow;
                openTrayRow = null;
                var tray = r.querySelector('[data-ot-swipe-tray]');
                if (tray) tray.remove();
                for (var i = 0; i < r.children.length; i++) {
                  var c = r.children[i];
                  if (c && c.style) { c.style.transition = 'transform 180ms ease'; c.style.transform = ''; }
                }
                setTimeout(function () {
                  r.style.overflow = '';
                  for (var i = 0; i < r.children.length; i++) {
                    var c = r.children[i];
                    if (c && c.style) c.style.transition = '';
                  }
                }, 190);
              }

              function waitForSelector(sel, timeoutMs, cb) {
                var started = Date.now();
                function poll() {
                  var el = document.querySelector(sel);
                  if (el) { cb(el); return; }
                  if (Date.now() - started > timeoutMs) return;
                  requestAnimationFrame(poll);
                }
                poll();
              }

              function openRowContextMenu(row) {
                var rect = row.getBoundingClientRect();
                row.dispatchEvent(new MouseEvent('contextmenu', {
                  bubbles: true, cancelable: true,
                  clientX: rect.left + rect.width / 2,
                  clientY: rect.top + rect.height / 2
                }));
              }

              function runMenuAction(row, actionId, subActionId) {
                openRowContextMenu(row);
                waitForSelector('[data-action="' + actionId + '"]', 1200, function (item) {
                  item.click();
                  if (subActionId) {
                    waitForSelector('[data-action="' + subActionId + '"]', 1200, function (sub) {
                      sub.click();
                    });
                  }
                });
              }

              function executeAction(row, actionId) {
                try { window.opentodoShell && window.opentodoShell.haptic && window.opentodoShell.haptic('tick'); } catch (e) {}
                if (actionId === 'complete') {
                  var btn = row.querySelector('[data-row-controls] button');
                  if (btn) { btn.click(); return; }
                }
                if (actionId === 'today' || actionId === 'tomorrow' || actionId === 'next-week') {
                  runMenuAction(row, 'date', actionId);
                  return;
                }
                if (actionId === 'schedule' || actionId === 'edit-title' || actionId === 'priority' ||
                    actionId === 'move' || actionId === 'labels' || actionId === 'duplicate' || actionId === 'delete') {
                  runMenuAction(row, actionId, null);
                }
              }

              function movableChildren(row) {
                var out = [];
                for (var i = 0; i < row.children.length; i++) {
                  var c = row.children[i];
                  if (c instanceof HTMLElement && !c.hasAttribute('data-ot-swipe-tray')) out.push(c);
                }
                return out;
              }

              function buildTray(row, side, list) {
                var old = row.querySelector('[data-ot-swipe-tray]');
                if (old) old.remove();
                var tray = document.createElement('div');
                tray.setAttribute('data-ot-swipe-tray', side);
                tray.style.position = 'absolute';
                tray.style.top = '0';
                tray.style.bottom = '0';
                tray.style[side === 'right' ? 'left' : 'right'] = '0';
                tray.style.display = 'flex';
                tray.style.alignItems = 'stretch';
                tray.style.overflow = 'hidden';
                tray.style.zIndex = '5';
                tray.style.width = '0px';
                tray.style.borderRadius = 'inherit';
                for (var i = 0; i < list.length; i++) {
                  (function (act) {
                    var b = document.createElement('button');
                    b.type = 'button';
                    b.textContent = act.label;
                    b.style.flex = '1 1 0';
                    b.style.minWidth = '64px';
                    b.style.padding = '0 8px';
                    b.style.border = 'none';
                    b.style.background = TONE_BG[act.tone] || TONE_BG.accent;
                    b.style.color = '#ffffff';
                    b.style.fontSize = '12px';
                    b.style.fontWeight = '600';
                    b.style.whiteSpace = 'nowrap';
                    b.style.overflow = 'hidden';
                    b.style.textOverflow = 'ellipsis';
                    b.addEventListener('pointerdown', function (ev) { ev.stopPropagation(); });
                    b.addEventListener('click', function (ev) {
                      ev.stopPropagation();
                      ev.preventDefault();
                      closeOpenTray();
                      executeAction(row, act.id);
                    });
                    tray.appendChild(b);
                  })(list[i]);
                }
                row.appendChild(tray);
                return tray;
              }

              // Capture-phase touch handler so configured multi-action swipes cleanly override built-in fixed swipes.
              document.addEventListener('pointerdown', function (e) {
                if (e.pointerType !== 'touch') return;
                if (openTrayRow && !openTrayRow.contains(e.target)) closeOpenTray();
                if (!cfg || !cfg.custom) return;
                var row = e.target && e.target.closest ? e.target.closest('li[data-task-id][data-swipeable]') : null;
                if (!row) return;
                // Ignore edge-swipe-back area (< 24px from left edge).
                if (e.clientX < 24) return;
                e.stopPropagation();

                var startX = e.clientX, startY = e.clientY, pid = e.pointerId;
                var locked = null, tray = null, sideList = [], armed = false, dx = 0;

                function onMove(ev) {
                  if (ev.pointerId !== pid) return;
                  var mx = ev.clientX - startX, my = ev.clientY - startY;
                  if (!locked) {
                    if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { cleanup(); return; }
                    if (Math.abs(mx) < 12) return;
                    var dir = mx > 0 ? 'right' : 'left';
                    sideList = dir === 'right' ? (cfg.right || []) : (cfg.left || []);
                    if (!sideList.length) { cleanup(); return; }
                    locked = dir;
                    row.style.overflow = 'hidden';
                    tray = buildTray(row, dir, sideList);
                  }
                  ev.preventDefault();
                  dx = locked === 'right' ? Math.max(0, Math.min(240, mx)) : Math.min(0, Math.max(-240, mx));
                  var abs = Math.abs(dx);
                  var commitAt = sideList.length === 1 ? 68 : 165;
                  if (abs >= commitAt && !armed) {
                    armed = true;
                    try { window.opentodoShell && window.opentodoShell.haptic && window.opentodoShell.haptic('tick'); } catch (x) {}
                  } else if (abs < commitAt) {
                    armed = false;
                  }
                  var kids = movableChildren(row);
                  for (var i = 0; i < kids.length; i++) {
                    kids[i].style.transition = 'none';
                    kids[i].style.transform = 'translateX(' + dx + 'px)';
                  }
                  if (tray) {
                    tray.style.transition = 'none';
                    tray.style.width = abs + 'px';
                  }
                }

                function cleanup() {
                  window.removeEventListener('pointermove', onMove, true);
                  window.removeEventListener('pointerup', onUp, true);
                  window.removeEventListener('pointercancel', onCancel, true);
                }

                function resetRow() {
                  var kids = movableChildren(row);
                  for (var i = 0; i < kids.length; i++) {
                    kids[i].style.transition = 'transform 180ms ease';
                    kids[i].style.transform = '';
                  }
                  if (tray) {
                    tray.style.transition = 'width 180ms ease';
                    tray.style.width = '0px';
                  }
                  setTimeout(function () {
                    if (tray && tray.parentElement) tray.remove();
                    row.style.overflow = '';
                    for (var i = 0; i < kids.length; i++) kids[i].style.transition = '';
                  }, 190);
                }

                function onCancel(ev) {
                  if (ev.pointerId !== pid) return;
                  cleanup();
                  if (locked) resetRow();
                }

                function onUp(ev) {
                  if (ev.pointerId !== pid) return;
                  cleanup();
                  if (!locked) return;
                  var abs = Math.abs(dx);
                  if (sideList.length === 1) {
                    var fire = abs >= 68;
                    resetRow();
                    if (fire) executeAction(row, sideList[0].id);
                  } else {
                    if (abs >= 165) {
                      resetRow();
                      executeAction(row, sideList[0].id);
                    } else if (abs >= 56) {
                      var trayW = Math.min(228, sideList.length * 76);
                      var snap = locked === 'right' ? trayW : -trayW;
                      var kids = movableChildren(row);
                      for (var i = 0; i < kids.length; i++) {
                        kids[i].style.transition = 'transform 180ms ease';
                        kids[i].style.transform = 'translateX(' + snap + 'px)';
                      }
                      if (tray) {
                        tray.style.transition = 'width 180ms ease';
                        tray.style.width = trayW + 'px';
                      }
                      openTrayRow = row;
                    } else {
                      resetRow();
                    }
                  }
                }

                window.addEventListener('pointermove', onMove, true);
                window.addEventListener('pointerup', onUp, true);
                window.addEventListener('pointercancel', onCancel, true);
              }, true);

              // Settings entry inside Settings -> Appearance overview (with icon), plus General -> Tasks & Appearance -> Task details.
              function mountOverviewRow() {
                var nav = document.querySelector('nav[data-settings-overview-list="appearance"]');
                if (!nav || nav.querySelector('[data-opentodo-swipe-overview]')) return;
                var ul = nav.querySelector('ul');
                if (!ul) return;
                var li = document.createElement('li');
                li.setAttribute('data-opentodo-swipe-overview', '1');
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'flex min-h-11 w-full items-center gap-3 rounded-control px-1 py-2 text-left text-body hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus';
                btn.innerHTML =
                  '<span class="shrink-0 text-muted" aria-hidden="true">' +
                  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
                  '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg></span>' +
                  '<span class="min-w-0 flex-1 font-medium text-default"></span>' +
                  '<span class="user-text max-w-[45%] truncate text-meta text-muted" data-opentodo-swipe-status="1"></span>' +
                  '<span class="shrink-0 text-faint" aria-hidden="true">' +
                  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
                  '<path d="m9 18 6-6-6-6"/></svg></span>';
                btn.children[1].textContent = $qTitle;
                btn.children[2].textContent = curStatus;
                btn.addEventListener('click', function () {
                  try { window.opentodoNative && window.opentodoNative.postMessage(JSON.stringify({ method: 'openSwipeActions', args: [] })); } catch (e) {}
                });
                li.appendChild(btn);
                ul.appendChild(li);
              }
              function shouldShowSettings() {
                var p = location.pathname || '';
                return p.indexOf('/settings/general/tasks') === 0 || p.indexOf('/settings/appearance/task-details') === 0;
              }
              function mountSettings() {
                mountOverviewRow();
                if (!shouldShowSettings()) return;
                if (document.querySelector('[data-opentodo-swipe-settings]')) return;
                var anchor = document.querySelector('[data-settings-card]');
                if (!anchor || !anchor.parentElement) return;
                var sec = document.createElement('section');
                sec.setAttribute('data-opentodo-swipe-settings', '1');
                sec.setAttribute('data-settings-card', '');
                sec.className = 'ui-settings-section';
                sec.style.marginTop = '1.5rem';
                var head = document.createElement('div');
                head.className = 'min-w-0';
                var h = document.createElement('h2');
                h.className = 'text-body font-semibold text-strong outline-none';
                h.textContent = $qTitle;
                head.appendChild(h);
                var body = document.createElement('div');
                body.className = 'mt-3 divide-y divide-soft border-y border-soft';
                var row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-4 py-3';
                var left = document.createElement('div');
                left.className = 'min-w-0 flex-1';
                var lbl = document.createElement('div');
                lbl.className = 'text-body text-strong';
                lbl.textContent = $qTitle;
                var sub = document.createElement('div');
                sub.className = 'text-meta text-muted';
                sub.setAttribute('data-opentodo-swipe-status', '1');
                sub.textContent = curStatus;
                left.appendChild(lbl);
                left.appendChild(sub);
                var btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'ui-btn ui-btn--secondary ui-btn--sm shrink-0';
                btn.textContent = $qBtn;
                btn.addEventListener('click', function () {
                  try { window.opentodoNative && window.opentodoNative.postMessage(JSON.stringify({ method: 'openSwipeActions', args: [] })); } catch (e) {}
                });
                row.appendChild(left);
                row.appendChild(btn);
                body.appendChild(row);
                sec.appendChild(head);
                sec.appendChild(body);
                anchor.parentElement.insertBefore(sec, anchor.nextSibling);
              }
              function start() {
                mountSettings();
                new MutationObserver(mountSettings).observe(document.documentElement, { childList: true, subtree: true });
              }
              if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
              else start();
            })();
        """.trimIndent()
    }
}
