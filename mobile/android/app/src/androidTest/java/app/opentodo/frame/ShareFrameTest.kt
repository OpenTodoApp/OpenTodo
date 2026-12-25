package app.opentodo.frame

import android.content.Intent
import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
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
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * #3527 with Native screens on: a share opens the capture screen, which the web app draws without
 * its shell and so never says where it is. The native list a launch draws, or the one on screen
 * when the share arrives, must step aside for it, on a near server and on a slower one (a VPN).
 */
@RunWith(AndroidJUnit4::class)
class ShareFrameTest {
    private lateinit var server: FakeServer

    @Before fun setUp() {
        resetApp()
        assumeTrue(context.resources.configuration.screenWidthDp < 600)
        server = FakeServer()
        val res = { name: String -> org.json.JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data") }
        server.rootPage = FrameTestPage.withLists(res("today-seeded.json"), mapOf("/" to res("list-upcoming.json"), "/project/home" to res("list-project.json")))
        Prefs(context).server = server.origin
        Prefs(context).nativeScreens = true
    }

    @After fun tearDown() {
        if (::server.isInitialized) server.shutdown()
        resetApp()
    }

    private fun share() = Intent(context, MainActivity::class.java)
        .setAction(Intent.ACTION_SEND).setType("text/plain")
        .putExtra(Intent.EXTRA_TEXT, "https://example.org/page")

    private fun frameOf(scenario: ActivityScenario<MainActivity>): Frame {
        lateinit var f: Frame
        scenario.onActivity { f = it.nativeFrame()!! }
        return f
    }

    /** The app open on a project's native list, as a person leaves it. */
    private fun openOnAList(): Pair<ActivityScenario<MainActivity>, WebView> {
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        server.waitForPath("/")
        web.waitForJs("window.__frame && window.__frame.hosted", "true")
        web.js("window.__send('ready')")
        web.js("window.__send('navigated', {route:'/project/home',canGoBack:false,depth:0,step:'replace',painted:true,list:true})")
        val f = frameOf(scenario)
        waitUntil("the native project") { var r: String? = null; scenario.onActivity { r = f.shownList }; r == "/project/home" }
        return scenario to web
    }

    /** The capture screen shows and stays the only page: no native list over it, loaded once. */
    private fun assertCaptureScreen(scenario: ActivityScenario<MainActivity>) {
        assertEquals("/share?url=https%3A%2F%2Fexample.org%2Fpage", server.waitForPath("/share", 30_000))
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        web.waitForJs("location.pathname", "\"/share\"", 30_000)
        val f = frameOf(scenario)
        fun state(): String { var r = ""; scenario.onActivity { r = "list=${f.shownList} picture=${f.coldShowing} hosted=${f.hosted}" }; return r }
        waitUntil("the capture screen uncovered (${state()})") { state() == "list=null picture=false hosted=false" }
        // Longer than the copy's deadline and the launch screen's cap: nothing comes back over it, nothing reloads it.
        Thread.sleep(6_000)
        assertEquals("list=null picture=false hosted=false", state())
        assertEquals("the capture screen loaded once (${server.paths})", 1, server.paths.count { it.startsWith("/share") })
    }

    private fun coldShare(latencyMs: Long) {
        val (first, _) = openOnAList()
        Thread.sleep(1_000)
        first.moveToState(Lifecycle.State.CREATED)
        waitUntil("the list kept") { File(context.filesDir, ColdStart.VIEW_FILE).exists() && Prefs(context).frameColdRoute == "/project/home" }
        first.close()
        server.latencyMs = latencyMs
        server.paths.clear()
        val scenario = ActivityScenario.launch<MainActivity>(share())
        assertCaptureScreen(scenario)
        scenario.close()
    }

    private fun warmShare(latencyMs: Long) {
        val (scenario, _) = openOnAList()
        server.latencyMs = latencyMs
        server.paths.clear()
        context.startActivity(share().addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        assertCaptureScreen(scenario)
        assertFalse(scenario.state == Lifecycle.State.DESTROYED)
        scenario.close()
    }

    @Test fun aShareAtLaunchOverTheKeptList() = coldShare(0)
    @Test fun aShareAtLaunchOverTheKeptListOnASlowLink() = coldShare(800)
    @Test fun aShareAtLaunchOverTheKeptListOnAVerySlowLink() = coldShare(3_500)
    @Test fun aShareWhileAListIsOpen() = warmShare(0)
    @Test fun aShareWhileAListIsOpenOnASlowLink() = warmShare(800)
    @Test fun aShareWhileAListIsOpenOnAVerySlowLink() = warmShare(3_500)
}
