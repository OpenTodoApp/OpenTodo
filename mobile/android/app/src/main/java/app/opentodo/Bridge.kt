package app.opentodo

import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.opentodo.contract.Contract
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ThemeStore
import org.json.JSONArray
import org.json.JSONObject

/**
 * The bridge, version 1 (native-shells D5): a web message listener and a document-start
 * script, both restricted to the configured origin, so no other page sees
 * `window.opentodoShell`. The activity is the [Host] for what needs a screen (permission
 * prompts, the biometric prompt, the system browser); the hidden background run has none,
 * so it offers only reminders, widgets, geofences and push (and never asks for a permission,
 * turns on the quick-add notification, saves a file, gives haptic feedback or starts a distributor's screen). The hidden run passes [backgroundDone], which the
 * web app calls when it has synced and handed over (shell-reminders-on D4): only that run
 * lists the capability `background`.
 */
class Bridge(
    private val context: Context,
    private val origin: String,
    private val host: Host?,
    val channel: SurfaceChannel? = if (host != null) SurfaceChannel() else null,
    private val backgroundDone: ((String?) -> Unit)? = null,
) {
    interface Host {
        fun requestNotificationPermission(done: (Boolean) -> Unit)
        /**
         * shell-reminders-on D3: the system page where the user allows exact alarms (API 31+).
         * Only the web app's button leads here; handing over a schedule never does.
         */
        fun openAlarmSettings() {}
        /**
         * android-urgent-alarms D4: the user turned Urgent on; the settings page for what an
         * urgent reminder still lacks (exact alarms, then full-screen notifications), each once.
         */
        fun allowUrgentAlarms() {}
        /** android-reminders-on-time: the app's own system page, where the user lets it run unrestricted. */
        fun openBatterySettings() {}
        /**
         * fastest-capture D3: asks the system to add the tile or the widget (main thread); done gets
         * whether it was added. The default refuses, so a host without a screen never asks.
         */
        fun addToPhone(place: AddToPhone.Place, done: (Boolean) -> Unit) = done(false)
        /** The microphone for dictation. The default refuses, so a host without a screen never grants it. */
        fun requestMicrophone(done: (Boolean) -> Unit) { done(false) }
        fun biometricStore(key: ByteArray, done: (Boolean) -> Unit)
        fun biometricRead(done: (ByteArray?) -> Unit)
        fun openExternal(url: String)
        /** app-links D6: a link into another app the page's list allows (checked by the bridge). */
        fun openAppLink(url: String) {}
        /** theme-engine D8: colour the status and navigation bars (main thread). */
        fun setSystemBars(bars: SystemBars) {}
        /** location-reminders D4: fine (with coarse) location; done(true) when either is granted. */
        fun requestLocationPermission(done: (Boolean) -> Unit) = done(false)
        /** "Allow all the time" (Android 10+; on 11+ the system sends the user to the setting). */
        fun requestBackgroundLocation(done: (Boolean) -> Unit) = done(false)
        /**
         * shell-repairs D2: one chunk of a file the page saves ([FileSave]); done gets `more`,
         * or after the last chunk `saved`, `cancelled` or `failed`. The default saves nothing.
         */
        fun saveFile(json: String, done: (String) -> Unit) = done(FileSave.FAILED)
        /** shell-repairs D5: the platform's feedback for a `HapticFeedbackConstants` value (main thread). */
        fun haptic(constant: Int) {}
        fun playCompletionSound() {}
        /**
         * shell-push D5: the link activity of the user's UnifiedPush distributor (main thread);
         * done gets whether it answered RESULT_OK and the app it named. The default starts nothing.
         */
        fun pushLink(done: (Boolean, String?) -> Unit) = done(false, null)
        /** shell-reveal-on-paint D2: the page has drawn its first frame; the launch screen goes (main thread). */
        fun painted() {}
        /** text-size D3: the page applies `textScale` to its root, so the web view's text zoom goes to 100 (main thread). */
        fun textScaleApplied() {}
        /**
         * android-app-lock D1: the user turns the lock on; done(true) once they passed the
         * prompt (fingerprint, face or screen lock), so nobody is locked out by a switch they
         * could not answer. The default refuses.
         */
        fun confirmAppLock(done: (Boolean) -> Unit) = done(false)
        /** android-notification-actions: opens the native reminder notification actions sheet from Settings. */
        fun openNotificationActions() {}
    }

    private val main = Handler(Looper.getMainLooper())

    /** native-kit D2: the account's theme for the native surfaces, kept from the channel's `theme` events. */
    val theme: KitTheme = KitTheme(object : ThemeStore {
        override fun load() = Prefs(context).theme
        override fun save(json: String) { Prefs(context).theme = json }
    })

    init {
        // glow-and-widget-colours D2: the widgets wear the theme, so a new one redraws them.
        channel?.on("theme") { if (theme.receive(it)) WidgetStore.redraw(context) }
    }

    fun capabilities(): List<String> = capabilities(BuildConfig.PLAY_BUILD)

    /**
     * geofences also in the hidden run, which hands the regions over hourly (it never asks);
     * never in the Google Play build, which has no location permission (play-location-later).
     */
    fun capabilities(play: Boolean): List<String> = capabilityList(
        play = play,
        hasScreen = host != null,
        background = host == null && backgroundDone != null,
        sdkInt = Build.VERSION.SDK_INT,
        biometric = host != null && BiometricKeyStore.available(context),
        surfaces = channel != null,
        appLock = host != null && AppLock.secure(context),
        pinWidget = host != null && AddToPhone.canPinWidget(context),
    )

    /** False on a WebView too old for origin-restricted injection: the app then runs as the plain web app. */
    fun install(webView: WebView): Boolean {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return false
        val rules = setOf(origin)
        WebViewCompat.addWebMessageListener(webView, "opentodoNative", rules) { _, message, sourceOrigin, isMainFrame, reply ->
            if (isMainFrame && originOf(sourceOrigin) == origin) handle(message.data ?: return@addWebMessageListener, reply)
        }
        channel?.let { ch ->
            // The page's channel port (D4): requests and events in, and the top frame's reply
            // proxy kept for what the shell sends; another document brings another proxy.
            WebViewCompat.addWebMessageListener(webView, "opentodoShellChannel", rules) { _, message, sourceOrigin, isMainFrame, reply ->
                if (!isMainFrame || originOf(sourceOrigin) != origin) return@addWebMessageListener
                ch.connect { json -> reply.postMessage(json) }
                ch.receive(message.data ?: return@addWebMessageListener)
            }
        }
        WebViewCompat.addDocumentStartJavaScript(webView, script(BuildConfig.VERSION_NAME, capabilities(), BuildConfig.PLAY_BUILD, context.resources.configuration.fontScale), rules)
        return true
    }

    private fun handle(raw: String, reply: JavaScriptReplyProxy) {
        if (raw.length > MAX_MESSAGE) return
        val msg = try { JSONObject(raw) } catch (e: Exception) { return }
        val id = msg.optInt("id", 0)
        val args = msg.optJSONArray("args") ?: JSONArray()
        val answer = { value: Any? -> if (id > 0) main.post { reply.postMessage(JSONObject().put("id", id).put("result", value ?: JSONObject.NULL).toString()) } }
        when (msg.optString("method")) {
            "scheduleReminders" -> scheduleReminders(args.optString(0, "[]"), answer)
            // android-withdraw-without-push: from either run, with every hand-over of the schedule.
            "withdrawReminders" -> Notifier.withdraw(context, args.optString(0, "[]"))
            "scheduleGeofences" -> scheduleGeofences(args.optString(0, ""), answer)
            "testNotification" -> answer(Notifier.test(context))
            "clearWidgets" -> WidgetStore.clear(context)
            "publishWidget" -> WidgetStore.publish(context, args.optString(0, ""))
            // focus-live-activity D1: the whole session each time; only the visible app has a session to show.
            "publishFocus" -> if (host != null) Focus.publish(context, args.optString(0, ""))
            "biometricStore" -> {
                val key = try { android.util.Base64.decode(args.optString(0), android.util.Base64.NO_WRAP) } catch (e: IllegalArgumentException) { null }
                if (host == null || key == null || key.size != 32) answer(false) else host.biometricStore(key) { ok -> key.fill(0); answer(ok) }
            }
            "biometricRead" -> if (host == null) answer(null) else host.biometricRead { key ->
                answer(key?.let { android.util.Base64.encodeToString(it, android.util.Base64.NO_WRAP).also { _ -> it.fill(0) } })
            }
            "biometricForget" -> BiometricKeyStore.forget(context)
            // android-app-lock D1: turning it on asks first; off and reading never do.
            "appLock" -> {
                val prefs = Prefs(context)
                when (AppLock.request(args.optString(0, ""))) {
                    true -> if (host == null) answer(AppLock.answer(prefs.appLock)) else main.post {
                        host.confirmAppLock { ok -> if (ok) prefs.appLock = true; answer(AppLock.answer(prefs.appLock)) }
                    }
                    false -> { prefs.appLock = false; answer(AppLock.OFF) }
                    null -> answer(AppLock.answer(prefs.appLock))
                }
            }
            "openExternal" -> args.optString(0).takeIf { externalLink(it) }?.let { host?.openExternal(it) }
            // app-links D6: only a scheme on the viewer's list the page passes, never a denied one.
            "openAppLink" -> args.optString(0).takeIf { AppLink.allows(AppLink.list(args.optString(1, "[]")), it) }?.let { url -> main.post { host?.openAppLink(url) } }
            "requestMicrophone" -> if (host == null) answer(false) else host.requestMicrophone { answer(it) }
            "saveFile" -> if (host == null) answer(FileSave.FAILED) else host.saveFile(args.optString(0)) { answer(it) }
            // An unknown kind plays tick (haptic-kinds D1); without a screen nothing plays.
            "haptic" -> if (host != null) Haptic.constant(args.optString(0), Build.VERSION.SDK_INT).let { c -> main.post { host.haptic(c) } }
            "playCompletionSound" -> if (host != null && args.length() == 0) main.post { host.playCompletionSound() }
            // Without a screen there is no page to open, and the visible app has no run to end.
            "openAlarmSettings" -> if (host != null) main.post { host.openAlarmSettings() }
            "allowUrgentAlarms" -> if (host != null) main.post { host.allowUrgentAlarms() }
            // android-reminders-on-time: whether Android holds the app back in the background; only the visible app opens the page.
            "batteryRestricted" -> answer(batteryRestricted(context))
            "openBatterySettings" -> if (host != null) main.post { host.openBatterySettings() }
            // android-quick-add-notification D4: an optional JSON of what the run saved, `{"added": [ids]}`.
            "backgroundDone" -> if (host == null) backgroundDone?.invoke(args.optString(0, "").ifEmpty { null })
            // shell-reveal-on-paint D2: only the visible app has a launch screen to end.
            "painted" -> if (host != null) main.post { host.painted() }
            "textScaleApplied" -> if (host != null) main.post { host.textScaleApplied() }
            "confirmSnooze" -> if (host != null) main.post {
                ReminderActions.run(context, args.optString(0), ReminderNotificationAction.SNOOZE_UNTIL.wire,
                    args.optLong(1), args.optLong(2))
            }
            "openNotificationActions" -> if (host != null) main.post { host.openNotificationActions() }
            // shell-push D5: only the visible app may start the distributor's link screen (host).
            "pushSubscribe" -> args.optString(0).let { vapid -> main.post { Push.subscribe(context, host, vapid) { answer(it) } } }
            "pushState" -> answer(Push.stateJson(context))
            "pushUnsubscribe" -> main.post { Push.forget(context) }
            // android-quick-add-notification D2: only the visible app turns it on or asks for the permission.
            "quickAddNotification" -> if (host == null) answer("off") else main.post {
                QuickAddNotification.handle(context, QuickAddNotification.parse(args.optString(0, "{}")), { done -> host.requestNotificationPermission(done) }) { answer(it) }
            }
            // fastest-capture D3: only the visible app asks, and only for a place it knows.
            "addToPhone" -> {
                val place = AddToPhone.place(args.optString(0))
                if (host == null || place == null) answer(AddToPhone.NOT_ADDED)
                else main.post { host.addToPhone(place) { answer(AddToPhone.answer(it)) } }
            }
            "setSystemBars" -> if (host != null) {
                // A malformed payload keeps the bars, and nothing of it is logged.
                val json = args.optString(0)
                SystemBars.parse(json)?.let { bars -> Prefs(context).systemBars = json; main.post { host.setSystemBars(bars) } }
            }
        }
    }

    /**
     * Replaces the schedule. The notification permission is asked only for a schedule that is
     * not empty and only with a screen; the exact-alarm setting is never opened from here
     * (shell-reminders-on D3): without it the alarms are inexact and the answer says so.
     */
    private fun scheduleReminders(json: String, answer: (Any?) -> Unit) {
        Scheduler.replace(context, json)
        val wantsAlarms = json.trim() != "[]"
        fun afterPermission(granted: Boolean) = answer(reminderAnswer(granted, Scheduler.canExact(context)))
        if (Scheduler.notificationsAllowed(context) || !wantsAlarms || host == null) afterPermission(Scheduler.notificationsAllowed(context))
        else host.requestNotificationPermission { afterPermission(it) }
    }

    /**
     * location-reminders D3/D4: replaces the watched regions. Only with `ask` and a screen does
     * the shell ask, fine location first, then "Allow all the time"; the answer is the state after.
     */
    private fun scheduleGeofences(json: String, answer: (Any?) -> Unit) {
        val payload = GeofenceSchedule.parse(json)
        val finish: () -> Unit = { answer(Geofences.replace(context, payload.regions)) }
        val h: Host = host ?: return finish()
        // The Play build declares no location permission (play-location-later): it never asks.
        if (BuildConfig.PLAY_BUILD || !payload.ask || !Geofences.available(context)) return finish()
        val askBackground: () -> Unit = {
            if (Geofences.background(context)) finish() else h.requestBackgroundLocation { finish() }
        }
        if (Geofences.fine(context)) askBackground()
        else h.requestLocationPermission { if (Geofences.fine(context)) askBackground() else finish() }
    }

    /** The web view's text zoom (text-size D3): the system's until the page applies the font scale itself. */
    object TextZoom {
        fun of(applied: Boolean, system: Int): Int = if (applied) 100 else system
    }

    companion object {
        const val VERSION = 1
        private const val MAX_MESSAGE = 2 * 1024 * 1024

        /**
         * The capability list, by what the bridge has: geofences never in the Play build,
         * what needs a screen only in the visible app, `background` only in the hidden run.
         */
        fun capabilityList(play: Boolean, hasScreen: Boolean, background: Boolean, sdkInt: Int, biometric: Boolean, surfaces: Boolean = hasScreen, appLock: Boolean = false, pinWidget: Boolean = false): List<String> {
            val caps = mutableListOf("reminders", "widgets", "workspace-lists", "withdraw-reminders")
            if (!play) caps += "geofences"
            // shell-push D5: also a background run, which reads pushState to notice a new endpoint.
            caps += "push"
            if (hasScreen) caps += listOf("share", "links", "obsidian-links", "app-links", "system-bars", "microphone", "files", "haptics", "completion-sound", "first-paint", "focus", "quick-add-notification", "root-back", "drawer-drag")
            // bridge-contract D4: the version 2 channel, with `schema` in the page script.
            if (surfaces && !background) caps += "surfaces"
            // native-chrome-android: the native frame, over the same channel.
            if (surfaces && hasScreen) caps += "frame"
            // native-list-reorder: the native lists send the list's route with a drag's `reorder`.
            if (surfaces && hasScreen) caps += "list-reorder"
            // native-list-move: a drag carries a row into another section the view marks `across`.
            if (surfaces && hasScreen) caps += "list-move"
            // native-list-select: the list selects on the native screen and carries ticked rows together.
            if (surfaces && hasScreen) caps += "list-select"
            // native-row-details: the native rows draw Detailed rows, their notes and every fact.
            if (surfaces && hasScreen) caps += "row-details"
            // #3642: the phone drawer alone over the list leaves the native list in view behind it.
            if (surfaces && hasScreen) caps += "frame-drawer"
            // android-reminders-on-time: the notice and its Allow live in the visible app's Settings.
            if (hasScreen) caps += "battery-settings"
            // android-urgent-alarms D4: the same rule; before Android 12 there is nothing to allow.
            if (alarmSettings(hasScreen, sdkInt)) caps += listOf("alarm-settings", "urgent-alarms")
            if (hasScreen && biometric) caps += "biometric"
            // android-app-lock D1: only where the phone has a screen lock to fall back to.
            if (hasScreen && appLock) caps += "app-lock"
            // fastest-capture D3: the tile's question came with Android 13; the widget's needs a launcher that asks.
            if (hasScreen && AddToPhone.canAskForTile(sdkInt)) caps += "add-tile"
            if (hasScreen && pinWidget) caps += "add-widget"
            if (background && !hasScreen) caps += "background"
            return caps
        }

        /** [script] in a document of [origin] only; any other answers `false` and hears nothing. */
        fun onlyOn(origin: String, script: String): String =
            "location.origin === ${JSONObject.quote(origin)} && ($script)"

        /**
         * Run on a left-edge gesture inside the app (capability `root-back`). It
         * dispatches a cancelable event and answers whether the page cancelled it, as `"true"`.
         */
        const val ROOT_LEFT_SWIPE_SCRIPT = "!window.dispatchEvent(new CustomEvent('opentodo:root-left-swipe', { cancelable: true }))"

        /**
         * Run when Back is about to leave the app. The page goes to its start view and lets it leave; an older
         * page does not know `leaving` and does what it always did with this event: it opens its drawer first.
         */
        const val ROOT_LEAVE_SCRIPT = "!window.dispatchEvent(new CustomEvent('opentodo:root-back', { cancelable: true, detail: { leaving: true } }))"

        /** Ordinary Back asks whether the page dismissed an open phone drawer. */
        const val CLOSE_PHONE_DRAWER_SCRIPT = "!window.dispatchEvent(new CustomEvent('opentodo:close-phone-drawer', { cancelable: true }))"

        /** How long Back waits for the page before using ordinary navigation. */
        const val ROOT_BACK_WAIT_MS = 500L

        /** The page took Back only on a clear yes; an older page, an error page or no answer leaves the app as before. */
        fun rootBackHandled(answer: String?): Boolean = answer == "true"

        /** `alarm-settings`: a screen to open the page from, and Android 12+ (before it exact alarms need no permission). */
        fun alarmSettings(hasScreen: Boolean, sdkInt: Int): Boolean = hasScreen && sdkInt >= Build.VERSION_CODES.S

        /** Whether Android restricts the app in the background: not exempt from battery optimisation (android-reminders-on-time). */
        fun batteryRestricted(context: Context): Boolean =
            context.getSystemService(android.os.PowerManager::class.java)?.isIgnoringBatteryOptimizations(context.packageName) == false

        /** What scheduleReminders answers: `denied` without notifications, `exact-denied` when the alarms are inexact. */
        fun reminderAnswer(notifications: Boolean, exact: Boolean): String =
            if (!notifications) "denied" else if (exact) "granted" else "exact-denied"

        fun originOf(uri: Uri): String {
            val scheme = uri.scheme?.lowercase() ?: return ""
            val host = uri.host?.lowercase() ?: return ""
            val h = if (host.contains(':') && !host.startsWith("[")) "[$host]" else host
            val port = uri.port
            val def = if (scheme == "https") 443 else 80
            return "$scheme://$h" + if (port == -1 || port == def) "" else ":$port"
        }

        /** The font scale as a JavaScript number: finite and positive, else 1 (the page clamps it). */
        fun textScaleLiteral(scale: Float): String = if (scale.isFinite() && scale > 0f) scale.toString() else "1"

        /** http(s), mailto and tel, and a `geo:` point for the maps app (android-location-and-map). */
        fun safeExternal(url: String): Boolean {
            if (WebLocation.mapLink(url)) return true
            val scheme = Uri.parse(url).scheme?.lowercase()
            return scheme == "https" || scheme == "http" || scheme == "mailto" || scheme == "tel"
        }

        /**
         * What the bridge's openExternal hands to the system: [safeExternal], or an Obsidian
         * note link of the one accepted shape (obsidian-origin, capability `obsidian-links`).
         * Navigation of the web view never opens an Obsidian link: only this method does.
         */
        fun externalLink(url: String): Boolean = safeExternal(url) || ObsidianLink.valid(url)

        /**
         * The page side: `window.opentodoShell`, promise-returning methods over the message channel.
         * text-size D3: `textScale` is the system font scale, which the page applies to its root
         * font size (the web view's own text zoom stays at 100); a change recreates the activity.
         */
        fun script(app: String, caps: List<String>, play: Boolean = false, textScale: Float = 1f): String = """
            (function () {
              if (window.opentodoShell || !window.opentodoNative) return;
              var nat = window.opentodoNative, seq = 0, waiting = {};
              nat.onmessage = function (e) {
                var m; try { m = JSON.parse(e.data) } catch (x) { return }
                var w = waiting[m.id]; if (w) { delete waiting[m.id]; w(m.result) }
              };
              function call(method, args) {
                return new Promise(function (resolve) { var id = ++seq; waiting[id] = resolve; nat.postMessage(JSON.stringify({ id: id, method: method, args: args })) });
              }
              function send(method, args) { nat.postMessage(JSON.stringify({ method: method, args: args })) }
              window.opentodoShell = Object.freeze({
                bridge: $VERSION, platform: 'android', app: ${JSONObject.quote(app)},${if (play) " store: 'play'," else ""}
                capabilities: Object.freeze(${JSONArray(caps)}),
                textScale: ${textScaleLiteral(textScale)},${if ("surfaces" in caps) "\n                schema: ${Contract.VERSION}," else ""}
                scheduleReminders: function (json) { return call('scheduleReminders', [String(json)]) },
                withdrawReminders: function (json) { send('withdrawReminders', [String(json)]) },
                scheduleGeofences: function (json) { return call('scheduleGeofences', [String(json)]) },
                testNotification: function () { return call('testNotification', []) },
                clearWidgets: function () { send('clearWidgets', []) },
                publishWidget: function (json) { send('publishWidget', [String(json)]) },
                publishFocus: function (json) { send('publishFocus', [String(json)]) },
                biometricStore: function (key) { return call('biometricStore', [String(key)]) },
                biometricRead: function () { return call('biometricRead', []) },
                biometricForget: function () { send('biometricForget', []) },
                appLock: function (state) { return call('appLock', state == null ? [] : [String(state)]) },
                openExternal: function (url) { send('openExternal', [String(url)]) },
                openAppLink: function (url, schemes) { send('openAppLink', [String(url), String(schemes)]) },
                setSystemBars: function (json) { send('setSystemBars', [String(json)]) },
                requestMicrophone: function () { return call('requestMicrophone', []) },
                saveFile: function (json) { return call('saveFile', [String(json)]) },
                haptic: function (kind) { send('haptic', [String(kind)]) },
                playCompletionSound: function () { send('playCompletionSound', []) },
                openNotificationActions: function () { send('openNotificationActions', []) },
                confirmSnooze: function (id, at, until) { send('confirmSnooze', [String(id), at, until]) },
                openAlarmSettings: function () { send('openAlarmSettings', []) },
                batteryRestricted: function () { return call('batteryRestricted', []) },
                openBatterySettings: function () { send('openBatterySettings', []) },
                allowUrgentAlarms: function () { send('allowUrgentAlarms', []) },
                backgroundDone: function (json) { send('backgroundDone', json == null ? [] : [String(json)]) },
                painted: function () { send('painted', []) },
                textScaleApplied: function () { send('textScaleApplied', []) },
                pushSubscribe: function (key) { return call('pushSubscribe', [String(key)]) },
                pushState: function () { return call('pushState', []) },
                pushUnsubscribe: function () { send('pushUnsubscribe', []) },
                quickAddNotification: function (json) { return call('quickAddNotification', [String(json)]) },
                addToPhone: function (place) { return call('addToPhone', [String(place)]) }
              });
            })();
        """.trimIndent()
    }
}
