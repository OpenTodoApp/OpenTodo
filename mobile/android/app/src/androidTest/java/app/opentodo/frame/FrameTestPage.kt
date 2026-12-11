package app.opentodo.frame

object FrameTestPage {
    /**
     * The web app's side: ready on the channel, the frame event kept, intents recorded and
     * answered, `counts` answered, and `__send` for the events a test reports.
     */
    val PAGE = """<!doctype html><title>OpenTodo test</title>
        <body style="margin:0;background:#3366cc;height:100vh"><p style="color:#fff">list</p><script>
        window.__got = [];
        (function boot() {
          var p = window.opentodoShellChannel;
          if (!p) { setTimeout(boot, 50); return }
          p.onmessage = function (e) {
            var m = JSON.parse(e.data);
            if (m.kind === 'event' && m.name === 'frame') { window.__frame = m.data; window.__got.push('frame:' + m.data.hosted) }
            else if (m.kind === 'intent') { window.__got.push('intent:' + m.name); p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', data: {} })) }
            else if (m.kind === 'subscribe' && m.name === 'counts') p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: { inbox: 3, today: 5, locked: false, encrypted:false } }));
          };
          var n = 0;
          window.__send = function (name, data) { p.postMessage(JSON.stringify(data == null ? { v: 2, id: 'p' + (++n), kind: 'event', name: name } : { v: 2, id: 'p' + (++n), kind: 'event', name: name, data: data })) };
          window.__send('ready');
        })();
        </script>""".trimIndent()

    /** The page answering the `today` view with [view] (a fixture's data), for the native Today. */
    fun withToday(view: String) = PAGE.replace(
        "else if (m.kind === 'subscribe' && m.name === 'counts')",
        "else if (m.kind === 'subscribe' && m.name === 'today') p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: $view }));\n            else if (m.kind === 'subscribe' && m.name === 'counts')",
    )

    /** The same page in another colour, so the cold start's picture and the live page differ, still loading its tasks: no `ready` until the test sends it. */
    val WAITING = PAGE.replace("#3366cc", "#cc6633").replace("window.__send('ready');", "")

    /**
     * The page answering the `today` view with [today] and the `list` view with [lists] by route
     * (fixtures' data), counting each route's subscriptions in `__lists` (native-lists-android 2.4).
     */
    fun withLists(today: String, lists: Map<String, String>) = withToday(today).replace(
        "else if (m.kind === 'subscribe' && m.name === 'counts')",
        "else if (m.kind === 'subscribe' && m.name === 'list') { var r = m.args.route; window.__lists = window.__lists || {}; window.__lists[r] = (window.__lists[r] || 0) + 1; p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: (${org.json.JSONObject(lists.mapValues { org.json.JSONObject(it.value) })})[r] })) }\n            else if (m.kind === 'subscribe' && m.name === 'counts')",
    )

    /** The page answering the `quick-add` view with [preview] (a fixture's data), for the native sheet (native-quick-add 2.2). */
    fun withQuickAdd(preview: String) = PAGE.replace(
        "else if (m.kind === 'subscribe' && m.name === 'counts')",
        "else if (m.kind === 'query' && m.name === 'quick-add') p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', data: $preview }));\n            else if (m.kind === 'subscribe' && m.name === 'counts')",
    )
}
