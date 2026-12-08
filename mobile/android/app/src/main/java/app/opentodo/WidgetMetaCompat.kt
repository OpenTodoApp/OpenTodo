package app.opentodo

import org.json.JSONObject

/**
 * Compatibility bridge for OpenTodo servers whose web bundle predates `workspaces`, `projects`,
 * `labels`, or `workspaceInboxes` in `publishWidget` (android-view-widget D4):
 * reads the WebView's own `opentodo` IndexedDB database (read-only) and attaches any missing
 * metadata and per-workspace slices, never running when locked or when already published natively.
 */
object WidgetMetaCompat {
    const val COMPAT_FLAG = "_metaCompat"

    /** True when [json] is an unlocked widget payload missing `workspaces`, `projects`, or `workspaceInboxes`. */
    fun needsEnrich(json: String?): Boolean {
        if (json.isNullOrEmpty()) return false
        val o = try { JSONObject(json) } catch (e: Exception) { return false }
        if (o.optBoolean("locked", false)) return false
        if (o.optBoolean(COMPAT_FLAG, false)) return false
        return !o.has("workspaces") || !o.has("projects") || !o.has("workspaceInboxes") || !o.has("priorityNames")
    }

    /**
     * JS evaluated in the WebView after an older server calls `publishWidget(rawJson)`.
     * Attaches `workspaces`, `projects` (with `workspaceId` and tasks), `labels`, `workspaceInboxes`,
     * and `workspaceId` on Today/Upcoming rows from `opentodo` IndexedDB (read-only).
     */
    fun enrichScript(rawJson: String): String {
        val quoted = JSONObject.quote(rawJson)
        return """
            (function () {
              if (!window.opentodoNative || !window.indexedDB) return;
              var data;
              try { data = JSON.parse($quoted); } catch (e) { return; }
              if (!data || data.locked) return;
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
                  var want = ['tasks', 'projects', 'workspaces', 'labels', 'userPrefs'];
                  var stores = [];
                  for (var i = 0; i < want.length; i++) {
                    if (db.objectStoreNames.contains(want[i])) stores.push(want[i]);
                  }
                  if (!stores.length) { db.close(); emit(data); return; }
                  var tx = db.transaction(stores, 'readonly');
                  var reqs = {};
                  for (var i = 0; i < stores.length; i++) reqs[stores[i]] = tx.objectStore(stores[i]).getAll();
                  tx.oncomplete = function () {
                    try {
                      var tasks = reqs.tasks ? (reqs.tasks.result || []) : [];
                      var projects = reqs.projects ? (reqs.projects.result || []) : [];
                      var workspaces = reqs.workspaces ? (reqs.workspaces.result || []) : [];
                      var labels = reqs.labels ? (reqs.labels.result || []) : [];
                      var userPrefs = reqs.userPrefs ? (reqs.userPrefs.result || []) : [];

                      var defaultWs = '';
                      var wsList = [];
                      var knownWs = {};
                      for (var i = 0; i < workspaces.length; i++) {
                        var w = workspaces[i];
                        if (!w || !w.id) continue;
                        knownWs[w.id] = true;
                        var isDef = !!(w.personal || w.isDefault || w.default);
                        if (isDef && !defaultWs) defaultWs = w.id;
                        wsList.push({ id: w.id, name: String(w.name || ''), personal: isDef, position: w.position || 0 });
                      }
                      if (!defaultWs && wsList.length) defaultWs = wsList[0].id;
                      wsList.sort(function (a, b) {
                        if (a.personal !== b.personal) return a.personal ? -1 : 1;
                        return (a.position || 0) - (b.position || 0);
                      });

                      var projById = {};
                      for (var i = 0; i < projects.length; i++) {
                        if (projects[i] && projects[i].id) projById[projects[i].id] = projects[i];
                      }
                      var taskById = {};
                      for (var i = 0; i < tasks.length; i++) {
                        if (tasks[i] && tasks[i].id) taskById[tasks[i].id] = tasks[i];
                      }

                      function ownWs(id) { return (id && knownWs[id]) ? id : defaultWs; }
                      function projWs(pid) {
                        var cur = projById[pid];
                        var guard = 0;
                        while (cur && cur.parent_id && projById[cur.parent_id] && guard++ < 32) cur = projById[cur.parent_id];
                        return cur ? ownWs(cur.workspace_id) : defaultWs;
                      }
                      function taskWs(t) {
                        var cur = t;
                        var guard = 0;
                        while (cur && guard++ < 32) {
                          if (cur.project_id && projById[cur.project_id]) return projWs(cur.project_id);
                          if (cur.parent_id && taskById[cur.parent_id]) cur = taskById[cur.parent_id];
                          else break;
                        }
                        return cur ? ownWs(cur.workspace_id) : defaultWs;
                      }

                      if (!Array.isArray(data.workspaces) && wsList.length) {
                        data.workspaces = wsList.slice(0, 50).map(function (w) {
                          var item = { id: w.id, name: w.name };
                          if (w.id === defaultWs) item.default = true;
                          return item;
                        });
                      }

                      if (!Array.isArray(data.labels)) {
                        var liveLabels = labels.filter(function (l) { return l && l.id && !l.deleted_at; });
                        liveLabels.sort(function (a, b) { return (a.position || 0) - (b.position || 0); });
                        data.labels = liveLabels.slice(0, 200).map(function (l) {
                          var item = { id: l.id, name: String(l.name || '') };
                          var ws = ownWs(l.workspace_id);
                          if (ws) item.workspaceId = ws;
                          return item;
                        });
                      }

                      if (!Array.isArray(data.priorityNames)) {
                        var mePrefs = null;
                        for (var i = 0; i < userPrefs.length; i++) {
                          if (userPrefs[i] && userPrefs[i].id === 'me') { mePrefs = userPrefs[i]; break; }
                        }
                        if (!mePrefs && userPrefs.length) mePrefs = userPrefs[0];
                        var pNames = ['', '', '', ''];
                        if (mePrefs) {
                          var rawEnc = mePrefs._e2ee && mePrefs._e2ee.raw ? mePrefs._e2ee.raw : null;
                          for (var n = 1; n <= 4; n++) {
                            var k = 'priority_name_' + n;
                            var v = mePrefs[k];
                            if (typeof v === 'string' && !(rawEnc && rawEnc[k])) {
                              pNames[n - 1] = v.replace(/\s+/g, ' ').trim().slice(0, 24);
                            }
                          }
                        }
                        data.priorityNames = pNames;
                      }

                      function enrichRows(arr) {
                        if (!Array.isArray(arr)) return;
                        for (var i = 0; i < arr.length; i++) {
                          var row = arr[i];
                          var tk = row && taskById[row.id];
                          if (!tk) continue;
                          if (defaultWs && !row.workspaceId) row.workspaceId = taskWs(tk);
                          if (!row.projectId && tk.project_id) row.projectId = tk.project_id;
                          if (!row.project && tk.project_id && projById[tk.project_id] && projById[tk.project_id].name) {
                            row.project = String(projById[tk.project_id].name);
                          }
                          if (!Array.isArray(row.labels) && Array.isArray(tk.labels) && tk.labels.length) {
                            row.labels = tk.labels.slice(0, 20);
                          }
                        }
                      }

                      // Attach workspaceId, projectId, and labels to Today, Inbox, and Upcoming rows when absent.
                      enrichRows(data.tasks);
                      if (data.inbox) enrichRows(data.inbox.tasks);
                      if (data.upcoming) enrichRows(data.upcoming.tasks);

                      // Build projects when missing, or attach missing workspaceId to existing projects.
                      var openTasks = tasks.filter(function (t) {
                        if (!t || !t.id || t.deleted_at || t.completed_at || t.series_id) return false;
                        if (t.project_id && projById[t.project_id] && (projById[t.project_id].deleted_at || projById[t.project_id].archived)) return false;
                        return true;
                      });
                      openTasks.sort(function (a, b) { return (a.position || 0) - (b.position || 0); });

                      if (!Array.isArray(data.projects)) {
                        var liveProjects = projects.filter(function (p) { return p && p.id && !p.deleted_at && !p.archived; });
                        liveProjects.sort(function (a, b) { return (a.position || 0) - (b.position || 0); });
                        var byProj = {};
                        for (var i = 0; i < openTasks.length; i++) {
                          var tk = openTasks[i];
                          if (!tk.project_id) continue;
                          (byProj[tk.project_id] = byProj[tk.project_id] || []).push(tk);
                        }
                        data.projects = liveProjects.slice(0, 50).map(function (p) {
                          var list = byProj[p.id] || [];
                          var ws = projWs(p.id);
                          var entry = {
                            id: p.id,
                            name: String(p.name || ''),
                            count: list.length,
                            tasks: list.slice(0, 20).map(function (tk) {
                              var r = { id: tk.id, title: String(tk.title || ''), priority: tk.priority || 4 };
                              if (tk.due && tk.due.date) r.due = tk.due.date;
                              if (tk.due && tk.due.time) r.time = tk.due.time;
                              if (tk.deadline) r.deadline = tk.deadline;
                              return r;
                            })
                          };
                          if (ws) entry.workspaceId = ws;
                          return entry;
                        });
                      } else if (defaultWs) {
                        for (var i = 0; i < data.projects.length; i++) {
                          var pr = data.projects[i];
                          if (pr && !pr.workspaceId && projById[pr.id]) pr.workspaceId = projWs(pr.id);
                        }
                      }

                      // Build per-workspace Inbox slices when missing.
                      if (!Array.isArray(data.workspaceInboxes) && wsList.length) {
                        var byWsInbox = {};
                        for (var i = 0; i < openTasks.length; i++) {
                          var tk = openTasks[i];
                          if (tk.project_id || tk.due || tk.start || tk.habit) continue;
                          if (tk.parent_id && taskById[tk.parent_id] && (taskById[tk.parent_id].project_id || taskById[tk.parent_id].due)) continue;
                          var ws = taskWs(tk);
                          (byWsInbox[ws] = byWsInbox[ws] || []).push(tk);
                        }
                        data.workspaceInboxes = wsList.slice(0, 50).map(function (w) {
                          var list = byWsInbox[w.id] || [];
                          return {
                            workspaceId: w.id,
                            count: list.length,
                            tasks: list.slice(0, 50).map(function (tk) {
                              var r = { id: tk.id, title: String(tk.title || ''), priority: tk.priority || 4 };
                              if (tk.deadline) r.deadline = tk.deadline;
                              return r;
                            })
                          };
                        });
                      }

                      if (Array.isArray(data.projects)) {
                        for (var i = 0; i < data.projects.length; i++) {
                          var pr = data.projects[i];
                          if (defaultWs && pr && !pr.workspaceId && projById[pr.id]) pr.workspaceId = projWs(pr.id);
                          if (pr) enrichRows(pr.tasks);
                        }
                      }
                      if (Array.isArray(data.workspaceInboxes)) {
                        for (var i = 0; i < data.workspaceInboxes.length; i++) {
                          if (data.workspaceInboxes[i]) enrichRows(data.workspaceInboxes[i].tasks);
                        }
                      }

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
}
