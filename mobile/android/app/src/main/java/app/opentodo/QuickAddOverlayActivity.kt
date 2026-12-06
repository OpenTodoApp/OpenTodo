package app.opentodo

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.MutableContextWrapper
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.InputMethodManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream
import java.io.File

/** Pure helpers for [QuickAddOverlayActivity], unit-tested on the JVM. */
object QuickAddOverlay {
    data class Prefill(val text: String, val cursor: Int, val workspaceId: String?)

    /** Validates and normalizes the quick-add path handed to the overlay WebView. */
    fun targetPath(path: String?): String =
        if (path != null && path.startsWith("/") && !path.startsWith("//")) path else ReminderSchedule.QUICK_ADD_PATH

    /** Whether [path] is a quick-add path (`/?add...`) that [QuickAddOverlayActivity] accepts from external launchers. */
    fun accepts(action: String?, scheme: String?, path: String?): Boolean =
        Shortcut.isQuickAdd(action, scheme, path)

    /**
     * Parses preset query parameters (`add`, `workspace`, `project`, `labels`, `priority`, `due`)
     * into text + caret position that OpenTodo's in-app `QuickAdd` parses natively into chips
     * (`#Project`, `@Label`, `p1`-`p3`, `today`/`tomorrow`). Works immediately on a warm WebView
     * without reloading and against both current and older servers.
     */
    fun buildPrefill(path: String?, model: WidgetModel?): Prefill {
        if (path.isNullOrEmpty()) return Prefill("", 0, null)
        val q = path.indexOf('?')
        if (q < 0) return Prefill("", 0, null)
        var addText = ""
        var workspaceId: String? = null
        var projectId: String? = null
        val labelIds = ArrayList<String>()
        var priority: Int? = null
        var due: String? = null
        for (pair in path.substring(q + 1).split('&')) {
            if (pair.isEmpty()) continue
            val eq = pair.indexOf('=')
            val key = decode(if (eq >= 0) pair.substring(0, eq) else pair)
            val value = if (eq >= 0) decode(pair.substring(eq + 1)) else ""
            when (key) {
                "add" -> addText = value.trim().take(QuickAddNotification.MAX_TEXT)
                "workspace" -> if (value.isNotEmpty()) workspaceId = value.take(200)
                "project" -> if (value.isNotEmpty()) projectId = value.take(200)
                "labels", "label" -> value.split(',').map { it.trim() }.filter { it.isNotEmpty() }.forEach { labelIds += it }
                "priority" -> value.toIntOrNull()?.takeIf { it in 1..3 }?.let { priority = it }
                "due" -> if (value == "today" || value == "tomorrow" || Regex("""\d{4}-\d\d-\d\d""").matches(value)) due = value
            }
        }
        val tokens = ArrayList<String>()
        if (projectId != null) {
            val name = model?.project(projectId)?.name?.replace(Regex("\\s+"), "")
            if (!name.isNullOrEmpty()) tokens += "#$name"
        }
        if (labelIds.isNotEmpty() && model != null) {
            // Look up label names when present on the widget model (quick-add-presets).
            for (lid in labelIds) {
                val lname = lookupLabelName(model, lid)?.replace(Regex("\\s+"), "")
                if (!lname.isNullOrEmpty()) tokens += "@$lname"
            }
        }
        if (priority != null) tokens += "p$priority"
        if (due != null) tokens += due

        if (tokens.isEmpty()) return Prefill(addText, addText.length, workspaceId)
        val suffix = tokens.joinToString(" ")
        return if (addText.isEmpty()) {
            // Leading space with caret at 0 so the user can start typing the title immediately
            // while seeing all prefilled chips (#Project, @Label, P1, Today) live underneath.
            Prefill(" $suffix", 0, workspaceId)
        } else {
            Prefill("$addText $suffix", addText.length, workspaceId)
        }
    }

    private fun lookupLabelName(model: WidgetModel, id: String): String? {
        return try {
            val m = model.javaClass.getMethod("pickableLabels", String::class.java)
            @Suppress("UNCHECKED_CAST")
            val list = m.invoke(model, null) as? List<Any> ?: return null
            for (item in list) {
                val itemId = item.javaClass.getMethod("getId").invoke(item) as? String
                if (itemId == id) return item.javaClass.getMethod("getName").invoke(item) as? String
            }
            null
        } catch (e: Exception) {
            null
        }
    }

