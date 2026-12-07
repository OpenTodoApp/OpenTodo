package app.opentodo

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import org.json.JSONObject

/**
 * Sync status diagnostic sheet for Android WebView (feat/sync-error-popover):
 * - When tapping `[data-sync-status]` ("Sync error" / "Synchronisierungsfehler", "Offline", etc.)
 *   on a server whose web bundle does not yet include the native `<Popover>`, opens a sheet matching
 *   OpenTodo's existing `Popover` bottom-sheet styling with the full error sentence, live IndexedDB
 *   outbox/held-op diagnostics (sanitized — no private task content), and Copy + Retry + Close actions.
 * - Passively observes failed `/api/v1/sync` responses in memory so HTTP status codes and server
 *   error payloads appear directly in the copied debug report.
 */
object SyncDiagnostics {
    fun copyToClipboard(context: Context, text: String): Boolean {
        if (text.isEmpty()) return false
        return try {
            val cm = context.getSystemService(ClipboardManager::class.java) ?: return false
            cm.setPrimaryClip(ClipData.newPlainText("OpenTodo sync diagnostics", text))
            true
        } catch (e: Exception) {
            false
        }
    }

    fun script(
        appVersion: String,
        copyLabel: String,
        copiedLabel: String,
        retryLabel: String,
        closeLabel: String,
    ): String {
        val qVer = JSONObject.quote(appVersion)
        val qCopy = JSONObject.quote(copyLabel)
        val qCopied = JSONObject.quote(copiedLabel)
        val qRetry = JSONObject.quote(retryLabel)
        val qClose = JSONObject.quote(closeLabel)
        return """
            (function () {
              if (window.__opentodoSyncDiagnostics) return;
              window.__opentodoSyncDiagnostics = true;
              var appVersion = $qVer;
              var lastSyncFailure = null;
              var bypassBtn = null;

              // Passively observe failed /api/v1/sync responses without modifying requests or responses.
              var origFetch = window.fetch;
              if (typeof origFetch === 'function') {
                window.fetch = function (input, init) {
                  var url = typeof input === 'string' ? input : (input && input.url) || '';
                  var isSync = url.indexOf('/api/v1/sync') >= 0;
                  var p = origFetch.apply(this, arguments);
                  if (isSync && p && typeof p.then === 'function') {
                    p.then(function (resp) {
                      if (!resp) return;
                      if (resp.ok) {
                        lastSyncFailure = null;
                        return;
                      }
                      var snap = { time: new Date().toISOString(), status: resp.status, statusText: resp.statusText || '', body: '' };
                      lastSyncFailure = snap;
                      try {
                        resp.clone().text().then(function (txt) {
                          snap.body = String(txt || '').slice(0, 600);
                        }).catch(function () {});
                      } catch (e) {}
                    }, function (err) {
                      lastSyncFailure = {
                        time: new Date().toISOString(),
                        status: 0,
                        error: err && err.name ? (err.name + ': ' + (err.message || '')) : String(err || 'Network error')
                      };
                    });
                  }
                  return p;
                };
              }

              function summarizeOps(list) {
                if (!Array.isArray(list) || list.length === 0) return [];
                var out = [];
                for (var i = 0; i < list.length && out.length < 8; i++) {
                  var o = list[i];
                  if (!o || typeof o !== 'object') continue;
                  var ent = o.entity || o.type || '?';
                  var fld = o.field || (o.fields ? Object.keys(o.fields).join(',') : '');
                  var tag = fld ? (ent + '.' + fld) : String(ent);
                  if (out.indexOf(tag) < 0) out.push(tag);
                }
                return out;
              }

              function readDbDiagnostics(cb) {
                var info = { outbox: null, outboxSample: [], held: null, heldSample: [], lastSeq: null, generation: null };
                if (!window.indexedDB) { cb(info); return; }
                var req;
                try { req = indexedDB.open('opentodo'); } catch (e) { cb(info); return; }
                req.onerror = function () { cb(info); };
                req.onsuccess = function () {
                  var db = req.result;
                  try {
                    var stores = [];
                    if (db.objectStoreNames.contains('outbox')) stores.push('outbox');
                    if (db.objectStoreNames.contains('meta')) stores.push('meta');
                    if (stores.length === 0) { db.close(); cb(info); return; }
                    var tx = db.transaction(stores, 'readonly');
                    var rOut = stores.indexOf('outbox') >= 0 ? tx.objectStore('outbox').getAll() : null;
                    var rMeta = stores.indexOf('meta') >= 0 ? tx.objectStore('meta').getAll() : null;
                    tx.oncomplete = function () {
                      try {
                        if (rOut && Array.isArray(rOut.result)) {
                          info.outbox = rOut.result.length;
                          info.outboxSample = summarizeOps(rOut.result);
                        }
                        if (rMeta && Array.isArray(rMeta.result)) {
                          for (var i = 0; i < rMeta.result.length; i++) {
                            var row = rMeta.result[i];
                            if (!row || !row.key) continue;
                            if (row.key === 'heldOps' && Array.isArray(row.value)) {
                              info.held = row.value.length;
                              info.heldSample = summarizeOps(row.value);
                            } else if (row.key === 'lastSeq' || row.key === 'cursor' || row.key === 'seq') {
                              info.lastSeq = row.value;
                            } else if (row.key === 'generation') {
                              info.generation = row.value;
                            }
                          }
                        }
                      } catch (e) {} finally { db.close(); cb(info); }
                    };
                    tx.onerror = function () { try { db.close(); } catch (e) {} cb(info); };
                  } catch (e) { try { db.close(); } catch (e2) {} cb(info); }
                };
              }

              function copyText(text, done) {
                var ok = false;
                try {
                  if (window.opentodoNative && typeof window.opentodoNative.postMessage === 'function') {
                    window.opentodoNative.postMessage(JSON.stringify({ method: 'copyText', args: [text] }));
                    ok = true;
                  }
                } catch (e) {}
                if (ok) { done(true); return; }
                try {
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
                    return;
                  }
                } catch (e) {}
                done(false);
              }

              function closeSheet() {
                var cur = document.querySelector('[data-opentodo-sync-sheet]');
                if (cur) cur.remove();
              }

              function openSheet(btn) {
                closeSheet();
                var state = btn.getAttribute('data-sync-status') || 'error';
                var label = (btn.textContent || '').trim() || 'Sync error';
                var aria = (btn.getAttribute('aria-label') || '').trim();
                var detail = aria;
                if (detail.indexOf(label + '. ') === 0) detail = detail.slice(label.length + 2).trim();
                else if (detail === label) detail = '';

                readDbDiagnostics(function (dbInfo) {
                  var lines = [];
                  lines.push('Status: ' + label + ' (' + state + ')');
                  if (detail) lines.push('Error: ' + detail);
                  if (lastSyncFailure) {
                    if (lastSyncFailure.status) {
                      lines.push('HTTP: ' + lastSyncFailure.status + (lastSyncFailure.statusText ? (' ' + lastSyncFailure.statusText) : '') + ' at ' + lastSyncFailure.time);
                    }
                    if (lastSyncFailure.body) lines.push('Response: ' + lastSyncFailure.body);
                    if (lastSyncFailure.error) lines.push('Fetch error: ' + lastSyncFailure.error + ' at ' + lastSyncFailure.time);
                  }
                  if (dbInfo.outbox !== null) {
                    lines.push('Pending outbox ops: ' + dbInfo.outbox + (dbInfo.outboxSample.length ? (' [' + dbInfo.outboxSample.join(', ') + ']') : ''));
                  }
                  if (dbInfo.held !== null && dbInfo.held > 0) {
                    lines.push('Held ops: ' + dbInfo.held + (dbInfo.heldSample.length ? (' [' + dbInfo.heldSample.join(', ') + ']') : ''));
                  }
                  if (dbInfo.lastSeq !== null) lines.push('Cursor/Seq: ' + dbInfo.lastSeq);
                  lines.push('Online: ' + (navigator.onLine ? 'yes' : 'no'));
                  lines.push('Server: ' + (location.origin || ''));
                  lines.push('Route: ' + (location.pathname || '/'));
                  lines.push('Android app: ' + appVersion);
                  lines.push('Captured: ' + new Date().toISOString());
                  var report = lines.join('\n');

                  var root = document.createElement('div');
                  root.setAttribute('data-opentodo-sync-sheet', '1');
                  root.setAttribute('data-overlay-root', '');
                  root.className = 'fixed inset-0 z-overlay';
                  root.style.zIndex = '9999';

                  var scrim = document.createElement('div');
                  scrim.className = 'absolute inset-0 bg-scrim';
                  scrim.setAttribute('aria-hidden', 'true');
                  scrim.addEventListener('click', closeSheet);

                  var sheet = document.createElement('div');
                  sheet.setAttribute('role', 'dialog');
                  sheet.setAttribute('aria-modal', 'true');
                  sheet.setAttribute('aria-label', label);
                  sheet.setAttribute('data-overlay', 'sheet');
                  sheet.className = 'overlay-fade-in pointer-events-auto absolute inset-x-0 bottom-0 mx-auto flex max-w-lg flex-col rounded-t-popover border-t border-strong bg-pop px-safe text-body shadow-3 outline-none';
                  sheet.style.maxHeight = '80dvh';

                  var head = document.createElement('div');
                  head.className = 'relative flex shrink-0 items-center gap-2 border-b border-default ps-4 pe-1 pt-2 pb-1';
                  var handle = document.createElement('span');
                  handle.setAttribute('aria-hidden', 'true');
                  handle.className = 'absolute left-1/2 top-1 h-1 w-10 -translate-x-1/2 rounded-full bg-faint';
                  var titleEl = document.createElement('h2');
                  titleEl.className = 'min-w-0 flex-1 truncate text-body font-semibold text-strong';
                  titleEl.textContent = label;
                  var xBtn = document.createElement('button');
                  xBtn.type = 'button';
                  xBtn.className = 'ui-btn ui-btn--ghost ui-btn--sm touch-target px-2 text-h3 leading-none';
                  xBtn.setAttribute('aria-label', $qClose);
                  xBtn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
                  xBtn.addEventListener('click', closeSheet);
                  head.appendChild(handle);
                  head.appendChild(titleEl);
                  head.appendChild(xBtn);

                  var body = document.createElement('div');
                  body.className = 'min-h-0 flex-1 space-y-3 overflow-y-auto p-4 pb-[max(1rem,var(--safe-bottom))]';

                  if (detail) {
                    var msgEl = document.createElement('p');
                    msgEl.className = 'select-text break-words text-body text-strong';
                    msgEl.textContent = detail;
                    body.appendChild(msgEl);
                  }

                  var pre = document.createElement('pre');
                  pre.className = 'max-h-52 overflow-auto rounded-control border border-soft bg-sunken p-2.5 font-mono text-meta text-muted whitespace-pre-wrap break-words select-text';
                  pre.textContent = report;
                  body.appendChild(pre);

                  var actions = document.createElement('div');
                  actions.className = 'flex flex-wrap items-center justify-end gap-2 pt-1';

                  var copySvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
                  var checkSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
                  var retrySvg = '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="shrink-0" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>';

                  var copyBtn = document.createElement('button');
                  copyBtn.type = 'button';
                  copyBtn.className = 'ui-btn ui-btn--secondary ui-btn--sm inline-flex items-center gap-1.5';
                  copyBtn.innerHTML = copySvg + '<span></span>';
                  copyBtn.lastChild.textContent = $qCopy;
                  copyBtn.addEventListener('click', function () {
                    copyText(report, function (ok) {
                      if (!ok) return;
                      copyBtn.innerHTML = checkSvg + '<span></span>';
                      copyBtn.lastChild.textContent = $qCopied;
                      setTimeout(function () {
                        if (!document.body.contains(copyBtn)) return;
                        copyBtn.innerHTML = copySvg + '<span></span>';
                        copyBtn.lastChild.textContent = $qCopy;
                      }, 2000);
                    });
                  });

                  var retryBtn = document.createElement('button');
                  retryBtn.type = 'button';
                  retryBtn.className = 'ui-btn ui-btn--secondary ui-btn--sm inline-flex items-center gap-1.5';
                  retryBtn.innerHTML = retrySvg + '<span></span>';
                  retryBtn.lastChild.textContent = $qRetry;
                  retryBtn.addEventListener('click', function () {
                    closeSheet();
                    if (btn && document.body.contains(btn)) {
                      bypassBtn = btn;
                      try { btn.click(); } finally { bypassBtn = null; }
                    }
                  });

                  var closeBtn = document.createElement('button');
                  closeBtn.type = 'button';
                  closeBtn.className = 'ui-btn ui-btn--primary ui-btn--sm';
                  closeBtn.textContent = $qClose;
                  closeBtn.addEventListener('click', closeSheet);

                  actions.appendChild(copyBtn);
                  actions.appendChild(retryBtn);
                  actions.appendChild(closeBtn);
                  body.appendChild(actions);

                  sheet.appendChild(head);
                  sheet.appendChild(body);
                  root.appendChild(scrim);
                  root.appendChild(sheet);
                  document.body.appendChild(root);
                });
              }

              document.addEventListener('click', function (ev) {
                var target = ev && ev.target && ev.target.closest ? ev.target.closest('[data-sync-status]') : null;
                if (!target) return;
                if (bypassBtn === target) return;
                if (target.hasAttribute('data-sync-popover-capable')) return;
                if (target.getAttribute('data-sync-status') === 'restricted') return;
                ev.preventDefault();
                ev.stopPropagation();
                openSheet(target);
              }, true);

              document.addEventListener('keydown', function (ev) {
                if (ev && ev.key === 'Escape' && document.querySelector('[data-opentodo-sync-sheet]')) {
                  ev.preventDefault();
                  closeSheet();
                }
              }, true);
            })();
        """.trimIndent()
    }
}
