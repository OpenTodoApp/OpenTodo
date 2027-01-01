package app.opentodo

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.webkit.ClientCertRequest
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import app.opentodo.frame.ColdStart
import app.opentodo.frame.Frame
import android.view.KeyEvent
import android.view.MotionEvent
import android.content.res.Configuration
import androidx.activity.BackEventCompat
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.annotation.VisibleForTesting
import androidx.core.view.OneShotPreDrawListener
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsAnimationCompat
import androidx.core.view.WindowInsetsCompat
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellQuickAdd
import app.opentodo.contract.ShellQuickAddLine
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/** The app: the configured server in a full-screen web view, with the bridge on that origin only. */
class MainActivity : AppCompatActivity(), Bridge.Host {
    private lateinit var web: WebView
    /** The web view's text zoom before any page applied the font scale itself (text-size D3). */
    private var systemTextZoom = 100
    private lateinit var errorView: View
    private lateinit var errorText: TextView
    /** android-app-lock D2: the cover over everything while the app is locked. */
    private lateinit var lockView: View
    private var unlocking = false
    /** While locked, Back leaves the app instead of moving in the page beneath. */
    private val lockBack = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() { moveTaskToBack(true) }
    }
    private lateinit var siteBar: View
    private lateinit var siteHost: TextView
    private var flow: SignInFlow? = null
    private var cameFromSignIn = false
    private var origin: String? = null
    private var started = false
    /** The bridge of the web view, for the version 2 channel's lifecycle events (bridge-contract D7). */
    private var bridge: Bridge? = null
    private var details: DetailNavigation? = null
    /** native-chrome-android: the native tab bar and screen moves, with Native screens on. */
    private var frame: Frame? = null
    /** The frame took the current touch (its left-edge swipe): the page had it cancelled. */
    private var frameOwnsTouch = false

    /** The version 2 channel of the web view, when this build has it (bridge-contract D4). */
    internal fun surfaceChannel(): SurfaceChannel? = bridge?.channel
    /** The native frame, for the instrumented tests. */
    internal fun nativeFrame(): Frame? = frame
    /** The phone's copy of the web app, served when the server can't be reached. */
    @Volatile private var shell: ShellStore? = null
    @Volatile private var serveOffline = false
    private var offlineRetried = false
    @Volatile private var shellRefreshStarted = false
    private var mainFrameFailed = false
    /** The server asked for a client certificate (mutual TLS), which the app cannot offer (#2715). */
    private var clientCertAsked = false
    /** A page of the server that nothing answered yet opens from the copy or the error screen (android-unreachable-server). */
    private val answer = AnswerWatch()
    private val mainThread = Handler(Looper.getMainLooper())
    /** The page whose failure the error screen shows: Try again opens it. */
    private var retryUrl: String? = null
    private var pendingShare: Intent? = null
    private var pendingFilesScript: String? = null
    /** Single sign-on running in the browser (app-sso-system-browser), and its redeem script for the next server page. */
    private var ssoPending: SystemSignIn.Pending? = null
    private var pendingRedeemScript: String? = null
    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var permissionDone: ((Boolean) -> Unit)? = null
    /** android-urgent-alarms D4: an urgent-alarm settings page is open; on return the next one may follow. */
    private var urgentAsking = false
    private val io = Executors.newSingleThreadExecutor()
    /** Files the app saves (shell-repairs D2): the bridge's chunks, the server's downloads, the save dialog. */
    private val saver = FileSaver(this)
    private val completionSound = CompletionSound()
    /** The launch screen stays until the page can be drawn (shell-first-paint); null once it went. */
    @Volatile private var hold: LaunchHold? = null
    /** The bars asked for while the launch screen is up: they come with the page. */
    private var heldBars: SystemBars? = null

    private val setup = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == RESULT_OK) {
            // The launch intent is replayed once the server is set; Change server is done by then
            // (it led here, or there was no server to change), so it must not ask again.
            if (intent?.action == ACTION_CHANGE_SERVER) intent = Intent(this, MainActivity::class.java)
            holdLaunchScreen(firstFrame = false)
            start()
        } else finish()
    }
    /** The file a photo taken from the picker is written to (android-camera-photo), while the picker is open. */
    private var photoFile: File? = null
    private val chooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val picked = WebChromeClient.FileChooserParams.parseResult(r.resultCode, r.data)?.toList()
        val photo = photoFile
        photoFile = null
        val answer = FilePick.answer(r.resultCode == RESULT_OK, picked, photo?.let { photoUri(it) }, photo?.length() ?: 0L)
        // A photo not taken leaves no file behind; a taken one stays for the page until the next start.
        if (photo != null && answer?.contains(photoUri(photo)) != true) photo.delete()
        fileCallback?.onReceiveValue(answer?.toTypedArray())
        fileCallback = null
    }

    private fun photoUri(file: File): Uri = FileProvider.getUriForFile(this, "$packageName.files", file)

    /**
     * The camera beside the files (android-camera-photo), as Chrome offers it: the phone's camera
     * app writes the photo to a file in the app's cache that only it may write. No camera
     * permission is declared or asked; null when the file cannot be made.
     */
    private fun cameraIntent(): Intent? {
        val dir = FileSaver.cameraDir(this)
        val file = try {
            dir.mkdirs()
            File(dir, "IMG_${java.text.SimpleDateFormat("yyyyMMdd_HHmmss", java.util.Locale.ROOT).format(java.util.Date())}.jpg").also { it.delete() }
        } catch (e: Exception) { return null }
        val uri = photoUri(file)
        photoFile = file
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
            putExtra(MediaStore.EXTRA_OUTPUT, uri)
            clipData = ClipData.newRawUri("", uri)
            addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        permissionDone?.invoke(granted && NotificationManagerCompat.from(this).areNotificationsEnabled())
        permissionDone = null
    }
    private var micDone: ((Boolean) -> Unit)? = null
    /** A web view request waiting for the Android prompt. The prompt pauses the activity, which can cancel it. */
    private var webMic: PermissionRequest? = null
    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val done = micDone
        micDone = null
        done?.invoke(granted)
    }
    private var locationDone: ((Boolean) -> Unit)? = null
    private val locationPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
        locationDone?.invoke(results.values.any { it })
        locationDone = null
    }
    private var backgroundDone: ((Boolean) -> Unit)? = null
    private val backgroundPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        backgroundDone?.invoke(granted)
        backgroundDone = null
    }

    private var pushLinkDone: ((Boolean, String?) -> Unit)? = null
    /** shell-push D5: the distributor's link activity answers with the app the user chose. */
    private val pushLinkScreen = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        val done = pushLinkDone
        pushLinkDone = null
        done?.invoke(r.resultCode == RESULT_OK, Push.distributorOf(r.data))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (forwardCapture(intent)) { finish(); return }
        // The browser may outlive this process: the sign-in it runs still comes back to it.
        savedInstanceState?.getStringArray(STATE_SSO)?.let { ssoPending = SystemSignIn.Pending(it[0], it[1], it[2]) }
        setContentView(R.layout.activity_main)
        errorView = findViewById(R.id.error)
        errorText = findViewById(R.id.error_text)
        lockView = findViewById(R.id.lock)
        findViewById<Button>(R.id.unlock).setOnClickListener { askToUnlock() }
        findViewById<Button>(R.id.retry).setOnClickListener {
            errorView.visibility = View.GONE
            // The launch screen again while the server is asked, so its answer or the copy follows it.
            holdLaunchScreen(firstFrame = false)
            offlineRetried = false
            serveOffline = false
            val base = origin
            val failed = retryUrl
            retryUrl = null
            val again = { if (base != null) load(ShellCache.retryUrl(failed, web.url, base)) else web.reload() }
            // A certificate request the person cancelled is asked again (android-client-certificates D2).
            if (clientCertAsked) WebView.clearClientCertPreferences { again() } else again()
        }
        findViewById<Button>(R.id.sign_in).setOnClickListener { errorView.visibility = View.GONE; backToServer() }
        findViewById<Button>(R.id.change_server).setOnClickListener { confirmChangeServer() }
        frame = Frame(this, findViewById(R.id.root), findViewById(R.id.page), Prefs(this), ColdStart(filesDir, object : ColdStart.Store {
            override var server: String? by Prefs(this@MainActivity)::frameColdServer
            override var build: String? by Prefs(this@MainActivity)::frameColdBuild
            override var counts: String? by Prefs(this@MainActivity)::frameColdCounts
            override var route: String? by Prefs(this@MainActivity)::frameColdRoute
            override var day: String? by Prefs(this@MainActivity)::frameColdDay
        }, "${BuildConfig.VERSION_CODE} ${BuildConfig.VERSION_NAME}", io))
        frame?.pull = pull
        siteBar = findViewById(R.id.site_bar)
        siteHost = findViewById(R.id.site_host)
        findViewById<View>(R.id.site_close).setOnClickListener { backToServer() }
        // With Native screens, the last list (its picture, or the native Today) is the first frame
        // (native-chrome-android D5), and the web view, which takes about 1.7 s to create on a
        // OnePlus 6, is created after it (native-today-android 2.7).
        // A widget or reminder asked for a detail. Start its page now, without drawing a different list first.
        val detail = intent?.takeIf { it.action == Intent.ACTION_VIEW }?.data
            ?.takeIf { it.scheme == "opentodo-open" }?.schemeSpecificPart?.let(DetailLink::parse)
        val cold = detail == null && Prefs(this).server?.let { frame?.coldStart(it) } == true
        val root = findViewById<View>(R.id.root)
        OneShotPreDrawListener.add(root) { webAtFirstFrame = ::web.isInitialized }
        if (!cold) created(hold = Prefs(this).server != null)
        // The last bars the app asked for, before the page draws (theme-engine D8); under
        // the launch screen they wait and come with the page.
        SystemBars.parse(Prefs(this).systemBars)?.let { setSystemBars(it) }
        saver.clearStale()
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.root)) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        // The root's padding is the one place the bars and the keyboard are kept. The keyboard's
        // animation is dispatched apart from the insets above and would reach the frame's Compose
        // layers anyway: from Android 15 (edge to edge) they then counted the keyboard and the
        // status bar a second time, so the quick-add sheet grew by the keyboard's height and a
        // list's header slid down after typing (1.24.0). Stopped here, no child sees them.
        ViewCompat.setWindowInsetsAnimationCallback(findViewById(R.id.root), object : WindowInsetsAnimationCompat.Callback(WindowInsetsAnimationCompat.Callback.DISPATCH_MODE_STOP) {
            override fun onProgress(insets: WindowInsetsCompat, running: MutableList<WindowInsetsAnimationCompat>) = insets
        })
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            private var leftSwipe = false
            private var touchX = 0f

            // With the frame, the predictive back gesture previews the screen below (native-chrome-android D1).
            override fun handleOnBackStarted(backEvent: BackEventCompat) {
                menuBack.backStarted()
                leftSwipe = backEvent.swipeEdge == BackEventCompat.EDGE_LEFT
                touchX = backEvent.touchX
                if (!leftSwipe) return frame?.backStarted() ?: Unit
                frame?.yieldEdge()
                if (drawerMayMove() && frame?.sheetShown != true) pull.start(touchX)
            }
            override fun handleOnBackProgressed(backEvent: BackEventCompat) {
                touchX = backEvent.touchX
                if (leftSwipe) pull.move(touchX) else frame?.backProgress(backEvent.progress)
            }
            override fun handleOnBackCancelled() {
                if (leftSwipe) pull.cancel() else frame?.backCancelled()
                leftSwipe = false
            }
            override fun handleOnBackPressed() {
                val openDrawer = leftSwipe
                leftSwipe = false
                when {
                    // On a sign-in page reached from the app: back to the server. Reached at start
                    // (the wall answered the first page), back leaves the app as usual.
                    siteBar.visibility == View.VISIBLE && serverInHistory() -> backToServer()
                    frame?.closeSheet() == true -> pull.cancel()
                    // Give the phone drawer the gesture before traversing native or web history.
                    drawerMayMove() -> {
                        // The drag the page followed ends open; a page that followed none is asked as before.
                        val script = if (openDrawer) "${pull.committed(touchX)} || ${Bridge.ROOT_LEFT_SWIPE_SCRIPT}" else Bridge.CLOSE_PHONE_DRAWER_SCRIPT
                        askPageToHandleBack(script, { if (menuBack.leaves() && !openDrawer) moveTaskToBack(true) }, ::backInHistory)
                    }
                    else -> backInHistory()
                }
            }
        })
        // Added last, so it comes first while the app is locked.
        onBackPressedDispatcher.addCallback(this, lockBack)
        if (cold) OneShotPreDrawListener.add(root) { root.post { if (!isDestroyed) { created(hold = false); begin() } } }
        else begin()
    }

    override fun onStart() {
        super.onStart()
        // android-app-lock D2: before the first frame, so nothing of the page shows first.
        if (AppLock.locks(Prefs(this).appLock, AppLock.secure(this), awayAt, SystemClock.elapsedRealtime())) lock()
        // android-view-attachments D2: back from the viewer, its copy of the file goes.
        saver.returned()
    }

    private fun lock() {
        if (lockView.visibility == View.VISIBLE) return
        lockView.visibility = View.VISIBLE
        lockView.bringToFront()
        lockBack.isEnabled = true
        frame?.appLocked(true)
        coveredForAccessibility(true)
    }

    private fun unlock() {
        lockView.visibility = View.GONE
        lockBack.isEnabled = false
        coveredForAccessibility(false)
        frame?.appLocked(false)
    }

    /** Screen readers skip what the cover hides. */
    private fun coveredForAccessibility(covered: Boolean) {
        val root = findViewById<ViewGroup>(R.id.root)
        for (i in 0 until root.childCount) {
            val child = root.getChildAt(i)
            if (child !== lockView) child.importantForAccessibility =
                if (covered) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        }
    }

    /** The system prompt: a fingerprint or face, or the phone's PIN, pattern or password. */
    private fun askWhoHolds(done: (Boolean) -> Unit) {
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(getString(R.string.biometric_unlock_title))
            .setAllowedAuthenticators(BIOMETRIC_WEAK or DEVICE_CREDENTIAL)
            .build()
        try {
            BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = done(true)
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = done(false)
            }).authenticate(info)
        } catch (e: RuntimeException) {
            done(false)
        }
    }

    /** A cancelled prompt keeps the cover, whose button asks again. */
    private fun askToUnlock() {
        if (unlocking || lockView.visibility != View.VISIBLE) return
        // The screen lock was removed since: nothing could answer the prompt, so nobody is locked out.
        if (!AppLock.secure(this)) return unlock()
        unlocking = true
        askWhoHolds { ok -> unlocking = false; if (ok) unlock() }
    }

    override fun confirmAppLock(done: (Boolean) -> Unit) {
        if (!AppLock.secure(this)) return done(false)
        askWhoHolds(done)
    }

    /** android-app-lock D4: with the lock on, Android 13+ shows no picture of the app among the recent apps. */
    private fun hideFromRecents() {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!Prefs(this).appLock)
    }

    /** Whether the web view existed when the first frame was drawn, for the headless entry's test. */
    @VisibleForTesting
    var webAtFirstFrame: Boolean? = null
        private set

    /** The web view; with [hold] the launch screen stays until the page can be drawn. */
    private fun created(hold: Boolean) {
        web = WebView(this).apply {
            id = R.id.web
            overScrollMode = View.OVER_SCROLL_NEVER
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        findViewById<ViewGroup>(R.id.web_slot).addView(web)
        if (hold) holdLaunchScreen(firstFrame = true)
    }

    /** The first-run screen, or the page and what the launch asked for (a share, a link). */
    private fun begin() {
        if (Prefs(this).server == null) {
            // A share that arrives before a server is set waits for the first-run screen.
            if (isShare(intent)) pendingShare = intent
            setup.launch(Intent(this, SetupActivity::class.java))
        } else {
            start()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        ssoPending?.let { outState.putStringArray(STATE_SSO, arrayOf(it.verifier, it.challenge, it.state)) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Launchers opening an existing app task to deliver a legacy shortcut should remain underneath the panel.
        if (forwardCapture(intent)) { moveTaskToBack(true); return }
        // Before the web view (a link, a notification, a share at launch): it waits for it.
        if (started) handle(intent) else if (isShare(intent)) pendingShare = intent else setIntent(intent)
    }

    /** Third-party gesture launchers can only start the exported main activity. */
    private fun forwardCapture(intent: Intent?): Boolean {
        if (intent?.action != Intent.ACTION_VIEW || intent.data?.scheme != "opentodo-open" ||
            intent.getBooleanExtra(QuickAddPanelActivity.EXTRA_NO_OVERLAY, false)) return false
        val path = intent.data?.schemeSpecificPart.orEmpty()
        if (!QuickAddPanelActivity.accepts(path) || Prefs(this).server == null) return false
        startActivity(WidgetStore.openIntent(this, path).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return true
    }

    override fun onResume() {
        super.onResume()
        Focus.foreground = true
        bridge?.channel?.takeIf { it.connected }?.event("visible")
        // android-urgent-alarms D4: back from one urgent-alarm settings page, the next one (if any).
        if (urgentAsking) { urgentAsking = false; allowUrgentAlarms() }
        hideFromRecents()
        askToUnlock()
    }

    override fun onStop() {
        frame?.stopped()
        awayAt = AppLock.left(lockView.visibility == View.VISIBLE, SystemClock.elapsedRealtime())
        super.onStop()
    }

    override fun onPause() {
        hideFromRecents()
        frame?.paused()
        Focus.foreground = false
        bridge?.channel?.takeIf { it.connected }?.event("hidden")
        completionSound.release()
        // A login wall's or provider's session cookie survives the app being closed.
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        @Suppress("DEPRECATION")
        // UI_HIDDEN (20) is the app leaving the screen, not low memory: on a OnePlus 6 it came just
        // before onStop and took the picture the cold start keeps (native-chrome-android 3.2).
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW && level != android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            bridge?.channel?.takeIf { it.connected }?.event("memory-low")
            frame?.forgetPictures()
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // The frame is for windows under 600 dp: a fold opened, a split screen, a rotation.
        frame?.update()
    }

    /**
     * A hardware key the native screens do not use reaches the page, so the web app's shortcuts
     * work beside the tablet's native sidebar and lists as in a browser (native-tablet-android D4).
     */
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // On a tablet a key with Ctrl, Alt or Meta, and every key a native view leaves, is the web
        // app's: its shortcut registry is the one list of shortcuts (native-tablet-android D4).
        val toWeb = frame?.tablet == true && ::web.isInitialized && !web.hasFocus()
        if (toWeb && (event.isCtrlPressed || event.isAltPressed || event.isMetaPressed)) return web.dispatchKeyEvent(event)
        if (super.dispatchKeyEvent(event)) return true
        return toWeb && web.dispatchKeyEvent(event)
    }

    /** The frame's left-edge swipe comes first; the page gets a cancel for a touch the frame took. */
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.actionMasked == MotionEvent.ACTION_DOWN) { frameOwnsTouch = false; menuBack.touchDown() }
        if (ev.actionMasked == MotionEvent.ACTION_UP) menuBack.touchUp()
        if (frame?.touch(ev) == true) {
            if (!frameOwnsTouch) {
                frameOwnsTouch = true
                val cancel = MotionEvent.obtain(ev).apply { action = MotionEvent.ACTION_CANCEL }
                super.dispatchTouchEvent(cancel)
                cancel.recycle()
            }
            return true
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun onDestroy() {
        details?.reset()
        webMic?.let { try { it.deny() } catch (e: IllegalStateException) { /* already answered */ } }
        webMic = null
        mainThread.removeCallbacksAndMessages(null)
        io.shutdown()
        saver.close()
        if (running?.get() === this) running = null
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }

    private fun isShare(i: Intent?) = i?.action == Intent.ACTION_SEND || i?.action == Intent.ACTION_SEND_MULTIPLE

    /**
     * Keeps the launch screen up while the page loads (shell-first-paint). Nothing of the
     * activity covers the window's background, which is the launch screen. On Android 12
     * and later the system's splash screen stays as long as the first frame is held back
     * ([firstFrame]: only at a cold start, when that splash screen is showing).
     */
    @SuppressLint("ClickableViewAccessibility")
    private fun holdLaunchScreen(firstFrame: Boolean) {
        val h = LaunchHold(SystemClock.uptimeMillis())
        hold = h
        val root = findViewById<View>(R.id.root)
        root.background = null
        // Transparent, not INVISIBLE: an invisible web view is a hidden page, which runs no
        // animation frame, so the web app could never say it has drawn (shell-reveal-on-paint D2).
        web.alpha = 0f
        // A transparent view still takes touches and accessibility focus: nobody can tap or
        // hear the page under the launch screen before it shows.
        web.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        web.setOnTouchListener { _, _ -> true }
        if (firstFrame && Build.VERSION.SDK_INT >= 31) {
            root.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
                override fun onPreDraw(): Boolean {
                    if (hold === h) return false
                    root.viewTreeObserver.removeOnPreDrawListener(this)
                    return true
                }
            })
        }
        revealWhenDue(h)
    }

    /** The launch screen never outlasts its hold, whatever the page does. */
    private fun revealWhenDue(h: LaunchHold) {
        findViewById<View>(R.id.root).postDelayed({
            if (hold === h && !h.holds(SystemClock.uptimeMillis())) {
                // The cap is also the deadline of a page the server never answered: the copy or
                // the error screen follows the launch screen, never an empty web view.
                val waiting = answer.waiting()
                if (waiting != null) unanswered(web, waiting) else reveal()
            }
        }, h.remaining(SystemClock.uptimeMillis()))
    }

    /** The launch screen goes: the root gets its colour and the bars asked for meanwhile, and the web view shows. */
    @SuppressLint("ClickableViewAccessibility") // Clears the hold's touch block; it handles no click.
    private fun reveal() {
        val h = hold ?: return
        if (isDestroyed) return
        h.show()
        hold = null
        findViewById<View>(R.id.root).setBackgroundResource(R.color.background)
        heldBars?.let { setSystemBars(it) }
        heldBars = null
        web.alpha = 1f
        web.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        web.setOnTouchListener(null)
    }

    /** Sets the web view up once per server, then opens the launch intent; [replay] false skips the intent (a rebuilt web view). */
    @SuppressLint("SetJavaScriptEnabled")
    private fun start(replay: Boolean = true) {
        val server = Prefs(this).server ?: return
        if (!started || origin != server) {
            origin = server
            started = true
            shell = ShellStore.open(File(filesDir, "shell-cache"), server)
            serveOffline = ShellCache.openFromCache(offline = !online(), hasShell = shell?.hasShell() == true)
            offlineRetried = false
            shellRefreshStarted = false
            flow = SignInFlow(server)
            WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
            web.settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                setSupportMultipleWindows(false)
                setGeolocationEnabled(true)
                // Pinch to zoom in the web view (off by default). The page's viewport still
                // decides, so the Appearance "Allow pinch zoom" switch (user-scalable=no) turns
                // it off; the on-screen +/- buttons stay hidden.
                builtInZoomControls = true
                displayZoomControls = false
                // text-size D3: the web view's own text zoom (the system font scale) stays until
                // the page says it applies the scale itself (textScaleApplied), so an older
                // server's web app keeps the system text size.
                systemTextZoom = textZoom
                userAgentString = "$userAgentString OpenTodoAndroid/${BuildConfig.VERSION_NAME}"
            }
            web.webViewClient = Client()
            web.webChromeClient = Chrome()
            // A download: a file of the server is fetched and saved; another site's is a foreign link.
            web.setDownloadListener { url, userAgent, disposition, mimeType, _ ->
                answer.answered()
                saver.download(url, origin, userAgent, disposition, mimeType) { if (Bridge.safeExternal(it)) openExternal(it) }
            }
            bridge = Bridge(this, server, this).also { it.install(web) }
            details = bridge?.channel?.let(::DetailNavigation)
            running = java.lang.ref.WeakReference(this)
            bridge?.let { b -> frame?.attach(b, server) { web } }
            HiddenRun.schedulePeriodic(this)
            QuickAddNotification.restore(this)
        }
        if (!replay) return
        val share = pendingShare
        pendingShare = null
        handle(share ?: intent)
    }

    private fun handle(intent: Intent?) {
        details?.cancel()
        val base = origin ?: return
        when {
            intent?.action == ACTION_CHANGE_SERVER -> { if (web.url == null) load("$base/"); confirmChangeServer() }
            isShare(intent) -> share(intent!!)
            intent?.action == Intent.ACTION_VIEW && intent.data?.scheme == SystemSignIn.CALLBACK_SCHEME ->
                finishSystemSignIn(intent.data.toString(), base)
            intent?.action == Intent.ACTION_VIEW && intent.data?.scheme == "opentodo-open" -> {
                // Pause and Resume only with the token of the Focus notification (any app can open this).
                val path = Focus.authorize(this, intent.data?.schemeSpecificPart.orEmpty(), intent)
                if (openDetail(base, path)) {
                    // A tablet drawer left open in the background would consume the first Back.
                    frame?.closeDrawer()
                    return
                }
                val route = if (path.startsWith("/") && !path.startsWith("//")) path else "/"
                val editor = intent.getStringExtra(QuickAddPanelActivity.EDITOR_LINE)
                intent.removeExtra(QuickAddPanelActivity.EDITOR_LINE)
                val line = if (editor != null && QuickAddPanelActivity.accepts(route)) {
                    try { ShellQuickAddLine.parse(editor) } catch (_: ContractException) { null }
                } else null
                // A panel draft must reach the editor. Plain Add task still uses the native sheet (#3596).
                val cold = web.url == null
                val addRoute = WidgetStore.addRoute(route)
                if (line == null && (route == ReminderSchedule.QUICK_ADD_PATH || addRoute != null) && frame?.addFromOutside(cold, addRoute) == true) {
                    if (cold) load("$base/")
                    return
                }
                val ch = bridge?.channel
                if (line != null && ch != null) {
                    if (SignInFlow.originOf(web.url.orEmpty()) != base) {
                        ch.disconnect()
                        load("$base/")
                    }
                    ch.intent("quick-add", ShellQuickAdd(line = line, open = true).toJson()) { answer ->
                        if (answer is SurfaceChannel.Answer.Failed && origin == base && !isDestroyed) load(base + route)
                    }
                } else load(base + route)
            }
            web.url == null -> load("$base/")
        }
    }

    // WebView can skip history entries pushed without a touch inside the page. A widget tap is
    // such a navigation. With no native frame handling Back, let the page take exactly one step.
    private fun backFromDetail(): Boolean {
        val path = details?.opened ?: return false
        val base = origin ?: return false
        if (web.url != base + path) return false
        val history = web.copyBackForwardList()
        if (history.currentIndex < 1 || SignInFlow.originOf(history.getItemAtIndex(history.currentIndex - 1).url) != base) return false
        val channel = bridge?.channel?.takeIf { it.connected } ?: return false
        channel.intent("back") {}
        return true
    }

    /** A link can reuse only this server's foreground page, never a login wall or an error. */
    private fun openDetail(base: String, path: String): Boolean {
        val page = details ?: return false
        if (mainFrameFailed || lockView.visibility == View.VISIBLE || siteBar.visibility == View.VISIBLE ||
            frame?.quickAdd?.shown == true || SignInFlow.originOf(web.url.orEmpty()) != base) return false
        return page.open(path) {
            if (!isDestroyed && !isFinishing && page === details && origin == base && SignInFlow.originOf(web.url.orEmpty()) == base) load(base + path)
        }
    }

    /** OpenTodo's own single sign-on: in a Custom Tab when the server announces it, otherwise in the web view as before. */
    private fun beginSystemSignIn(start: String, base: String) {
        io.execute {
            val (status, body) = SystemSignIn.askServer(base) { ClientCerts.secure(this, it) }
            runOnUiThread {
                // No browser to name (none installed, none default): the old way, in the web view.
                val browser = if (SystemSignIn.supported(body)) signInBrowser() else null
                if (!SystemSignIn.opensBrowser(status, body, browser)) { load(start); return@runOnUiThread }
                val p = SystemSignIn.pending()
                // A Custom Tab where the browser has them, without the AndroidX browser library:
                // the session extra is all the protocol asks for; other browsers open a page.
                // Sent to that one browser: another app handling https links never sees it.
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(SystemSignIn.startUrl(base, p, SystemSignIn.isLink(start))))
                    .addCategory(Intent.CATEGORY_BROWSABLE)
                    .setPackage(browser)
                    .putExtras(Bundle().apply { putBinder("android.support.customtabs.extra.SESSION", null) })
                try { startActivity(intent); ssoPending = p } catch (e: ActivityNotFoundException) { load(start) }
            }
        }
    }

    /** The browser single sign-on opens in (SystemSignIn.browserFor), by package name, or null. */
    private fun signInBrowser(): String? {
        val pm = packageManager
        val view = Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE)
        val browsers = pm.queryIntentActivities(view, PackageManager.MATCH_ALL).map { it.activityInfo.packageName }.distinct().filter { it != packageName }
        // Without a default browser this resolves to the chooser ("android", or a maker's own
        // screen), which is no browser: only a package that handles the address counts.
        val default = pm.resolveActivity(view, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
            ?.takeIf { it in browsers }
        val tabs = browsers.filter { pm.resolveService(Intent(SystemSignIn.CUSTOM_TABS_SERVICE).setPackage(it), 0) != null }.toSet()
        return SystemSignIn.browserFor(default, browsers, tabs)
    }

    /**
     * The browser came back. A code is redeemed by a page of the server, so the session cookie
     * lands in the web view; an error code shows on the sign-in screen; anything else (another
     * app's link, a sign-in this app did not start) changes nothing.
     */
    private fun finishSystemSignIn(callback: String, base: String) {
        val p = ssoPending
        val outcome = if (p == null) SystemSignIn.Outcome.Invalid else SystemSignIn.outcome(callback, p.state)
        // Only the answer to this sign-in ends it: another app opening opentodo://sso with any
        // other state leaves the pending sign-in as it was.
        if (SystemSignIn.ends(outcome)) ssoPending = null
        when (val next = SystemSignIn.finish(outcome, SignInFlow.originOf(web.url ?: "") == base)) {
            is SystemSignIn.Finish.Redeem -> web.evaluateJavascript(SystemSignIn.redeemScript(next.code, p!!.verifier), null)
            is SystemSignIn.Finish.RedeemAfterLoad -> { pendingRedeemScript = SystemSignIn.redeemScript(next.code, p!!.verifier); load("$base/") }
            is SystemSignIn.Finish.ShowError -> load(SystemSignIn.errorUrl(base, next.code))
            // Cancel on the confirmation page, or another sign-in's answer: the screen stays as it was.
            SystemSignIn.Finish.Stay -> if (web.url == null) load("$base/")
        }
    }

    // Shares: text and links as the capture screen's address, files as the extension's `opentodo-files` message.
    private fun share(intent: Intent) {
        val base = origin ?: return
        val uris: List<Uri> = when (intent.action) {
            Intent.ACTION_SEND_MULTIPLE -> intentUris(intent)
            else -> listOfNotNull(intentUri(intent))
        }
        val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
        val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
        if (uris.isEmpty()) { pendingFilesScript = null; load(base + ShareMapper.path(subject, text, false)); return }
        io.execute {
            val script = filesMessage(uris)
            runOnUiThread {
                pendingFilesScript = script
                load(base + ShareMapper.path(subject, text, script != null))
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun intentUri(i: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableExtra(Intent.EXTRA_STREAM)

    @Suppress("DEPRECATION")
    private fun intentUris(i: Intent): List<Uri> =
        (if (Build.VERSION.SDK_INT >= 33) i.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableArrayListExtra(Intent.EXTRA_STREAM)) ?: emptyList()

    /** Reads the shared files within the limits into the message the capture screen accepts once. */
    private fun filesMessage(uris: List<Uri>): String? {
        data class Meta(val uri: Uri, val name: String, val size: Long, val type: String)
        val metas = uris.take(ShareMapper.MAX_FILES * 2).map { uri ->
            var name = "file"
            var size = -1L
            try {
                contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                    if (c.moveToFirst()) {
                        c.getString(0)?.let { name = it }
                        if (!c.isNull(1)) size = c.getLong(1)
                    }
                }
            } catch (e: Exception) { /* unreadable: left out below */ }
            Meta(uri, name, size, contentResolver.getType(uri) ?: "application/octet-stream")
        }
        val files = JSONArray()
        for (i in ShareMapper.accept(metas.map { it.size })) {
            val m = metas[i]
            val bytes = try { contentResolver.openInputStream(m.uri)?.use { it.readBytes() } } catch (e: Exception) { null } ?: continue
            if (bytes.size > ShareMapper.MAX_FILE_BYTES) continue
            files.put(JSONObject().put("name", m.name).put("type", m.type).put("data", "data:${m.type};base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)))
        }
        if (files.length() == 0) return null
        val message = JSONObject().put("type", "opentodo-files").put("files", files)
        // Posted until the capture screen says it took it (like the extension's injected script).
        return "(function(){var m=$message,n=0;function post(){if(document.documentElement.dataset.opentodoFiles==='received'||n++>80)return;" +
            "window.postMessage(m,location.origin);setTimeout(post,250)}post()})();"
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            // The main frame stays on the server, and on another origin only inside a sign-in
            // flow (a login wall, single sign-on: SignInFlow); everything else opens outside.
            // A redirect is the server's answer; its target is a request of its own.
            if (request.isForMainFrame && request.isRedirect) answer.answered()
            val base = origin
            if (request.isForMainFrame && base != null && SystemSignIn.isStart(url.toString(), base)) {
                beginSystemSignIn(url.toString(), base)
                return true
            }
            val f = flow
            val stays = if (request.isForMainFrame && f != null) f.decide(url.toString(), request.isRedirect, request.hasGesture()) == SignInFlow.Decision.STAY
            else Bridge.originOf(url) == origin
            if (stays) return false
            if (request.isForMainFrame && request.isRedirect) {
                // A redirect the flow refuses (a sign-in that timed out or was left): never the
                // browser, where the session would land outside the app, and never a blank screen.
                showError(getString(R.string.error_sign_in), signIn = true)
                return true
            }
            if (Bridge.safeExternal(url.toString())) openExternal(url.toString())
            return true
        }

        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            val url = request.url.toString()
            if (SignInFlow.originOf(url) != origin) return null
            // A file of the page means the server answered its document. Unlike the page becoming
            // visible, it needs no drawing, which the cold start's pre-draw listener holds back.
            if (!request.isForMainFrame) answer.answered()
            val copy = fromCopy(request)
            if (copy == null && request.isForMainFrame) watchAnswer(view, url)
            return copy
        }

        override fun onPageCommitVisible(view: WebView, url: String?) {
            answer.answered()
        }

        /** Every page change, also one without a new document. */
        override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
            menuBack.pageChanged()
        }

        override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
            // Every page starts with the web view's own text zoom until it applies the scale (text-size D3).
            view.settings.textZoom = Bridge.TextZoom.of(applied = false, system = systemTextZoom)
            // A new document has a new channel port: what the shell sends waits for it to speak.
            details?.reset()
            bridge?.channel?.disconnect()
            pull.pageGone()
            frame?.pageStarted()
            mainFrameFailed = false
            errorView.visibility = View.GONE
            if (url == null) return
            flow?.started(url)
            showSite(url)
        }

        override fun onPageFinished(view: WebView, url: String?) {
            answer.answered()
            // The page is in the document: the launch screen goes as soon as it can be drawn,
            // and soon after in any case. A failed first try is not a page; its retry or the
            // error screen follows.
            val h = hold
            if (h != null && !mainFrameFailed) {
                h.loaded(SystemClock.uptimeMillis())
                revealWhenDue(h)
                view.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
                    override fun onComplete(requestId: Long) { runOnUiThread { reveal() } }
                })
            }
            if (url == null || SignInFlow.originOf(url) != origin) return
            // Back on the server, perhaps through a login wall: keep its cookies now, and keep the
            // sign-in pages out of the back history.
            CookieManager.getInstance().flush()
            if (cameFromSignIn) { cameFromSignIn = false; view.clearHistory() }
            if (!mainFrameFailed) clientCertAsked = false
            if (!mainFrameFailed && !serveOffline) scheduleShellRefresh()
            // The code and its verifier go only to a page of the server that loaded: a login
            // wall on another origin returned above, and a failed load drops them.
            pendingRedeemScript?.let {
                pendingRedeemScript = null
                if (!mainFrameFailed && SignInFlow.originOf(url) == origin) view.evaluateJavascript(it, null)
            }
            val script = pendingFilesScript ?: return
            if (Uri.parse(url).path == "/share") {
                pendingFilesScript = null
                view.evaluateJavascript(script, null)
            }
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (!request.isForMainFrame) return
            answer.answered()
            mainFrameFailed = true
            val url = request.url?.toString() ?: return showError(getString(R.string.error_offline))
            val store = shell
            // One more try. With a saved copy, that try is served from the phone. On https (or
            // localhost) the first failure is often the service worker not running yet, so the
            // second navigation is the one it answers.
            if (!offlineRetried && ShellCache.networkError(error.errorCode) && store != null && store.hasShell()) {
                offlineRetried = true
                serveOffline = true
                view.post { if (!isDestroyed) view.loadUrl(url) }
                return
            }
            val base = origin
            if (!offlineRetried && ShellCache.networkError(error.errorCode) && base != null && ShellCache.serviceWorkerOrigin(base)) {
                offlineRetried = true
                view.post { if (!isDestroyed) view.loadUrl(url) }
                return
            }
            retryUrl = url
            showError(getString(if (clientCertAsked) R.string.error_client_cert else R.string.error_offline))
        }

        // #2715 (android-client-certificates D2): the certificate chosen for the host, else Android's
        // picker; cancelled, the failed load that follows says why instead of "offline".
        override fun onReceivedClientCertRequest(view: WebView, request: ClientCertRequest) {
            clientCertAsked = true
            ClientCerts.answer(this@MainActivity, this@MainActivity, request)
        }

        override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
            // Never bypassed: an untrusted certificate is the operator's to fix (native-shells D3).
            answer.answered()
            handler.cancel()
            showError(getString(R.string.error_untrusted))
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // The web view's render process was killed (usually the system reclaiming memory).
            // Returning true stops the system from killing the whole app; we replace the dead
            // view and reload so the app recovers instead of showing a blank page. Local data
            // lives in IndexedDB on disk and survives, so nothing unsynced is lost.
            if (view === web && !isDestroyed) rebuildWeb()
            return true
        }
    }

    /** Replaces the web view after its render process died, and reopens the page it showed. */
    private fun rebuildWeb() {
        details?.reset()
        pull.pageGone()
        val parent = web.parent as? ViewGroup ?: return
        val last = web.url
        val index = parent.indexOfChild(web)
        val params = web.layoutParams
        parent.removeView(web)
        web.destroy()
        // The dead view's page is no longer asked for.
        answer.answered()
        web = WebView(this).apply { id = R.id.web; overScrollMode = View.OVER_SCROLL_NEVER; layoutParams = params }
        parent.addView(web, index)
        // A new web view: re-run the one-time setup (settings, clients, the bridge), then the page
        // it showed. Not the launch intent: a share or an opentodo-open link would be replayed.
        started = false
        start(replay = false)
        val base = origin ?: return
        load(RenderRecovery.reloadUrl(last, base))
    }

    private inner class Chrome : WebChromeClient() {
        override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            fileCallback?.onReceiveValue(null)
            fileCallback = callback
            // Not params.createIntent(): its type filter (from the input's accept list) greys out
            // .csv/.sqlite on devices that don't know those extensions. Offer every openable file.
            val files = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = FilePick.TYPE
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, FilePick.allowMultiple(params.mode))
            }
            photoFile = null
            // A phone without a camera app: the chooser leaves the camera out by itself.
            val camera = if (FilePick.offersCamera(params.acceptTypes)) cameraIntent() else null
            val intent = if (camera == null) files else Intent.createChooser(files, null).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
            return try { chooser.launch(intent); true } catch (e: ActivityNotFoundException) { fileCallback = null; photoFile = null; false }
        }

        override fun onPermissionRequest(request: PermissionRequest) {
            val resources = WebMicrophone.grant(origin, request.origin?.let { Bridge.originOf(it) }, request.resources)
            if (resources == null) { request.deny(); return }
            if (micAllowed()) { grantQuietly(request, resources); return }
            // The system dialog pauses the web view, which may cancel this request. Keep it, ask
            // Android, and grant it when the answer arrives; a cancelled one is ignored.
            webMic?.let { grantQuietly(it, null) }
            webMic = request
            askMicrophone { granted ->
                val pending = webMic
                webMic = null
                if (pending == null) return@askMicrophone
                if (granted) grantQuietly(pending, resources) else grantQuietly(pending, null)
            }
        }

        override fun onPermissionRequestCanceled(request: PermissionRequest) {
            if (webMic === request) webMic = null
        }

        // "Use my location" (android-location-and-map): the server's page gets the position once
        // Android allows location; any other origin, and the Play build, are refused without a
        // prompt. Never retained, so the web view asks again and a later refusal in the
        // system settings holds.
        override fun onGeolocationPermissionsShowPrompt(requestOrigin: String?, callback: GeolocationPermissions.Callback) {
            if (!WebLocation.allowed(BuildConfig.PLAY_BUILD, origin, requestOrigin)) { callback.invoke(requestOrigin, false, false); return }
            requestLocationPermission { granted -> callback.invoke(requestOrigin, granted, false) }
        }
    }

    private fun micAllowed() =
        ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    /** Grant `resources`, or refuse when it is null. A request the web view already closed is ignored. */
    private fun grantQuietly(request: PermissionRequest, resources: Array<String>?) {
        try {
            if (resources == null) request.deny() else request.grant(resources)
        } catch (e: IllegalStateException) { /* already answered or cancelled */ }
    }

    /** Asks Android once. A prompt already on screen answers every waiter when it closes. */
    private fun askMicrophone(done: (Boolean) -> Unit) {
        if (micAllowed()) { done(true); return }
        val waiting = micDone
        micDone = { granted -> waiting?.invoke(granted); done(granted) }
        if (waiting != null) return
        micPermission.launch(Manifest.permission.RECORD_AUDIO)
    }

    override fun requestMicrophone(done: (Boolean) -> Unit) = askMicrophone(done)

    /** The site bar: the host of a page of another origin (a sign-in page), since the web view has no address bar. */
    private fun showSite(url: String) {
        val o = SignInFlow.originOf(url)
        val foreign = o != null && o != origin
        if (foreign) cameFromSignIn = true
        siteBar.visibility = if (foreign) View.VISIBLE else View.GONE
        // The capture screen of a share is the page's own, without the shell (#3527): the frame
        // and a launch's native list step aside, or they would cover it and wait for a shell.
        frame?.serverPage(!foreign && !ShareMapper.isCapturePage(url))
        if (foreign) siteHost.text = getString(R.string.site_bar_host, SignInFlow.hostOf(url))
    }

    /** Opens a page of the server; its wall's redirect then starts a sign-in flow, whatever page showed before. */
    private fun load(url: String) {
        details?.reset()
        flow?.started(url)
        web.loadUrl(url)
    }

    private fun serverInHistory(): Boolean {
        val list = web.copyBackForwardList()
        return (0 until list.currentIndex).any { i -> list.getItemAtIndex(i)?.url?.let { SignInFlow.originOf(it) } == origin }
    }

    private fun backInHistory() {
        when {
            siteBar.visibility != View.VISIBLE && frame?.canGoBack() == true -> frame?.back()
            siteBar.visibility != View.VISIBLE && backFromDetail() -> {}
            siteBar.visibility != View.VISIBLE && ::web.isInitialized && web.canGoBack() -> web.goBack()
            siteBar.visibility != View.VISIBLE && ::web.isInitialized -> askPageToHandleBack(Bridge.ROOT_LEAVE_SCRIPT, { menuBack.asked(held = true) }) { menuBack.asked(held = false); moveTaskToBack(true) }
            else -> moveTaskToBack(true)
        }
    }

    /** The page on screen has a phone drawer to move. */
    private fun drawerMayMove(): Boolean = siteBar.visibility != View.VISIBLE && ::web.isInitialized && frame?.tablet != true

    /**
     * Runs [script] in the server's own page: only that one hears of a finger or of Back, never a sign-in page of
     * another site. The document itself is asked, since the web view's address may already be the next page's.
     */
    private fun inServerPage(script: String, answer: (String?) -> Unit) {
        val server = origin
        if (!::web.isInitialized || server == null) return answer(null)
        web.evaluateJavascript(Bridge.onlyOn(server, script)) { answer(it) }
    }

    private val menuBack = MenuBack()

    /** The page's drawer under the finger (drawer-follows-finger). */
    private val pull = DrawerPull(
        ask = { script, answer -> inServerPage(script) { answer(Bridge.rootBackHandled(it)) } },
        toCss = { x -> (x - findViewById<View>(R.id.root).paddingLeft) / resources.displayMetrics.density },
        later = { ms, r -> mainThread.postDelayed(r, ms) },
        never = { r -> mainThread.removeCallbacks(r) },
    )

    /** Lets the page take Back, then [taken] runs; [otherwise] if it declines, is older or does not answer in time. */
    private fun askPageToHandleBack(script: String, taken: () -> Unit, otherwise: () -> Unit) {
        var decided = false
        val fallback = Runnable { if (!decided) { decided = true; otherwise() } }
        web.postDelayed(fallback, Bridge.ROOT_BACK_WAIT_MS)
        inServerPage(script) { answer ->
            if (decided) return@inServerPage
            web.removeCallbacks(fallback)
            if (Bridge.rootBackHandled(answer)) {
                decided = true
                frame?.backCancelled()
                taken()
            } else fallback.run()
        }
    }

    /** Leaves a sign-in page: the flow ends and the server opens again (its wall may ask again). */
    private fun backToServer() {
        val base = origin ?: return
        flow?.end()
        // The sign-in page stays until the server's comes: no drag goes on in it.
        pull.pageGone()
        siteBar.visibility = View.GONE
        load("$base/")
    }

    /** The copy's answer to a request of the server while the copy is served, or null for the network. */
    private fun fromCopy(request: WebResourceRequest): WebResourceResponse? {
        if (!serveOffline) return null
        return ShellCopy.answer(shell ?: return null, request)
    }

    /**
     * android-unreachable-server: a page of the server went to the network (called off the main
     * thread). Only while the launch screen holds: a home address seen from another network may
     * never answer, and the system gives up only after minutes. With a copy the app opens from it
     * after [ShellCache.COPY_DEADLINE_MS]; the launch screen's cap is the deadline in any case.
     */
    private fun watchAnswer(view: WebView, url: String) {
        val t = answer.asked(url, holding = hold != null) ?: return
        if (shell?.hasShell() != true) return
        mainThread.postDelayed({ if (hold != null && answer.due(t)) unanswered(view, url) }, ShellCache.COPY_DEADLINE_MS)
    }

    private fun unanswered(view: WebView, url: String) {
        if (isDestroyed || view !== web) return
        answer.answered()
        // Before the stop: the stopped load's own callbacks must not end the launch screen.
        mainFrameFailed = true
        view.stopLoading()
        val store = shell
        val base = origin
        when (ShellCache.whenUnanswered(hasCopy = store?.hasShell() == true, servingCopy = serveOffline)) {
            ShellCache.Unanswered.OPEN_COPY -> {
                offlineRetried = true
                serveOffline = true
                // The same hold, so the pre-draw listener of a cold start keeps holding the first frame.
                hold?.let { h ->
                    h.extend(SystemClock.uptimeMillis())
                    revealWhenDue(h)
                }
                view.loadUrl(if (store != null && base != null) ShellCache.copyUrl(url, base, store.paths()) else url)
            }
            ShellCache.Unanswered.SHOW_ERROR -> {
                retryUrl = url
                showError(getString(R.string.error_offline))
            }
        }
    }

    /** After a real page from the server: refresh the phone's copy, once, off the main thread. */
    private fun scheduleShellRefresh() {
        if (shellRefreshStarted) return
        val base = origin ?: return
        val store = shell ?: return
        if (io.isShutdown) return
        shellRefreshStarted = true
        val cookies = CookieManager.getInstance().getCookie(base)
        io.execute {
            if (!ShellCache.refresh(base, cookies, store) { ClientCerts.secure(this, it) }) shellRefreshStarted = false
        }
    }

    private fun online(): Boolean {
        val cm = getSystemService(ConnectivityManager::class.java) ?: return true
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    /** [signIn]: offer "Sign in here" (a fresh sign-in flow from the server's address) instead of "Try again". */
    private fun showError(message: String, signIn: Boolean = false) {
        reveal()
        frame?.endColdStart()
        errorText.text = message
        findViewById<View>(R.id.sign_in).visibility = if (signIn) View.VISIBLE else View.GONE
        findViewById<View>(R.id.retry).visibility = if (signIn) View.GONE else View.VISIBLE
        errorView.visibility = View.VISIBLE
    }

    private fun confirmChangeServer() {
        reveal()
        // A client certificate chosen for this server can be forgotten on its own (android-client-certificates D4).
        val certKey = origin?.let { ClientCerts.keyOf(it) }?.takeIf { ClientCerts.alias(this, it) != null }
        AlertDialog.Builder(this)
            .setTitle(R.string.change_server)
            .setMessage(R.string.change_server_confirm)
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.change_server) { _, _ -> forgetServer(); setup.launch(Intent(this, SetupActivity::class.java)) }
            .apply { if (certKey != null) setNeutralButton(R.string.client_cert_forget) { _, _ -> forgetCertificate(certKey) } }
            .show()
    }

    /** "Forget certificate": the next request of the server asks again, in the picker. */
    private fun forgetCertificate(key: String) {
        ClientCerts.forget(this, key)
        WebView.clearClientCertPreferences { if (!isDestroyed) web.reload() }
    }

    /** "Change server": the old server's storage, schedule, location reminders, widget data, push registration and stored key go. */
    private fun forgetServer() {
        details?.reset()
        web.loadUrl("about:blank")
        WebStorage.getInstance().deleteAllData()
        CookieManager.getInstance().removeAllCookies(null)
        web.clearCache(true)
        web.clearHistory()
        Scheduler.clear(this)
        Geofences.clear(this)
        Focus.clear(this)
        NotificationManagerCompat.from(this).cancelAll()
        WidgetStore.clear(this)
        BiometricKeyStore.forget(this)
        ClientCerts.forget(this)
        Push.forget(this)
        HiddenRun.cancel(this)
        shell?.clear()
        ShellStore.clearAll(File(filesDir, "shell-cache"))
        shell = null
        serveOffline = false
        shellRefreshStarted = false
        Prefs(this).clearServerData(keepServer = false)
        WidgetStore.redraw(this)
        started = false
        origin = null
    }

    // Bridge.Host

    override fun addToPhone(place: AddToPhone.Place, done: (Boolean) -> Unit) = AddToPhone.ask(this, place, done)

    override fun requestNotificationPermission(done: (Boolean) -> Unit) {
        if (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED) {
            done(NotificationManagerCompat.from(this).areNotificationsEnabled())
            return
        }
        permissionDone = done
        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    /** Fine and coarse together (Android 12 lets the user choose approximate). */
    override fun requestLocationPermission(done: (Boolean) -> Unit) {
        if (Geofences.foreground(this)) return done(true)
        // A second request while Android is asking (the page and location reminders) waits for the same answer.
        locationDone?.let { first -> locationDone = { granted -> first(granted); done(granted) }; return }
        locationDone = done
        locationPermission.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
    }

    /** A request of its own after the foreground one, as Android 11+ requires; before Android 10 fine location covers it. */
    override fun requestBackgroundLocation(done: (Boolean) -> Unit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || Geofences.background(this)) return done(Geofences.background(this))
        backgroundDone = done
        backgroundPermission.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
    }

    /** The system's "Alarms & reminders" page for the app; a device without it gets the app's own settings page. */
    override fun openAlarmSettings() {
        openSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, 31) // inexact alarms stay when neither page opens
    }

    /**
     * android-reminders-on-time: the app's details page, where Android 12+ keeps App battery usage
     * (Unrestricted); the direct exemption dialog is reserved by Google Play, so it is never used.
     */
    override fun openBatterySettings() {
        openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, 1)
    }

    /** The system page [action] for this app (from API [minSdk]), else the app's own settings page; whether one opened. */
    private fun openSettings(action: String, minSdk: Int): Boolean {
        if (Build.VERSION.SDK_INT < minSdk) return false
        val app = Uri.parse("package:$packageName")
        for (intent in listOf(Intent(action, app), Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app))) {
            try { startActivity(intent); return true } catch (e: ActivityNotFoundException) { /* the next one */ }
        }
        return false
    }

    /**
     * android-urgent-alarms D4: creates the Urgent reminders channel (so its Do Not Disturb
     * override can be set before the first alarm) and opens the page for what urgent reminders
     * still lack, at most once per device each, and the next one when the user comes back (onResume).
     */
    override fun allowUrgentAlarms() {
        Notifier.ensureUrgentChannel(this)
        val prefs = Prefs(this)
        val fullScreen = Build.VERSION.SDK_INT < 34 || getSystemService(android.app.NotificationManager::class.java).canUseFullScreenIntent()
        val page = UrgentAlarms.nextAsk(Build.VERSION.SDK_INT, Scheduler.canExact(this), fullScreen,
            prefs.urgentAsked(UrgentAlarms.EXACT), prefs.urgentAsked(UrgentAlarms.FULL_SCREEN)) ?: return
        val opened = if (page == UrgentAlarms.EXACT) openSettings(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, 31)
            else openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, 34)
        // Only a page that opened counts as asked, and only then may the next one follow on return.
        if (!opened) return
        prefs.markUrgentAsked(page)
        urgentAsking = true
    }

    private fun prompt(cipher: javax.crypto.Cipher, title: Int, done: (javax.crypto.Cipher?) -> Unit) {
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle(getString(title))
            .setNegativeButtonText(getString(R.string.biometric_use_passphrase))
            .setAllowedAuthenticators(BIOMETRIC_STRONG)
            .build()
        BiometricPrompt(this, ContextCompat.getMainExecutor(this), object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = done(result.cryptoObject?.cipher)
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = done(null)
        }).authenticate(info, BiometricPrompt.CryptoObject(cipher))
    }

    override fun biometricStore(key: ByteArray, done: (Boolean) -> Unit) {
        val cipher = try { BiometricKeyStore.encryptCipher() } catch (e: Exception) { return done(false) }
        prompt(cipher, R.string.biometric_enable_title) { c ->
            if (c == null) { BiometricKeyStore.forget(this); done(false) } else { BiometricKeyStore.save(this, c, key); done(true) }
        }
    }

    override fun biometricRead(done: (ByteArray?) -> Unit) {
        val cipher = try { BiometricKeyStore.decryptCipher(this) } catch (e: Exception) { null } ?: return done(null)
        prompt(cipher, R.string.biometric_unlock_title) { c -> done(c?.let { BiometricKeyStore.open(this, it) }) }
    }

    /**
     * The status and navigation bars take the theme's bar colour: the window draws edge to
     * edge, so the root's background shows behind them (and the bar colours of older
     * Android versions are set too); the icons are light or dark to stay legible.
     */
    override fun setSystemBars(bars: SystemBars) {
        // Under the launch screen nothing of the activity shows: the bars come with the page.
        if (hold != null) { heldBars = bars; return }
        findViewById<View>(R.id.root).setBackgroundColor(bars.color)
        if (Build.VERSION.SDK_INT < 35) {
            @Suppress("DEPRECATION")
            window.statusBarColor = bars.color
            @Suppress("DEPRECATION")
            window.navigationBarColor = bars.color
        }
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = !bars.lightIcons
        controller.isAppearanceLightNavigationBars = !bars.lightIcons
    }

    override fun saveFile(json: String, done: (String) -> Unit) = saver.chunk(json, done)

    /** On the web view, so it follows the phone's touch-feedback setting and needs no permission. */
    override fun haptic(constant: Int) {
        if (::web.isInitialized) web.performHapticFeedback(constant)
    }

    override fun playCompletionSound() {
        if (hasWindowFocus()) completionSound.play(this)
    }

    /**
     * shell-reveal-on-paint D2: the web app has drawn its first frame, so the launch screen goes
     * without waiting for the page's load. The load and the cap still end it for an older web app.
     */
    override fun painted() {
        if (!mainFrameFailed) reveal()
    }

    /** text-size D3: the page scales its root by the system font scale, so the web view must not enlarge text again. */
    override fun textScaleApplied() {
        web.settings.textZoom = Bridge.TextZoom.of(applied = true, system = systemTextZoom)
    }

    override fun openNotificationActions() {
        startActivity(Intent(this, NotificationActionsActivity::class.java))
    }

    /** One link screen at a time; a device where nothing answers the link has no distributor to ask. */
    override fun pushLink(done: (Boolean, String?) -> Unit) {
        if (pushLinkDone != null || isFinishing || isDestroyed) return done(false, null)
        pushLinkDone = done
        try {
            pushLinkScreen.launch(Push.linkIntent())
        } catch (e: ActivityNotFoundException) {
            pushLinkDone = null
            done(false, null)
        }
    }

    override fun openExternal(url: String) {
        if (!Bridge.externalLink(url)) return
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e: ActivityNotFoundException) {
            // A `geo:` point without a maps app opens on openstreetmap.org; anything else, nothing can open.
            val map = WebLocation.fallback(url) ?: return
            try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(map)).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e2: ActivityNotFoundException) { /* no browser either */ }
        }
    }

    /** app-links D6: the bridge checked the scheme against the viewer's list; the system picks the app. */
    override fun openAppLink(url: String) {
        try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (e: ActivityNotFoundException) { /* no app for it */ }
    }

    companion object {
        /** android-app-lock D2: when the app last left the screen unlocked, for this process; null until it did. */
        private var awayAt: Long? = null
        private var running: java.lang.ref.WeakReference<MainActivity>? = null

        /** Only borrow the connected engine of the current configured server document. */
        internal fun captureBridge(server: String): Bridge? = running?.get()?.let { app ->
            app.bridge?.takeIf {
                app.origin == server && SignInFlow.originOf(app.web.url.orEmpty()) == server && it.channel?.connected == true
            }
        }

        const val ACTION_CHANGE_SERVER = "app.opentodo.CHANGE_SERVER"
        private const val STATE_SSO = "sso_pending"
    }
}
