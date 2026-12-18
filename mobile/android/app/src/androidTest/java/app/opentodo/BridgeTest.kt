package app.opentodo

import android.Manifest
import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.view.MotionEvent
import android.view.View
import android.webkit.WebView
import android.widget.TextView
import androidx.test.core.app.ActivityScenario
import androidx.lifecycle.Lifecycle
import androidx.test.espresso.Espresso.pressBack
import androidx.test.espresso.Espresso.pressBackUnconditionally
import androidx.test.espresso.intent.Intents
import androidx.test.espresso.intent.Intents.intending
import androidx.test.espresso.intent.matcher.IntentMatchers.hasAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import app.opentodo.contract.Contract
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.net.ServerSocket

/** Task 4.3: the web view, and the bridge on the configured origin only (native-shells D5). */
@RunWith(AndroidJUnit4::class)
class BridgeTest {
    @get:Rule val notifications: GrantPermissionRule =
        if (Build.VERSION.SDK_INT >= 33) GrantPermissionRule.grant(Manifest.permission.POST_NOTIFICATIONS) else GrantPermissionRule.grant()

    private lateinit var server: FakeServer
    private val others = mutableListOf<FakeServer>()

    @Before fun setUp() {
        resetApp()
        allowExactAlarms()
        server = FakeServer()
        Prefs(context).server = server.origin
        // The bridge without the native frame (on by default since native-default): FrameTest covers it on.
        Prefs(context).nativeScreens = false
    }

    @After fun tearDown() {
        // A failed setUp leaves no server; the report then shows setUp's error, not this one.
        if (::server.isInitialized) server.shutdown()
        others.forEach { it.shutdown() }
        resetApp()
    }

    private fun open(): Pair<ActivityScenario<MainActivity>, WebView> {
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        server.waitForPath("/")
        // The server's page itself: until it commits, the new web view's initial blank document
        // already reports readyState "complete". A test that loaded another page then cancelled
        // the first one before it reached the history, and back left the app
        // (backGoesBackInTheWebView: "Pressed back and killed the app" on two main runs).
        web.waitForJs("location.origin + location.pathname", "\"${server.origin}/\"")
        web.waitForJs("document.readyState", "\"complete\"")
        return scenario to web
    }

