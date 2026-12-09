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
import app.opentodo.SwipeActionsConfig
import app.opentodo.context
import app.opentodo.js
import app.opentodo.resetApp
import app.opentodo.waitForJs
import app.opentodo.waitUntil
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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
        server.rootPage = FrameTestPage.PAGE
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
        // The web app says `ready` once its tasks are loaded, after its first `navigated` (OnePlus 6 check).
        web.event("ready", "null")
        // The frame takes its picture of the painted list a moment later.
        Thread.sleep(1_000)
        first.moveToState(Lifecycle.State.CREATED)
        waitUntil("the list kept") { coldFile.exists() && Prefs(context).frameColdServer == server.origin }
        first.close()

        server.rootPage = FrameTestPage.WAITING
        val second = ActivityScenario.launch(MainActivity::class.java)
        val f = frame(second)
        assertTrue("the picture is over the page", f.coldShowing)
        assertTrue(f.ui.shown)
        assertEquals(5L, f.ui.today)
        // The headless entry (native-today-android 2.7): the first frame came before the web view.
        waitUntil("the first frame") { var drawn: Boolean? = null; second.onActivity { drawn = it.webAtFirstFrame }; drawn != null }
        second.onActivity { assertEquals(false, it.webAtFirstFrame) }
        var found: WebView? = null
        waitUntil("the web view, after the first frame") { second.onActivity { found = it.findViewById(R.id.web) }; found != null }
        val web2 = found!!
        web2.waitForJs("typeof window.__send", "\"function\"")
        // Painted before the tasks are loaded: the picture stays, the empty list never shows.
        web2.navigated("/today", 0, "replace")
        Thread.sleep(500)
        assertTrue("the picture waits for the tasks", f.coldShowing)
        web2.event("ready", "null")
        web2.waitForJs("window.__frame && window.__frame.hosted", "true")
        waitUntil("the page painted, the picture gone") { !f.coldShowing }
        // Signed out: no picture of the account's pages stays on the device.
        web2.event("signed-out", "null")
        waitUntil("the picture deleted") { !coldFile.exists() && Prefs(context).frameColdServer == null }
        second.close()
    }

    /** native-lists-polish 3.1: the launch's picture never stays over a page that went to another screen (OnePlus 6). */
    @Test fun aColdStartPictureGoesWhenThePageMovesOn() {
        val (first, web) = open()
        web.navigated("/today", 0, "replace")
        web.event("ready", "null")
        Thread.sleep(1_000)
        first.moveToState(Lifecycle.State.CREATED)
        waitUntil("the list kept") { coldFile.exists() }
        first.close()

        server.rootPage = FrameTestPage.WAITING
        val second = ActivityScenario.launch(MainActivity::class.java)
        val f = frame(second)
        assertTrue("the picture is over the page", f.coldShowing)
        var found: WebView? = null
        waitUntil("the web view") { second.onActivity { found = it.findViewById(R.id.web) }; found != null }
        found!!.waitForJs("typeof window.__send", "\"function\"")
        // No `ready` yet, but the page is on the Inbox: Today's picture would show the wrong screen.
        found!!.navigated("/", 0, "replace")
        waitUntil("the picture gone") { !f.coldShowing }
        second.close()
    }

    /**
     * native-lists-android 2.4: a route the page says is a list shows its native list; back on a
     * list shown before, its last view draws at once; a board (not a list) shows the page; a cold
     * start on a project draws the project's list from its kept view.
     */
    @Test fun nativeListsByRouteAndAColdStartOnAProject() {
        val res = { name: String -> org.json.JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data") }
        server.rootPage = FrameTestPage.withLists(res("today-seeded.json"), mapOf("/" to res("list-upcoming.json"), "/project/home" to res("list-project.json")))
        val (scenario, web) = open()
        web.event("ready", "null")
        val f = frame(scenario)
        fun shown(): String? { var r: String? = null; scenario.onActivity { r = f.shownList }; return r }
        fun go(route: String, list: Boolean) =
            web.js("window.__send('navigated', {route:'$route',canGoBack:false,depth:0,step:'replace',painted:true${if (list) ",list:true" else ""}})")

        go("/", list = true)
        waitUntil("the native Inbox") { shown() == "/" }
        go("/today", list = false)
        waitUntil("the native Today") { shown() == "today" }
        // Back on the Inbox: its kept surface draws its last view in the frame that shows it.
        go("/", list = true)
        var first: String? = "unset"
        scenario.onActivity { first = f.shownList }
        assertEquals("the Inbox's rows with the first frame", "/", first)
        // A board is no list: the page shows.
        go("/project/board", list = false)
        waitUntil("the page for a board") { shown() == null }

        go("/project/home", list = true)
        waitUntil("the native project") { shown() == "/project/home" }
        Thread.sleep(1_000)
        scenario.moveToState(Lifecycle.State.CREATED)
        waitUntil("the project kept") { coldFile.exists() && File(context.filesDir, ColdStart.VIEW_FILE).exists() && Prefs(context).frameColdRoute == "/project/home" }
        scenario.close()

        server.rootPage = FrameTestPage.WAITING
        val second = ActivityScenario.launch(MainActivity::class.java)
        val f2 = frame(second)
        var cold: String? = null
        second.onActivity { cold = f2.shownList }
        assertEquals("the project's rows are the first thing drawn", "/project/home", cold)
        second.close()
    }

    @Test fun customSwipesUseHostedRowsUntilBothDirectionsAreReset() {
        val today = javaClass.classLoader!!.getResource("fixtures/today-seeded.json")!!.readText()
        val inbox = javaClass.classLoader!!.getResource("fixtures/list-upcoming.json")!!.readText()
        server.rootPage = FrameTestPage.withLists(JSONObject(today).getString("data"), mapOf("/" to JSONObject(inbox).getString("data")))
        val prefs = Prefs(context)
        prefs.swipeActions = SwipeActionsConfig(left = emptyList()).toJson()
        val (scenario, web) = open()
        val f = frame(scenario)
        fun shown(): String? { var r: String? = null; scenario.onActivity { r = f.shownList }; return r }
        web.event("navigated", """{"route":"/","depth":0,"canGoBack":false,"painted":true,"list":true}""")
        assertNull("the hosted Inbox handles the disabled swipe", shown())
        web.event("navigated", """{"route":"/today","depth":0,"canGoBack":false,"painted":true}""")
        assertNull("the hosted Today handles the disabled swipe", shown())

        scenario.moveToState(Lifecycle.State.STARTED)
        prefs.swipeActions = null
        scenario.moveToState(Lifecycle.State.RESUMED)
        waitUntil("restoring default swipes restores native Today") { shown() == "today" }
        scenario.moveToState(Lifecycle.State.STARTED)
        prefs.swipeActions = SwipeActionsConfig(right = emptyList()).toJson()
        scenario.moveToState(Lifecycle.State.RESUMED)
        waitUntil("changing swipes replaces an already visible native list") { shown() == null }
        scenario.close()
    }

    /** A screen a launch does not open (Today, when the app starts on Inbox) leaves no picture (native-today-android 3.2). */
    @Test fun aScreenTheLaunchDoesNotOpenKeepsNoPicture() {
        val (scenario, web) = open()
        web.js("window.__send('navigated', {route:'/today',canGoBack:false,depth:0,step:'replace',painted:true,launch:false})")
        web.event("ready", "null")
        Thread.sleep(1_000)
        scenario.moveToState(Lifecycle.State.CREATED)
        Thread.sleep(1_000)
        assertFalse("no picture of a screen the launch does not open", coldFile.exists())
        scenario.close()
    }

    /**
     * native-quick-add 2.2: the add button opens the native sheet where it adds a task (the
     * page's `addTask`), and the web app's own elsewhere; the Inbox hold goes to the Inbox with
     * the sheet over it; Back closes it; a locked account gives way to the web sheet.
     */
    @Test fun theAddButtonOpensTheNativeSheetWhereItAddsATask() {
        server.rootPage = FrameTestPage.withQuickAdd(org.json.JSONObject(org.json.JSONObject(javaClass.classLoader!!.getResource("fixtures/quick-add-plain.json")!!.readText()).getString("data")).toString())
        val (scenario, web) = open()
        val f = frame(scenario)
        web.navigated("/", 0, "replace")
        // Notes: the add button adds a note, in the web app.
        web.event("chrome", """{"shown":true,"minimised":false,"add":true,"addTask":false}""")
        waitUntil("the bar shown") { f.ui.shown }
        scenario.onActivity { f.add() }
        web.waitForJs("window.__got.indexOf('intent:open-quick-add') >= 0", "true")
        assertFalse(f.quickAdd.shown)

        web.event("chrome", """{"shown":true,"minimised":false,"add":true,"addTask":true}""")
        Thread.sleep(300)
        scenario.onActivity { f.add() }
        waitUntil("the native sheet") { f.quickAdd.shown && f.quickAdd.preview != null }
        assertFalse("the bar hides under the sheet", f.ui.shown)
        var closed = false
        scenario.onActivity { closed = f.closeSheet() }
        assertTrue(closed)
        assertFalse(f.quickAdd.shown)
        waitUntil("the bar back") { f.ui.shown }

        // The Inbox hold: to the Inbox (no hold for the web app), with the sheet over it.
        scenario.onActivity { f.hold(app.opentodo.contract.ShellTab.INBOX) }
        waitUntil("the sheet over the Inbox") { f.quickAdd.shown }
        assertEquals("/", f.quickAdd.route)
        web.waitForJs("window.__got.indexOf('intent:tab') >= 0", "true")
        scenario.onActivity { f.closeSheet() }
        scenario.close()
    }

    /** native-quick-add D5: a locked account's add opens the web sheet, which shows the lock. */
    @Test fun aLockedAccountsAddOpensTheWebSheet() {
        val preview = org.json.JSONObject(org.json.JSONObject(javaClass.classLoader!!.getResource("fixtures/quick-add-plain.json")!!.readText()).getString("data")).put("locked", true).toString()
        server.rootPage = FrameTestPage.withQuickAdd(preview)
        val (locked, lockedWeb) = open()
        val g = frame(locked)
        lockedWeb.event("chrome", """{"shown":true,"minimised":false,"add":true,"addTask":true}""")
        Thread.sleep(300)
        locked.onActivity { g.add() }
        lockedWeb.waitForJs("window.__got.indexOf('intent:open-quick-add') >= 0", "true")
        assertFalse(g.quickAdd.shown)
        locked.close()
    }

    /** An encrypted account may start locked: its lists leave no picture. */
    @Test fun anEncryptedAccountKeepsNoPicture() {
        server.rootPage = FrameTestPage.PAGE.replace("encrypted:false", "encrypted:true")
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
}