    private fun decode(s: String): String = try {
        java.net.URLDecoder.decode(s, "UTF-8")
    } catch (e: Exception) {
        s
    }

    /**
     * Document-start script injected ONLY into the overlay WebView:
     * 1. Hides `#root` and makes `html`/`body` transparent before first paint so only OpenTodo's
     *    actual `QuickAddSheet` portal (and its nested pickers) floats 1:1 over the Home Screen.
     * 2. Fast-paths the initial `/api/v1/auth/status` call from cached `localStorage` so cold start
     *    renders `QuickAddSheet` immediately without waiting for a network round-trip, while
     *    revalidating auth asynchronously in the background.
     * 3. Supports warm pooling via `window.__opentodoQuickAddActivate(wantOpen)`: a pre-warmed
     *    WebView opens `[data-quick-add-sheet]` in one frame by clicking `[data-add-button]` with
     *    zero page reload, focuses the textarea immediately, and notifies Android on dismiss.
     */
    fun overlayScript(): String = """
        (function () {
          if (window.__opentodoQuickAddOverlay) return;
          window.__opentodoQuickAddOverlay = true;
          var style = document.createElement('style');
          style.textContent =
            'html, body { background: transparent !important; background-color: transparent !important; }' +
            '#root { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }';
          (document.head || document.documentElement).appendChild(style);

          function post(msg) {
            try { window.opentodoOverlay && window.opentodoOverlay.postMessage(String(msg)); } catch (e) {}
          }

          // Async auth fast-path: resolve initial /api/v1/auth/status immediately from cached
          // localStorage so React mounts Shell + QuickAddSheet with 0 ms network wait, then
          // revalidate against the server asynchronously in the background.
          var AUTH_CACHE_KEY = '__opentodo_overlay_auth';
          var origFetch = window.fetch;
          var authFastPathed = false;
          if (typeof origFetch === 'function') {
            window.fetch = function (input, init) {
              var url = typeof input === 'string' ? input : (input && input.url) || '';
              var method = ((init && init.method) || 'GET').toUpperCase();
              if (!authFastPathed && method === 'GET' && url.indexOf('/api/v1/auth/status') >= 0) {
                var cachedUser = null;
                try { cachedUser = localStorage.getItem('opentodo.user'); } catch (e) {}
                if (cachedUser) {
                  authFastPathed = true;
                  var cachedAuth = null;
                  try { cachedAuth = localStorage.getItem(AUTH_CACHE_KEY); } catch (e) {}
                  var body = cachedAuth;
                  if (!body) {
                    try { body = JSON.stringify({ authenticated: true, user: JSON.parse(cachedUser) }); } catch (e) { body = null; }
                  }
                  if (body) {
                    // Revalidate asynchronously without blocking initial render.
                    origFetch.call(window, input, init).then(function (resp) {
                      if (!resp || !resp.ok) return;
                      return resp.clone().text().then(function (txt) {
                        try {
                          var parsed = JSON.parse(txt);
                          if (parsed && parsed.authenticated) {
                            localStorage.setItem(AUTH_CACHE_KEY, txt);
                          } else {
                            localStorage.removeItem(AUTH_CACHE_KEY);
                            post('fallback');
                          }
                        } catch (e) {}
                      });
                    }).catch(function () {});
                    return Promise.resolve(new Response(body, {
                      status: 200,
                      headers: { 'Content-Type': 'application/json' }
                    }));
                  }
                }
              }
              return origFetch.call(window, input, init);
            };
          }

          var active = location.search.indexOf('add=') >= 0 || location.search === '?add';
          var seen = false;
          var closed = false;
          var added = false;
          var warmed = false;
          var clickedAdd = false;
          var fallbackTimer = null;
          var pendingPrefill = null;
          var pendingCursor = 0;

          function setNativeValue(el, val) {
            try {
              var proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
              var desc = Object.getOwnPropertyDescriptor(proto, 'value');
              if (desc && desc.set) desc.set.call(el, val);
              else el.value = val;
              el.dispatchEvent(new Event('input', { bubbles: true }));
            } catch (e) {}
          }

          function focusField(applyPrefill) {
            var sheet = document.querySelector('[data-quick-add-sheet]');
            if (!sheet) return;
            var el = sheet.querySelector('textarea, input');
            if (!el) return;
            try {
              if (applyPrefill && pendingPrefill !== null) {
                setNativeValue(el, pendingPrefill);
                var pos = Math.max(0, Math.min(pendingCursor, pendingPrefill.length));
                pendingPrefill = null;
                el.focus({ preventScroll: true });
                if (el.setSelectionRange) el.setSelectionRange(pos, pos);
                return;
              }
              el.focus({ preventScroll: true });
              var len = (el.value || '').length;
              if (el.setSelectionRange && el.selectionStart === 0 && el.selectionEnd === 0 && len > 0 && el.value[0] !== ' ') {
                el.setSelectionRange(len, len);
              }
            } catch (e) {}
          }

          function armFallback() {
            if (fallbackTimer) clearTimeout(fallbackTimer);
            fallbackTimer = setTimeout(function () {
              if (active && !seen && !closed) {
                closed = true;
                active = false;
                post('fallback');
              }
            }, 5000);
          }

          function check() {
            var sheet = document.querySelector('[data-quick-add-sheet]');
            var addBtn = document.querySelector('[data-add-button]');
            if (!warmed && (addBtn || sheet)) {
              warmed = true;
              post('warmed');
            }
            if (!active) return;
            if (closed) return;
            if (sheet) {
              var status = sheet.querySelector('[data-sheet-added]');
              if (status && status.textContent && status.textContent.trim().length > 0) added = true;
              if (!seen) {
                seen = true;
                if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
                post('ready');
                focusField(true);
                setTimeout(function () { focusField(false); }, 60);
                setTimeout(function () { focusField(false); }, 180);
              }
              return;
            }
            if (seen) {
              closed = true;
              active = false;
              post(added ? 'close:added' : 'close');
              return;
            }
            if (addBtn && !clickedAdd) {
              clickedAdd = true;
              try { addBtn.click(); } catch (e) {}
              return;
            }
            if (document.querySelector('input[type="password"]')) {
              closed = true;
              active = false;
              post('fallback');
            }
          }

          window.__opentodoQuickAddActivate = function (wantOpen, prefill, cursor, workspaceId) {
            if (!wantOpen) {
              active = false;
              seen = false;
              closed = false;
              added = false;
              clickedAdd = false;
              pendingPrefill = null;
              if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
              if (document.querySelector('[data-quick-add-sheet]')) {
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
              }
              return;
            }
            if (workspaceId && window.indexedDB) {
              try {
                var req = indexedDB.open('opentodo');
                req.onsuccess = function () {
                  var db = req.result;
                  try {
                    if (db.objectStoreNames.contains('meta')) {
                      var tx = db.transaction(['meta'], 'readwrite');
                      tx.objectStore('meta').put({ key: 'currentWorkspace', value: workspaceId });
                      tx.oncomplete = function () { db.close(); };
                      tx.onerror = function () { db.close(); };
                    } else { db.close(); }
                  } catch (e) { try { db.close(); } catch (x) {} }
                };
              } catch (e) {}
            }
            active = true;
            seen = false;
            closed = false;
            added = false;
            clickedAdd = false;
            pendingPrefill = typeof prefill === 'string' ? prefill : '';
            pendingCursor = typeof cursor === 'number' ? cursor : pendingPrefill.length;
            armFallback();
            check();
          };

          function start() {
            if (active) armFallback();
            check();
            var mo = new MutationObserver(check);
            mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
          }

          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', start, { once: true });
          } else {
            start();
          }
        })();
    """.trimIndent()
}

