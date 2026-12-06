package app.opentodo.frame

import android.os.SystemClock
import android.view.MotionEvent
import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.espresso.Espresso.pressBack
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.FakeServer
import app.opentodo.MainActivity
import app.opentodo.Prefs
import app.opentodo.R
import app.opentodo.context
import app.opentodo.js
import app.opentodo.resetApp
import app.opentodo.waitForJs
import app.opentodo.waitUntil
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * native-chrome-android 2.1, 2.3–2.5 on the device: the frame around the one web view, driven by
 * a page that speaks the channel as the web app does (ready, navigated, chrome, counts) and
 * records the intents the frame sends.
 */
@RunWith(AndroidJUnit4::class)
class FrameTest {
    private lateinit var server: FakeServer
    private val coldFile get() = File(context.filesDir, ColdStart.FILE)

    @Before fun setUp() {
        resetApp()
        coldFile.delete()
        // The frame is for phone-sized windows (D2).
        assumeTrue(context.resources.configuration.screenWidthDp < 600)
        server = FakeServer()
        server.rootPage = PAGE
        Prefs(context).server = server.origin
        Prefs(context).nativeScreens = true
    }

    @After fun tearDown() {
        if (::server.isInitialized) server.shutdown()
        resetApp()
        coldFile.delete()
    }

    private fun open(): Pair<ActivityScenario<MainActivity>, WebView> {
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        server.waitForPath("/")
        web.waitForJs("location.origin + location.pathname", "\"${server.origin}/\"")
        // The shell answered ready with the frame event: hosted.
        web.waitForJs("window.__frame && window.__frame.hosted", "true")
        return scenario to web
    }

    private fun frame(scenario: ActivityScenario<MainActivity>): Frame {
        lateinit var f: Frame
        scenario.onActivity { f = it.nativeFrame()!! }
        return f
    }

    private fun WebView.event(name: String, data: String) = js("window.__send('$name', $data)")

    /** The page reports a route as the web app does: first reached, then painted. */
    private fun WebView.navigated(route: String, depth: Int, step: String) {
        event("navigated", """{"route":"$route","canGoBack":${depth > 0},"depth":$depth,"step":"$step","painted":false}""")
        event("navigated", """{"route":"$route","canGoBack":${depth > 0},"depth":$depth,"step":"$step","painted":true}""")
    }

    private fun intents(web: WebView) = web.js("window.__got.filter(function (g) { return g.indexOf('intent:') === 0 }).join(',')")

    /** 2.1: hosted, the web view under the frame's layers, the bar drawn as the page asks. */
    @Test fun theFrameIsAroundTheWebView() {
        val (scenario, web) = open()
        assertEquals("72", web.js("window.__frame.insetBottom"))
        val f = frame(scenario)
        assertTrue(f.hosted)
        scenario.onActivity { a ->
            val root = a.findViewById<android.widget.FrameLayout>(R.id.root)
            val page = a.findViewById<android.view.View>(R.id.page)
            // The page, then the frame's picture over it and the bar last, on top.
            assertTrue(root.indexOfChild(page) in 0 until root.childCount - 1)
            assertTrue(root.getChildAt(root.childCount - 1) is androidx.compose.ui.platform.ComposeView)
        }
        web.event("chrome", """{"shown":true,"minimised":false,"add":true}""")
        waitUntil("the bar shown") { f.ui.shown }
        web.navigated("/today", 0, "replace")
        waitUntil("Today current") { f.ui.current == app.opentodo.contract.ShellTab.TODAY }
        assertEquals(5L, f.ui.today)
        // The setting off from the page: the web app draws its own again.
        web.event("frame-setting", """{"on":false}""")
        web.waitForJs("window.__frame.hosted", "false")
        waitUntil("the bar gone") { !f.ui.shown }
    }

    /** 2.3: a task pushed over the list, and the Back gesture goes back in the web app. */
    @Test fun pushATaskAndGoBack() {
        val (scenario, web) = open()
        val f = frame(scenario)
        web.navigated("/", 0, "replace")
        assertFalse(f.canGoBack())
        web.navigated("/task/1", 1, "push")
        waitUntil("a screen below") { f.canGoBack() }
        pressBack()
        web.waitForJs("window.__got.indexOf('intent:back') >= 0", "true")
        // The web app went back: the frame's stack follows.
        web.navigated("/", 0, "pop")
        waitUntil("back at the root") { !f.canGoBack() }
        // Settled: the page is in place and nothing covers it.
        waitUntil("the page settled") {
            var settled = false
            scenario.onActivity { a -> a.findViewById<android.view.View>(R.id.page).let { settled = it.translationX == 0f && it.alpha == 1f } }
            settled
        }
    }

