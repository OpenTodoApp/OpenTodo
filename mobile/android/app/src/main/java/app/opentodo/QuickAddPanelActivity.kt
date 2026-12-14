package app.opentodo

import android.annotation.SuppressLint
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.ClientCertRequest
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ProgressBar
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import app.opentodo.contract.ShellQuickAddLine
import app.opentodo.kit.Kit
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Tokens
import app.opentodo.surfaces.add.QuickAddSheet
import app.opentodo.surfaces.add.QuickAddSurface
import java.io.File

/** A launcher capture draws the same sheet as the app and returns to the previous task on save. */
class QuickAddPanelActivity : ComponentActivity(), QuickAddSurface.Capture {
    private val sheet = QuickAddSurface()
    private val main = Handler(Looper.getMainLooper())
    private val removeListeners = mutableListOf<() -> Unit>()
    private var engine: WebView? = null
    private var path = "/?add="

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val requested = intent.data?.schemeSpecificPart.orEmpty()
        if (!accepts(requested)) { finish(); return }
        path = requested
        val link = Uri.parse(path)
        val prefs = Prefs(this)
        val server = prefs.server
        // Only the main activity can cover the page and prompt for the phone's app lock.
        if (server == null || (prefs.appLock && AppLock.secure(this))) { fullApp(path); return }
        val bridge = MainActivity.captureBridge(server) ?: startEngine(server) ?: return
        val channel = requireNotNull(bridge.channel)
        removeListeners += channel.on("locked") { fallback() }
        removeListeners += channel.on("signed-out") { fullApp("/?add=") }
        sheet.attach(channel)
        sheet.capture = this
        sheet.changed = { if (!sheet.shown) finish() }
        sheet.fallback = ::fallback
        WindowCompat.setDecorFitsSystemWindows(window, false)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (sheet.submitting) return
                if (sheet.tool != null) sheet.closeTool() else finish()
            }
        })
        // Slow starts should not look like a return to the launcher. Keep the line and
        // all project details hidden until the engine sends an unlocked preview.
        val waiting = mutableStateOf(false)
        if (engine != null) main.postDelayed({ waiting.value = true }, Tokens.Duration.MOMENT.toLong())
        setContentView(ComposeView(this).apply {
            setContent {
                ProvideKit(bridge.theme) {
                    if (sheet.preview != null) QuickAddSheet(sheet)
                    else if (waiting.value) CaptureProgress()
                }
            }
        })
        prepareCapture(channel, link) { draft ->
            if (!isFinishing && !isDestroyed) {
                if (draft != null) sheet.open("/", prefill = draft) else fullApp(path)
            }
        }
        // After reboot the temporary WebView also has to start its renderer and open local storage.
        // Signed-out or unsupported engines may never answer. Never time out an open editor.
        val deadline = if (engine != null) COLD_START_MS else STARTUP_MS
        main.postDelayed({ if (sheet.preview == null) fallback() }, deadline)
    }

    /** The normal signed-in web app, opened at its root so only the native sheet consumes the launch. */
    @SuppressLint("SetJavaScriptEnabled")
    private fun startEngine(server: String): Bridge? {
        val web = WebView(this)
        engine = web
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            userAgentString = "$userAgentString OpenTodoAndroid/${BuildConfig.VERSION_NAME}"
        }
        val bridge = Bridge(applicationContext, server, host = null, channel = SurfaceChannel())
        if (!bridge.install(web)) { fullApp(path); return null }
        val store = ShellStore.open(File(filesDir, "shell-cache"), server)
        // Cold captures cannot wait for a network failure before starting the editor. Use the
        // main app's saved shell for this server. ShellCopy leaves API calls to the web app.
        val fromCopy = store.hasShell()
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (SignInFlow.hiddenRunStays(request.url.toString(), server)) return false
                if (request.isForMainFrame) fullApp(path)
                return true
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (fromCopy && Bridge.originOf(request.url) == server) ShellCopy.answer(store, request) else null

            override fun onReceivedClientCertRequest(view: WebView, request: ClientCertRequest) {
                ClientCerts.answer(applicationContext, null, request)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) fallback()
            }
            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) fallback()
            }
        }
        if (fromCopy && ShellCache.serviceWorkerOrigin(server)) {
            val page = CapturePage("$server/?opentodo-capture", store)
            page.install()
            removeListeners += page::release
            web.loadUrl(page.url)
        } else web.loadUrl("$server/")
        return bridge
    }

    private fun fallback() {
        fullApp(if (sheet.preview == null) path else QuickAddNotification.addPath(sheet.value.text))
    }

    override fun openApp(line: ShellQuickAddLine) = fullApp(QuickAddNotification.addPath(line.text), line)

    private fun fullApp(path: String, editor: ShellQuickAddLine? = null) {
        if (isFinishing || isDestroyed) return
        val target = WidgetStore.openIntent(this, path).setClass(this, MainActivity::class.java)
            .putExtra(EXTRA_NO_OVERLAY, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        editor?.let { target.putExtra(EDITOR_LINE, it.toJson().toString()) }
        startActivity(target)
        finish()
    }

    override fun saved() {
        if (isDestroyed || isFinishing) return
        // The local op is durable. Give the usual sync worker a turn after this engine exits.
        if (engine != null) HiddenRun.enqueueOnce(applicationContext, "/")
        finish()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        removeListeners.forEach { it() }
        sheet.capture = null
        sheet.changed = {}
        sheet.fallback = {}
        sheet.forget()
        sheet.attach(null)
        engine?.let { it.stopLoading(); it.destroy() }
        super.onDestroy()
    }

    companion object {
        internal const val EXTRA_NO_OVERLAY = "app.opentodo.NO_OVERLAY"
        internal const val EDITOR_LINE = "app.opentodo.QUICK_ADD_EDITOR_LINE"
        private const val STARTUP_MS = 6_000L
        private const val COLD_START_MS = 15_000L

        private val parameters = setOf("add", "workspace", "project", "label", "priority", "due")

        fun accepts(path: String): Boolean {
            if (!path.startsWith("/?") || path.length > 16_000) return false
            val link = Uri.parse(path)
            val keys = link.queryParameterNames
            return link.fragment == null && "add" in keys && parameters.containsAll(keys)
        }
    }
}

@Composable
private fun CaptureProgress() {
    val kit = Kit.current
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        AndroidView(
            factory = { ProgressBar(it) },
            update = { it.indeterminateTintList = ColorStateList.valueOf(kit.roles["accent"].toInt()) },
            modifier = Modifier.size(56.dp).background(kit.color("surface"), CircleShape).padding(12.dp),
        )
    }
}

/**
 * A service worker with a partial cache can fetch the document without going through
 * WebViewClient. Its client is process-wide, so answer only the panel's marked GET.
 * The main app, the worker's own update checks and all API requests pass through.
 */
private class CapturePage(val url: String, private val store: ShellStore) : ServiceWorkerClient() {
    override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? =
        if (request.method == "GET" && request.url.toString() == url) ShellCopy.answer(store, request) else null

    fun install() {
        ServiceWorkerController.getInstance().setServiceWorkerClient(this)
        active = this
    }

    fun release() {
        // A second gesture can start a new panel before Android destroys the first one.
        if (active !== this) return
        ServiceWorkerController.getInstance().setServiceWorkerClient(null)
        active = null
    }

    private companion object {
        var active: CapturePage? = null
    }
}