/**
 * Process-wide pre-warmed [WebView] pool for [QuickAddOverlayActivity].
 * Keeps one lightweight, hidden WebView hydrated with OpenTodo's shell (backed by a
 * [MutableContextWrapper] so no Activity is ever leaked) and paused when idle. Opening Quick Add
 * re-attaches the already-warm WebView and triggers `[data-quick-add-sheet]` in a single frame
 * (~30-50 ms) with zero page reload.
 */
object QuickAddOverlayPool {
    interface Listener {
        fun onReady()
        fun onClose(added: Boolean)
        fun onFallback()
        fun onHaptic(constant: Int)
        fun onCompletionSound()
    }

    private val main = Handler(Looper.getMainLooper())
    private var appContext: Context? = null
    private var wrapper: MutableContextWrapper? = null
    private var web: WebView? = null
    private var origin: String? = null
    private var shell: ShellStore? = null
    private var warmed = false
    private var listener: Listener? = null
    private var pendingPrefill: QuickAddOverlay.Prefill? = null
    private var pauseRunnable: Runnable? = null

    /** Silently pre-warms the overlay WebView in the background after MainActivity paints. */
    fun warm(context: Context) {
        val app = context.applicationContext
        val server = Prefs(app).server ?: return
        if (!supported()) return
        main.post {
            if (web != null && origin == server) return@post
            create(app, server, "/")
        }
    }