    /** 2.4: the left-edge swipe goes back on a pushed screen and opens the menu at a root. */
    @Test fun theEdgeSwipe() {
        val (scenario, web) = open()
        val f = frame(scenario)
        web.navigated("/", 0, "replace")
        swipeFromLeftEdge(scenario)
        web.waitForJs("window.__got.indexOf('intent:open-drawer') >= 0", "true")
        web.navigated("/task/1", 1, "push")
        waitUntil("a screen below") { f.canGoBack() }
        swipeFromLeftEdge(scenario)
        web.waitForJs("window.__got.indexOf('intent:back') >= 0", "true")
        assertEquals("\"intent:open-drawer,intent:back\"", intents(web))
    }

    /** 2.5: the list on screen is kept when the app stops and drawn at the next launch until the page paints. */
    @Test fun aColdStartFromTheLastList() {
        val (first, web) = open()
        web.navigated("/today", 0, "replace")
        // The frame takes its picture of the painted list a moment later.
        Thread.sleep(1_000)
        first.moveToState(Lifecycle.State.CREATED)
        waitUntil("the list kept") { coldFile.exists() && Prefs(context).frameColdServer == server.origin }
        first.close()

        server.rootPage = PAGE_WAITING
        val second = ActivityScenario.launch(MainActivity::class.java)
        val f = frame(second)
        assertTrue("the picture is over the page", f.coldShowing)
        assertTrue(f.ui.shown)
        assertEquals(5L, f.ui.today)
        lateinit var web2: WebView
        second.onActivity { web2 = it.findViewById(R.id.web) }
        web2.waitForJs("window.__frame && window.__frame.hosted", "true")
        web2.navigated("/today", 0, "replace")
        waitUntil("the page painted, the picture gone") { !f.coldShowing }
        // Signed out: no picture of the account's pages stays on the device.
        web2.event("signed-out", "null")
        waitUntil("the picture deleted") { !coldFile.exists() && Prefs(context).frameColdServer == null }
        second.close()
    }

    /** An encrypted account may start locked: its lists leave no picture. */
    @Test fun anEncryptedAccountKeepsNoPicture() {
        server.rootPage = PAGE.replace("encrypted:false", "encrypted:true")
        val (scenario, web) = open()
        web.navigated("/today", 0, "replace")
        Thread.sleep(1_000)
        scenario.moveToState(Lifecycle.State.CREATED)
        Thread.sleep(1_000)
        assertFalse(coldFile.exists())
        scenario.close()
    }

    private fun swipeFromLeftEdge(scenario: ActivityScenario<MainActivity>) {
        var x0 = 0f
        var y = 0f
        var width = 0f
        scenario.onActivity { a ->
            val page = a.findViewById<android.view.View>(R.id.page)
            val at = IntArray(2).also { page.getLocationOnScreen(it) }
            x0 = at[0] + 4f
            y = at[1] + page.height / 2f
            width = page.width.toFloat()
        }
        val i = InstrumentationRegistry.getInstrumentation()
        val down = SystemClock.uptimeMillis()
        fun send(action: Int, x: Float, t: Long) {
            val e = MotionEvent.obtain(down, t, action, x, y, 0)
            i.sendPointerSync(e)
            e.recycle()
        }
        send(MotionEvent.ACTION_DOWN, x0, down)
        for (n in 1..10) send(MotionEvent.ACTION_MOVE, x0 + width * 0.06f * n, down + n * 16L)
        send(MotionEvent.ACTION_UP, x0 + width * 0.6f, down + 176L)
        i.waitForIdleSync()
    }

    companion object {
        /**
         * The web app's side: ready on the channel, the frame event kept, intents recorded and
         * answered, `counts` answered, and `__send` for the events a test reports.
         */
        private val PAGE = """<!doctype html><title>OpenTodo test</title>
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

        /** The same page in another colour, so the cold start's picture and the live page differ. */
        private val PAGE_WAITING = PAGE.replace("#3366cc", "#cc6633")
    }
}