    /**
     * bridge-contract task 3.4: the version 2 channel both ways on the device. The page stands
     * in for the web app: it speaks first (ready), answers the subscription, then pushes.
     */
    @Test fun theChannelCarriesASubscriptionBothWays() {
        val (scenario, web) = open()
        web.waitForJs("typeof window.opentodoShellChannel", "\"object\"")
        assertEquals(Contract.VERSION.toString(), web.js("window.opentodoShell.schema"))
        assertEquals("true", web.js("window.opentodoShell.capabilities.indexOf('surfaces') >= 0"))
        web.js(
            """(function () {
              var p = window.opentodoShellChannel, sent = [];
              window.__channelSent = sent;
              p.onmessage = function (e) {
                var m = JSON.parse(e.data); sent.push(m.kind + ':' + (m.name || ''));
                if (m.kind !== 'subscribe') return;
                p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: { inbox: 1, today: 2, locked: false } }));
                setTimeout(function () { p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'push', name: 'counts', seq: 1, data: { inbox: 1, today: 3, locked: false } })) }, 50);
              };
              p.postMessage(JSON.stringify({ v: 2, id: 'e1', kind: 'event', name: 'ready' }));
              return 1;
            })()""".trimIndent(),
        )
        val values = java.util.concurrent.LinkedBlockingQueue<Long>()
        scenario.onActivity { it.surfaceChannel()!!.subscribe("counts") { d -> values.add(d.getLong("today")) } }
        assertEquals(2L, values.poll(10, java.util.concurrent.TimeUnit.SECONDS))
        assertEquals(3L, values.poll(10, java.util.concurrent.TimeUnit.SECONDS))
        // The push latency with the web view covered by a native view (bridge-contract 3.4):
        // the page stamps each push with its clock, the shell reads its own on arrival.
        scenario.onActivity { a ->
            val cover = android.view.View(a).apply { setBackgroundColor(android.graphics.Color.WHITE) }
            a.addContentView(cover, android.view.ViewGroup.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT))
        }
        web.js(
            """(function () {
              var p = window.opentodoShellChannel, prev = p.onmessage, n = 0;
              p.onmessage = function (e) {
                var m = JSON.parse(e.data);
                if (m.kind !== 'subscribe' || m.name !== 'lag') return prev(e);
                window.__channelSent.push('subscribe:lag');
                p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'answer', seq: 0, data: { sentAt: Date.now() } }));
                var t = setInterval(function () {
                  p.postMessage(JSON.stringify({ v: 2, id: m.id, kind: 'push', name: 'lag', seq: ++n, data: { sentAt: Date.now() } }));
                  if (n === 20) clearInterval(t);
                }, 30);
              };
              return 1;
            })()""".trimIndent(),
        )
        // Subscribed once the page answers `lag`: sent before, the counts handler would answer it.
        val lags = java.util.concurrent.LinkedBlockingQueue<Long>()
        scenario.onActivity { it.surfaceChannel()!!.subscribe("lag") { d -> lags.add(System.currentTimeMillis() - d.getLong("sentAt")) } }
        val samples = List(21) { lags.poll(10, java.util.concurrent.TimeUnit.SECONDS) ?: -1L }.drop(1).sorted()
        android.util.Log.i("ChannelLatency", "covered web view, 20 pushes: median ${samples[10]} ms, max ${samples.last()} ms")
        assertTrue("every push arrived: $samples", samples.all { it >= 0 })
        assertTrue("a push arrives within 250 ms when covered: $samples", samples[10] < 250)
        // Covered by another activity, the shell says hidden; back in front, visible.
        scenario.moveToState(Lifecycle.State.STARTED)
        scenario.moveToState(Lifecycle.State.RESUMED)
        web.waitForJs("window.__channelSent.join(',')", "\"event:frame,subscribe:counts,subscribe:lag,event:hidden,event:visible\"")
    }

    @Test fun olderServerPublishesFullHabitStreakBeyondOneYear() {
        val (scenario, web) = open()
        scenario.use {
            web.js(
                """(() => {
                    const request = indexedDB.open('opentodo');
                    request.onupgradeneeded = () => request.result.createObjectStore('tasks', { keyPath: 'id' });
                    request.onsuccess = () => {
                        const db = request.result;
                        const tx = db.transaction('tasks', 'readwrite');
                        const tasks = tx.objectStore('tasks');
                        tasks.put({ id: 'read', habit: true });
                        const today = '2026-12-07';
                        tasks.put({ id: 'walk', habit: true, recurrence: 'every mon, wed, fri', due: { date: today } });
                        for (const date of ['2026-11-27', '2026-12-02', '2026-12-04']) {
                            tasks.put({ id: 'walk-' + date, series_id: 'walk', occurrence_date: date, completed_at: Date.parse(date) });
                        }
                        // Today is pending. One skip bridges the 1,000 check-ins, then a gap ends the streak.
                        for (let ago = 1; ago <= 1003; ago++) {
                            if (ago === 1002) continue;
                            const day = new Date(Date.parse(today) - ago * 86400000).toISOString();
                            tasks.put({ id: day, series_id: 'read', occurrence_date: day.slice(0, 10),
                                completed_at: day, skipped: ago === 500, tiny: ago === 750 });
                        }
                        tx.oncomplete = () => {
                            db.close();
                            window.opentodoNative.postMessage(JSON.stringify({
                                method: 'publishWidget', args: [JSON.stringify({ today })]
                            }));
                        };
                    };
                })()""".trimIndent(),
            )
            val prefs = Prefs(context)
            waitUntil("compatibility widget publication") { HabitModel.parse(prefs.widget)?.habit("read") != null }
            val habit = HabitModel.parse(prefs.widget)!!.habit("read")!!
            assertEquals(1000, habit.streak)
            assertEquals(28, habit.days.size)
            val scheduled = HabitModel.parse(prefs.widget)!!.habit("walk")!!
            assertEquals(2, scheduled.streak)
            assertEquals("blank", scheduled.days.first { it.day == "2026-12-06" }.state)
            assertEquals("missed", scheduled.days.first { it.day == "2026-11-30" }.state)
        }
    }

    @Test fun theBridgeIsThereOnTheServersOrigin() {
        val (_, web) = open()
        web.waitForJs("typeof window.opentodoShell", "\"object\"")
        assertEquals("1", web.js("window.opentodoShell.bridge"))
        assertEquals("\"android\"", web.js("window.opentodoShell.platform"))
        val caps = web.js("window.opentodoShell.capabilities.join(',')")
        for (c in listOf("reminders", "widgets", "push", "share", "links", "obsidian-links", "microphone", "files", "haptics")) assertTrue("capability $c in $caps", caps.contains(c))
        // shell-reminders-on: the alarm page only where exact alarms need a permission; never a background run's capability.
        // The page answers a JSON string, quotes included.
        val listed = caps.trim('"').split(',')
        assertEquals("alarm-settings in $caps", Build.VERSION.SDK_INT >= 31, listed.contains("alarm-settings"))
        assertFalse("background in $caps", listed.contains("background"))
    }

    /**
     * shell-first-paint: the web view stays hidden under the launch screen and shows once the
     * page has loaded. Three seconds after the load is well inside the cap of a start that
     * took less than two, so a web view shown only by the cap fails here.
     */
    @Test fun theWebViewShowsOnceThePageHasLoaded() {
        val (scenario, web) = open()
        waitUntil("the web view shows", timeoutMs = 3_000) {
            var shown = false
            scenario.onActivity { shown = web.alpha == 1f }
            shown
        }
    }

    /**
     * shell-reveal-on-paint D2: a page that says it has drawn shows at once, while its load is
     * still held back by an image slower than the cap. Shown before the cap, counted from before
     * the launch, so neither the end of the load nor the cap can have shown it; the call came
     * from an animation frame, so the hidden web view runs them.
     */
    @Test fun thePagesFirstFrameShowsTheWebViewBeforeItsLoadEnds() {
        server.rootPage = "<!doctype html><title>OpenTodo test</title><p>first frame</p><img src=\"/slow.png\">" +
            "<script>requestAnimationFrame(function () { requestAnimationFrame(function () {" +
            " if (window.opentodoShell && window.opentodoShell.capabilities.indexOf('first-paint') >= 0) window.opentodoShell.painted() }) })</script>"
        val launchedAt = SystemClock.uptimeMillis()
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        server.waitForPath("/slow.png")
        // The hold starts after launchedAt, so the cap cannot show the web view before this.
        val beforeTheCap = launchedAt + LaunchHold.CAP_MS - 200 - SystemClock.uptimeMillis()
        assertTrue("the page was requested too late to tell painted() from the cap", beforeTheCap > 0)
        waitUntil("the web view shows before the page has loaded", timeoutMs = beforeTheCap) {
            var shown = false
            scenario.onActivity { shown = web.alpha == 1f }
            shown
        }
        assertEquals("\"interactive\"", web.js("document.readyState"))
    }

    /** While the launch screen holds, the transparent page takes no touch and is hidden from accessibility. */
    @Test fun theHeldWebViewIsHiddenFromTouchAndAccessibility() {
        server.rootPage = "<!doctype html><title>OpenTodo test</title><p style=\"height:100vh\">held</p><img src=\"/slow.png\">" +
            "<script>window.tapped = false; addEventListener('touchstart', function () { window.tapped = true })</script>"
        val launchedAt = SystemClock.uptimeMillis()
        // Not ActivityScenario.launch: on Android 12 and later the hold keeps the first frame back,
        // and launch() returns only once a frame is drawn, which is after the hold.
        val activity = launchWithoutWaiting()
        val web: WebView = activity.findViewById(R.id.web)
        val main = InstrumentationRegistry.getInstrumentation()
        server.waitForPath("/slow.png")
        web.waitForJs("typeof window.tapped", "\"boolean\"")
        // The page neither paints nor loads in time, so only the cap can end the hold.
        assertTrue("the page was ready too late to tap it while held",
            SystemClock.uptimeMillis() < launchedAt + LaunchHold.CAP_MS - 1_500)
        main.runOnMainSync {
            assertEquals("still held", 0f, web.alpha)
            assertEquals(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS, web.importantForAccessibility)
            tap(web)
        }
        // Long enough for a tap to reach the page, still inside the hold (checked again after).
        Thread.sleep(1_000)
        assertEquals("a tap on the held page reached it", "false", web.js("window.tapped"))
        main.runOnMainSync { assertEquals("held while the tap was checked", 0f, web.alpha) }
        waitUntil("the cap shows the web view", timeoutMs = LaunchHold.CAP_MS + 3_000) {
            var shown = false
            main.runOnMainSync { shown = web.alpha == 1f }
            shown
        }
        main.runOnMainSync { assertEquals(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO, web.importantForAccessibility) }
        // The same tap reaches the shown page, so the "false" above is the block's doing.
        waitUntil("a tap on the shown page reaches it") {
            main.runOnMainSync { tap(web) }
            web.js("window.tapped") == "true"
        }
    }

    /** Starts the app and returns its activity once resumed, without waiting for a drawn frame. */
    private fun launchWithoutWaiting(): MainActivity {
        context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        var activity: MainActivity? = null
        waitUntil("the app's activity resumes") {
            InstrumentationRegistry.getInstrumentation().runOnMainSync {
                activity = ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED)
                    .filterIsInstance<MainActivity>().firstOrNull { !it.isFinishing } // not the last test's, still going
            }
            activity != null
        }
        return activity!!
    }

    private fun tap(web: WebView) {
        val at = SystemClock.uptimeMillis()
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
            val e = MotionEvent.obtain(at, at, action, web.width / 2f, web.height / 2f, 0)
            web.dispatchTouchEvent(e)
            e.recycle()
        }
    }

    @Test fun aCallAnswersThroughTheMessageChannel() {
        val (_, web) = open()
        web.waitForJs("typeof window.opentodoShell", "\"object\"")
        web.js("window.__r = null; window.opentodoShell.scheduleReminders('[]').then(function (r) { window.__r = r }); 0")
        web.waitForJs("window.__r", "\"granted\"")
    }

    /**
     * shell-reminders-on D3: handing over reminders never opens a settings page. Exact alarms are
     * allowed here (taking them away stops the app), so the refused case is the unit tests'.
     */
    @Test fun aScheduleStartsNoSettingsActivity() {
        Intents.init()
        try {
            val (_, web) = open()
            web.waitForJs("typeof window.opentodoShell", "\"object\"")
            web.js(
                "window.__s = null; window.opentodoShell.scheduleReminders(JSON.stringify([{id:'r1',taskId:'t1',fireAt:Date.now()+3600000,title:'Water the plants'}]))" +
                    ".then(function (r) { window.__s = r }); 0",
            )
            web.waitForJs("window.__s === 'granted' || window.__s === 'exact-denied'", "true")
            // The visible app's backgroundDone has no run to end: nothing happens.
            web.js("window.opentodoShell.backgroundDone(); 0")
            InstrumentationRegistry.getInstrumentation().waitForIdleSync()
            val settings = Intents.getIntents().filter { it.action?.startsWith("android.settings.") == true }
            assertTrue("no settings page: $settings", settings.isEmpty())
        } finally {
            Intents.release()
        }
    }

    /** The web app's Allow button: the system's exact-alarm page for this app. */
    @Test fun openAlarmSettingsOpensTheSystemPage() {
        assumeTrue("exact alarms need no permission before Android 12", Build.VERSION.SDK_INT >= 31)
        Intents.init()
        try {
            intending(hasAction(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM)).respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, null))
            val (_, web) = open()
            web.waitForJs("typeof window.opentodoShell", "\"object\"")
            web.js("window.opentodoShell.openAlarmSettings(); 0")
            val page = Uri.parse("package:${context.packageName}")
            waitUntil("the exact-alarm page") {
                Intents.getIntents().any { it.action == Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM && it.data == page }
            }
        } finally {
            Intents.release()
        }
    }

    @Test fun noBridgeOnAnotherOrigin() {
        val other = FakeServer().also { others += it }
        val (_, web) = open()
        web.waitForJs("typeof window.opentodoShell", "\"object\"")
        InstrumentationRegistry.getInstrumentation().runOnMainSync { web.loadUrl(other.origin + "/elsewhere") }
        other.waitForPath("/elsewhere")
        web.waitForJs("location.pathname", "\"/elsewhere\"")
        web.waitForJs("document.readyState", "\"complete\"")
        assertEquals("\"undefined\"", web.js("typeof window.opentodoShell"))
        assertEquals("\"undefined\"", web.js("typeof window.opentodoNative"))
    }

    @Test fun linksToOtherSitesOpenTheSystemBrowser() {
        Intents.init()
        try {
            intending(hasAction(Intent.ACTION_VIEW)).respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, null))
            val (_, web) = open()
            val outside = Uri.parse("https://example.org/outside")
            // On the test thread: Espresso refuses getIntents() on the main thread.
            fun browserOpened() = Intents.getIntents().any { it.action == Intent.ACTION_VIEW && it.data == outside }
            // A scripted click can be lost while a slow emulator still settles the page (a main run
            // timed out here once), and intended() fails when the intent was recorded twice: click
            // again every 5 seconds until one browser intent is there, however many there are.
            var clickedAt = 0L
            waitUntil("the browser intent", timeoutMs = 30_000) {
                if (System.currentTimeMillis() - clickedAt > 5_000) {
                    web.js("document.getElementById('out').click(); 0")
                    clickedAt = System.currentTimeMillis()
                }
                browserOpened()
            }
            assertEquals("\"/\"", web.js("location.pathname"))
        } finally {
            Intents.release()
        }
    }

    @Test fun backGoesBackInTheWebView() {
        val (_, web) = open()
        InstrumentationRegistry.getInstrumentation().runOnMainSync { web.loadUrl(server.origin + "/b") }
        server.waitForPath("/b")
        web.waitForJs("location.pathname", "\"/b\"")
        pressBack()
        web.waitForJs("location.pathname", "\"/\"")
    }

    /** shell-repairs D4: Back that left the app still goes back in it when the app is shown again. */
    @Test fun backStillGoesBackAfterLeavingTheApp() {
        val (scenario, web) = open()
        // The first screen: Back sends the app to the background and keeps the activity.
        pressBackUnconditionally()
        waitUntil("the app in the background") { scenario.state == Lifecycle.State.CREATED }
        shell("am start -n ${context.packageName}/${MainActivity::class.java.name}")
        waitUntil("the app shown again") { scenario.state == Lifecycle.State.RESUMED }
        InstrumentationRegistry.getInstrumentation().runOnMainSync { web.loadUrl(server.origin + "/b") }
        server.waitForPath("/b")
        web.waitForJs("location.pathname", "\"/b\"")
        pressBack()
        web.waitForJs("location.pathname", "\"/\"")
        assertEquals(Lifecycle.State.RESUMED, scenario.state)
    }

    /** shell-repairs D2: a file the page saves goes through the save dialog; its answer reaches the page. */
    @Test fun aSavedFileIsWrittenWhereTheDialogSays() {
        val target = File(context.cacheDir, "bridge-test-saved.txt").apply { delete() }
        Intents.init()
        try {
            intending(hasAction(Intent.ACTION_CREATE_DOCUMENT))
                .respondWith(Instrumentation.ActivityResult(Activity.RESULT_OK, Intent().setData(Uri.fromFile(target))))
            val (_, web) = open()
            web.waitForJs("typeof window.opentodoShell", "\"object\"")
            web.js(
                "window.__a = null; window.__b = null;" +
                    "window.opentodoShell.saveFile(JSON.stringify({id:'t',name:'../a.txt',type:'text/plain',data:'aGk=',last:false}))" +
                    ".then(function (r) { window.__a = r; return window.opentodoShell.saveFile(JSON.stringify({id:'t',name:'../a.txt',type:'text/plain',data:'IQ==',last:true})) })" +
                    ".then(function (r) { window.__b = r }); 0",
            )
            web.waitForJs("window.__b", "\"saved\"")
            assertEquals("\"more\"", web.js("window.__a"))
            assertEquals("hi!", target.readText())
            val asked = Intents.getIntents().single { it.action == Intent.ACTION_CREATE_DOCUMENT }
            assertEquals("a.txt", asked.getStringExtra(Intent.EXTRA_TITLE))
            assertEquals("text/plain", asked.type)
            waitUntil("the cache copy gone") { FileSaver.dir(context).listFiles().isNullOrEmpty() }
        } finally {
            Intents.release()
            target.delete()
        }
    }

    @Test fun aCancelledOrMalformedSaveSaysSoAndKeepsNothing() {
        Intents.init()
        try {
            intending(hasAction(Intent.ACTION_CREATE_DOCUMENT)).respondWith(Instrumentation.ActivityResult(Activity.RESULT_CANCELED, null))
            val (_, web) = open()
            web.waitForJs("typeof window.opentodoShell", "\"object\"")
            web.js("window.__c = null; window.opentodoShell.saveFile(JSON.stringify({id:'c',name:'a.txt',type:'text/plain',data:'aGk=',last:true})).then(function (r) { window.__c = r }); 0")
            web.waitForJs("window.__c", "\"cancelled\"")
            web.js("window.__m = null; window.opentodoShell.saveFile('not json').then(function (r) { window.__m = r }); 0")
            web.waitForJs("window.__m", "\"failed\"")
            // An unknown kind of haptic feedback is ignored, and a known one needs nothing.
            web.js("window.opentodoShell.haptic('warning'); window.opentodoShell.haptic('tick'); 0")
            waitUntil("the cache copy gone") { FileSaver.dir(context).listFiles().isNullOrEmpty() }
        } finally {
            Intents.release()
        }
    }

    @Test fun anUnreachableServerShowsTheOfflineScreen() {
        val port = ServerSocket(0).use { it.localPort }
        Prefs(context).server = "http://localhost:$port"
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        waitUntil("the offline screen") {
            var shown = false
            scenario.onActivity { a ->
                shown = a.findViewById<View>(R.id.error).visibility == View.VISIBLE &&
                    a.findViewById<TextView>(R.id.error_text).text == a.getString(R.string.error_offline)
            }
            shown
        }
    }
}