    /** Attaches a warm (or freshly booted) WebView to [activity] without activating JS yet. */
    fun acquire(activity: QuickAddOverlayActivity, server: String, path: String, l: Listener): WebView? {
        if (!supported()) return null
        val app = activity.applicationContext
        cancelPendingPause()
        listener = l
        val existing = web
        val reuse = existing != null && origin == server
        val wv = if (reuse) {
            existing
        } else {
            clearInternal()
            create(app, server, "/") ?: return null
        }
        wrapper?.baseContext = activity
        (wv.parent as? ViewGroup)?.removeView(wv)
        wv.onResume()
        wv.resumeTimers()
        return wv
    }

    /** Activates Quick Add after [web] is attached to the Activity window so focus, prefills & IME work immediately. */
    fun activate(prefill: QuickAddOverlay.Prefill) {
        pendingPrefill = prefill
        if (warmed) dispatchActivate(prefill)
    }

    private fun dispatchActivate(prefill: QuickAddOverlay.Prefill) {
        val wv = web ?: return
        val quoted = org.json.JSONObject.quote(prefill.text)
        val wsArg = prefill.workspaceId?.let { org.json.JSONObject.quote(it) } ?: "null"
        wv.evaluateJavascript("window.__opentodoQuickAddActivate && window.__opentodoQuickAddActivate(true, $quoted, ${prefill.cursor}, $wsArg)", null)
    }

    /** Detaches the WebView from the finishing Activity and parks it paused after sync settles. */
    fun release(l: Listener) {
        if (listener !== l) return
        listener = null
        pendingPrefill = null
        val wv = web ?: return
        (wv.parent as? ViewGroup)?.removeView(wv)
        appContext?.let { wrapper?.baseContext = it }
        wv.evaluateJavascript("window.__opentodoQuickAddActivate && window.__opentodoQuickAddActivate(false)", null)
        // Give any just-added task's async sync fetch ~2.5s to complete before pausing WebView.
        schedulePause(2500L)
    }

    /** Destroys the pooled WebView (on sign-out, server change, or auth fallback). */
    fun clear() {
        main.post { clearInternal() }
    }

