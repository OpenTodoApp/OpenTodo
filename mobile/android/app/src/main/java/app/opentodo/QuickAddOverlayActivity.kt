package app.opentodo

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.media.AudioManager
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
    /** Validates and normalizes the quick-add path handed to the overlay WebView. */
    fun targetPath(path: String?): String =
        if (path != null && path.startsWith("/") && !path.startsWith("//")) path else ReminderSchedule.QUICK_ADD_PATH

    /**
     * Document-start script injected ONLY into [QuickAddOverlayActivity]'s WebView:
     * 1. Makes `html`/`body` transparent and hides `#root` before first paint so only OpenTodo's
     *    actual `QuickAddSheet` portal (and its nested Project/Priority/Date/Labels pickers) floats
     *    1:1 directly over the user's Home Screen.
     * 2. Auto-focuses the quick-add field when `[data-quick-add-sheet]` mounts and notifies the
     *    native host (`ready`) so Android reveals the sheet and raises the keyboard immediately.
     * 3. Closes the overlay (`close` / `close:added`) as soon as the sheet is dismissed.
     * 4. Falls back to `MainActivity` (`fallback`) if the account is signed out or locked.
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
          var seen = false;
          var closed = false;
          var added = false;

          function focusField() {
            var sheet = document.querySelector('[data-quick-add-sheet]');
            if (!sheet) return;
            var el = sheet.querySelector('textarea, input');
            if (!el) return;
            try {
              el.focus({ preventScroll: true });
              var len = (el.value || '').length;
              if (el.setSelectionRange) el.setSelectionRange(len, len);
            } catch (e) {}
          }

          function check() {
            if (closed) return;
            var sheet = document.querySelector('[data-quick-add-sheet]');
            if (sheet) {
              var status = sheet.querySelector('[data-sheet-added]');
              if (status && status.textContent && status.textContent.trim().length > 0) added = true;
              if (!seen) {
                seen = true;
                post('ready');
                focusField();
                setTimeout(focusField, 80);
                setTimeout(focusField, 220);
              }
              return;
            }
            if (seen) {
              closed = true;
              post(added ? 'close:added' : 'close');
              return;
            }
            if (document.querySelector('input[type="password"]')) {
              closed = true;
              post('fallback');
            }
          }

          function start() {
            check();
            var mo = new MutationObserver(check);
            mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
            setTimeout(function () { if (!seen && !closed) { closed = true; post('fallback'); } }, 5000);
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
 * Floating transparent overlay hosting OpenTodo's real in-app `QuickAddSheet` 1:1 over the Home
 * Screen without launching `MainActivity` behind it (android-quick-add-overlay). Serves the cached
 * app shell from [ShellStore] when present for instant startup, keeps full access to every picker
 * (workspace, project, priority, due date, labels, notes, natural-language chips), auto-focuses
 * the field with the keyboard raised, and finishes cleanly on dismiss.
 */
class QuickAddOverlayActivity : ComponentActivity(), Bridge.Host {
    private val main = Handler(Looper.getMainLooper())
    private var web: WebView? = null
    private var shell: ShellStore? = null
    private var origin: String? = null
    private var path: String = ReminderSchedule.QUICK_ADD_PATH
    private var ready = false
    private var finishing = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val server = Prefs(this).server
        path = QuickAddOverlay.targetPath(intent?.data?.schemeSpecificPart)
        if (server == null ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            fallbackToMain()
            return
        }
        origin = server
        shell = ShellStore.open(File(filesDir, "shell-cache"), server)

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
        }
        val webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.TRANSPARENT)
            isFocusable = true
            isFocusableInTouchMode = true
            // Hidden until [data-quick-add-sheet] mounts so there is zero flash before the sheet appears.
            alpha = 0f
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                setSupportMultipleWindows(false)
                userAgentString = "$userAgentString OpenTodoAndroid/${BuildConfig.VERSION_NAME}"
            }
        }
        web = webView
        root.addView(webView)
        setContentView(root)

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime(),
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val rules = setOf(server)
        Bridge(this, server, this).install(webView)
        WebViewCompat.addWebMessageListener(webView, "opentodoOverlay", rules) { _, message, sourceOrigin, isMainFrame, _ ->
            if (!isMainFrame || Bridge.originOf(sourceOrigin) != server) return@addWebMessageListener
            val text = message.data ?: return@addWebMessageListener
            main.post { onOverlayMessage(text) }
        }
        WebViewCompat.addDocumentStartJavaScript(webView, QuickAddOverlay.overlayScript(), rules)

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Bridge.originOf(request.url) == server) return false
                // Any redirect off-origin (e.g. expired SSO session) hands off to MainActivity.
                if (request.isForMainFrame) main.post { fallbackToMain() }
                return true
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                if (SignInFlow.originOf(request.url.toString()) != server) return null
                return fromCopy(request)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame && !ready) main.post { fallbackToMain() }
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame && !ready) main.post { fallbackToMain() }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!ready) {
                    closeOverlay(added = false)
                } else {
                    // Escape closes a nested picker first (Project/Date/Priority/Labels) and then
                    // closes QuickAddSheet itself, which fires the 'close' message.
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}))",
                        null,
                    )
                }
            }
        })

        webView.loadUrl(server + path)
    }

    private fun onOverlayMessage(msg: String) {
        if (finishing || isDestroyed) return
        when (msg) {
            "ready" -> {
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
                }, 120L)
            }
            "close" -> closeOverlay(added = false)
            "close:added" -> closeOverlay(added = true)
            "fallback" -> fallbackToMain()
        }
    }

    private fun showKeyboard(target: View) {
        WindowInsetsControllerCompat(window, target).show(WindowInsetsCompat.Type.ime())
        val imm = getSystemService(InputMethodManager::class.java)
        imm?.showSoftInput(target, InputMethodManager.SHOW_IMPLICIT)
    }

    private fun closeOverlay(added: Boolean) {
        if (finishing) return
        finishing = true
        web?.let { WindowInsetsControllerCompat(window, it).hide(WindowInsetsCompat.Type.ime()) }
        // Safety net: if the user closed right after tapping Send, ensure sync finishes in background.
        if (added) HiddenRun.enqueueOnce(applicationContext, "/")
        finish()
    }

    private fun fallbackToMain() {
        if (finishing) return
        finishing = true
        startActivity(WidgetStore.openIntent(this, path).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        finish()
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

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        web?.let {
            (it.parent as? ViewGroup)?.removeView(it)
            it.stopLoading()
            it.destroy()
        }
        web = null
        super.onDestroy()
    }

    // Bridge.Host: support haptics, completion sound, and text-scale; prompts fall back cleanly.
    override fun requestNotificationPermission(done: (Boolean) -> Unit) = done(Scheduler.notificationsAllowed(this))
    override fun biometricStore(key: ByteArray, done: (Boolean) -> Unit) = done(false)
    override fun biometricRead(done: (ByteArray?) -> Unit) = done(null)
    override fun openExternal(url: String) {}
    override fun haptic(constant: Int) {
        if (Build.VERSION.SDK_INT >= 30 || constant <= 17) web?.performHapticFeedback(constant)
    }
    override fun playCompletionSound() {
        getSystemService(AudioManager::class.java)?.playSoundEffect(AudioManager.FX_KEY_CLICK)
    }
    override fun textScaleApplied() {
        web?.settings?.textZoom = 100
    }
}