    private fun clearInternal() {
        cancelPendingPause()
        listener = null
        warmed = false
        origin = null
        shell = null
        web?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.stopLoading()
            it.destroy()
        }
        web = null
        wrapper = null
    }

    private fun supported(): Boolean =
        WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)

    private fun cancelPendingPause() {
        pauseRunnable?.let { main.removeCallbacks(it) }
        pauseRunnable = null
    }

    private fun schedulePause(delayMs: Long) {
        cancelPendingPause()
        val r = Runnable {
            pauseRunnable = null
            if (listener == null) web?.onPause()
        }
        pauseRunnable = r
        main.postDelayed(r, delayMs)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun create(app: Context, server: String, initialPath: String): WebView? {
        appContext = app
        origin = server
        warmed = false
        shell = ShellStore.open(File(app.filesDir, "shell-cache"), server)
        val ctx = MutableContextWrapper(app)
        wrapper = ctx
        val wv = WebView(ctx).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.TRANSPARENT)
            isFocusable = true
            isFocusableInTouchMode = true
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                setSupportMultipleWindows(false)
                userAgentString = "$userAgentString OpenTodoAndroid/${BuildConfig.VERSION_NAME}"
            }
        }
        web = wv

        val host = object : Bridge.Host {
            override fun requestNotificationPermission(done: (Boolean) -> Unit) = done(Scheduler.notificationsAllowed(app))
            override fun biometricStore(key: ByteArray, done: (Boolean) -> Unit) = done(false)
            override fun biometricRead(done: (ByteArray?) -> Unit) = done(null)
            override fun openExternal(url: String) {}
            override fun haptic(constant: Int) { listener?.onHaptic(constant) }
            override fun playCompletionSound() { listener?.onCompletionSound() }
            override fun textScaleApplied() { wv.settings.textZoom = 100 }
        }
        val rules = setOf(server)
        Bridge(app, server, host).install(wv)
        WebViewCompat.addWebMessageListener(wv, "opentodoOverlay", rules) { _, message, sourceOrigin, isMainFrame, _ ->
            if (!isMainFrame || Bridge.originOf(sourceOrigin) != server) return@addWebMessageListener
            val msg = message.data ?: return@addWebMessageListener
            main.post { onMessage(msg) }
        }
        WebViewCompat.addDocumentStartJavaScript(wv, QuickAddOverlay.overlayScript(), rules)

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Bridge.originOf(request.url) == server) return false
                if (request.isForMainFrame) main.post { listener?.onFallback() }
                return true
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (SignInFlow.originOf(request.url.toString()) != server) return null
                return fromCopy(request)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) main.post { listener?.onFallback() }
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) main.post { listener?.onFallback() }
            }
        }

        wv.loadUrl(server + initialPath)
        return wv
    }

    private fun onMessage(msg: String) {
        when (msg) {
            "warmed" -> {
                warmed = true
                val pending = pendingPrefill
                if (listener != null && pending != null) {
                    dispatchActivate(pending)
                } else if (listener == null) {
                    // Nobody is currently showing the overlay: park the WebView after a short settle.
                    schedulePause(1500L)
                }
            }
            "ready" -> {
                warmed = true
                pendingPrefill = null
                listener?.onReady()
            }
            "close" -> listener?.onClose(added = false)
            "close:added" -> listener?.onClose(added = true)
            "fallback" -> {
                val l = listener
                clearInternal()
                l?.onFallback()
            }
        }
    }

    private fun fromCopy(request: WebResourceRequest): WebResourceResponse? {
        val store = shell ?: return null
        if (!store.hasShell()) return null
        val reqPath = request.url.path ?: return null
        return when (ShellCache.serve(request.method, reqPath, store.paths())) {
            ShellCache.Serve.PASS -> null
            ShellCache.Serve.SHELL -> cachedResponse(store, "index.html", document = true)
            ShellCache.Serve.FILE -> ShellCache.relative(reqPath)?.let { cachedResponse(store, it, document = false) }
        }
    }

    private fun cachedResponse(store: ShellStore, filePath: String, document: Boolean): WebResourceResponse? {
        val bytes = store.read(filePath) ?: return null
        val headers = HashMap<String, String>()
        headers["Cache-Control"] = "no-store"
        if (document) store.csp()?.replace("\n", " ")?.let { headers["Content-Security-Policy"] = it }
        return WebResourceResponse(ShellCache.mime(filePath), ShellCache.charset(filePath), 200, "OK", headers, ByteArrayInputStream(bytes))
    }
}

/**
 * Floating transparent overlay hosting OpenTodo's real in-app `QuickAddSheet` 1:1 over the Home
 * Screen without launching `MainActivity` behind it (android-quick-add-overlay). Reuses the
 * pre-warmed [QuickAddOverlayPool] WebView so opens appear nearly instantaneously (~30-50 ms when
 * warm) while auth revalidation and sync run asynchronously in the background.
 */
class QuickAddOverlayActivity : ComponentActivity(), QuickAddOverlayPool.Listener {
    private val main = Handler(Looper.getMainLooper())
    private var web: WebView? = null
    private var path: String = ReminderSchedule.QUICK_ADD_PATH
    private var ready = false
    private var finishing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        disableTransition()
        val rawPath = intent?.data?.schemeSpecificPart
        if (!QuickAddOverlay.accepts(intent?.action, intent?.data?.scheme, rawPath)) {
            finish()
            return
        }
        val prefs = Prefs(this)
        val server = prefs.server
        path = QuickAddOverlay.targetPath(rawPath)
        if (server == null) {
            fallbackToMain()
            return
        }
        val prefill = QuickAddOverlay.buildPrefill(path, WidgetModel.parse(prefs.widget))

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
        }
        val webView = QuickAddOverlayPool.acquire(this, server, path, this)
        if (webView == null) {
            fallbackToMain()
            return
        }
        // Hidden until [data-quick-add-sheet] mounts so there is zero flash before the sheet appears.
        webView.alpha = 0f
        web = webView
        root.addView(webView)
        setContentView(root)
        QuickAddOverlayPool.activate(prefill)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime(),
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!ready) {
                    closeOverlay(added = false)
                } else {
                    web?.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))",
                        null,
                    )
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val rawPath = intent.data?.schemeSpecificPart
        if (!QuickAddOverlay.accepts(intent.action, intent.data?.scheme, rawPath)) return
        path = QuickAddOverlay.targetPath(rawPath)
        val prefill = QuickAddOverlay.buildPrefill(path, WidgetModel.parse(Prefs(this).widget))
        QuickAddOverlayPool.activate(prefill)
    }

    override fun onReady() {
        if (finishing || isDestroyed) return
        ready = true
        val w = web ?: return
        w.alpha = 1f
        w.requestFocus()
        showKeyboard(w)
        main.postDelayed({
            if (!finishing && !isDestroyed) {
                w.requestFocus()
                showKeyboard(w)
            }
        }, 90L)
    }

    override fun onClose(added: Boolean) = closeOverlay(added)

    override fun onFallback() = fallbackToMain()

    override fun onHaptic(constant: Int) {
        if (Build.VERSION.SDK_INT >= 30 || constant <= 17) web?.performHapticFeedback(constant)
    }

    override fun onCompletionSound() {
        getSystemService(AudioManager::class.java)?.playSoundEffect(AudioManager.FX_KEY_CLICK)
    }

    private fun showKeyboard(target: View) {
        WindowInsetsControllerCompat(window, target).show(WindowInsetsCompat.Type.ime())
        val imm = getSystemService(InputMethodManager::class.java)
        @Suppress("DEPRECATION")
        imm?.showSoftInput(target, InputMethodManager.SHOW_IMPLICIT)
    }

    private fun closeOverlay(added: Boolean) {
        if (finishing) return
        finishing = true
        web?.let { WindowInsetsControllerCompat(window, it).hide(WindowInsetsCompat.Type.ime()) }
        if (added) HiddenRun.enqueueOnce(applicationContext, "/")
        finish()
        disableTransition()
    }

    private fun fallbackToMain() {
        if (finishing) return
        finishing = true
        startActivity(
            WidgetStore.openIntent(this, path)
                .putExtra(EXTRA_NO_OVERLAY, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        finish()
        disableTransition()
    }

    private fun disableTransition() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            overrideActivityTransition(OVERRIDE_TRANSITION_OPEN, 0, 0)
            overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, 0, 0)
        } else {
            @Suppress("DEPRECATION")
            overridePendingTransition(0, 0)
        }
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        QuickAddOverlayPool.release(this)
        web = null
        super.onDestroy()
    }

    companion object {
        const val EXTRA_NO_OVERLAY = "app.opentodo.NO_OVERLAY"

        /** Intent that launches the floating 1:1 Quick Add overlay (used by shortcuts and widgets). */
        fun openIntent(context: Context, path: String): Intent =
            Intent(context, QuickAddOverlayActivity::class.java)
                .setAction(Intent.ACTION_VIEW)
                .setData(Uri.parse("opentodo-open:" + Uri.encode(path)))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)

        /** PendingIntent that launches the floating 1:1 Quick Add overlay directly from widgets/notifications. */
        fun open(context: Context, path: String, code: Int): PendingIntent = PendingIntent.getActivity(
            context, code,
            openIntent(context, path),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
