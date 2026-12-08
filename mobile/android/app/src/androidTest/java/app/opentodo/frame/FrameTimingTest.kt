package app.opentodo.frame

import android.os.ParcelFileDescriptor
import android.webkit.WebView
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.FakeServer
import app.opentodo.MainActivity
import app.opentodo.Prefs
import app.opentodo.R
import app.opentodo.context
import app.opentodo.finishAllActivities
import app.opentodo.js
import app.opentodo.resetApp
import app.opentodo.shell
import app.opentodo.waitForJs
import app.opentodo.waitUntil
import org.junit.After
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import org.json.JSONObject

/**
 * native-chrome-android 3.1 on the CI emulator: the launch to the first frame with and without
 * the cold start's picture, as `am start -W` reports it (the process is warm: the tests run in
 * it). The figures go to `frame-timing.txt` in the kit gallery's folder, which the CI job
 * prints; the phones' figures come from the same command by hand. The emulator draws in software, so these are for
 * regressions, not for the budget.
 */
@RunWith(AndroidJUnit4::class)
class FrameTimingTest {
    private lateinit var server: FakeServer
    private val coldFile get() = File(context.filesDir, ColdStart.FILE)
    private val viewFile get() = File(context.filesDir, ColdStart.VIEW_FILE)

    @Before fun setUp() {
        resetApp()
        coldFile.delete()
        viewFile.delete()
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
        viewFile.delete()
    }

    /** `TotalTime` of a launch from the launcher's intent, in ms. */
    private fun launch(): Long {
        val out = shell("am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n ${context.packageName}/app.opentodo.MainActivity")
        val ms = Regex("TotalTime: (\\d+)").find(out)?.groupValues?.get(1)?.toLong() ?: throw AssertionError("no TotalTime in: $out")
        Thread.sleep(2_000)
        finishAllActivities()
        return ms
    }

    @Test fun launchToFirstFrame() {
        // Without a picture the first frame waits for the page (shell-reveal-on-paint).
        val plain = List(3) { launch() }.sorted()[1]
        // A list kept by a stop, then the launches start from its picture.
        val scenario = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web: WebView
        scenario.onActivity { web = it.findViewById(R.id.web) }
        web.waitForJs("window.__frame && window.__frame.hosted", "true")
        web.js("window.__send('navigated', {route:'/today',canGoBack:false,depth:0,step:'replace',painted:true})")
        Thread.sleep(1_000)
        scenario.moveToState(Lifecycle.State.CREATED)
        waitUntil("the list kept") { coldFile.exists() }
        scenario.close()
        val picture = List(3) { launch().also { waitUntil("the list kept") { coldFile.exists() } } }.sorted()[1]

        // The native Today kept with the picture (native-today-android 3.1): drawn at once, the web view after it.
        finishAllActivities()
        val seeded = JSONObject(javaClass.classLoader!!.getResource("fixtures/today-seeded.json")!!.readText()).getString("data")
        server.rootPage = FrameTestPage.withToday(seeded)
        val withToday = ActivityScenario.launch(MainActivity::class.java)
        lateinit var web2: WebView
        waitUntil("the web view") { var w: WebView? = null; withToday.onActivity { w = it.findViewById(R.id.web) }; w?.let { web2 = it }; w != null }
        web2.waitForJs("window.__frame && window.__frame.hosted", "true")
        web2.js("window.__send('navigated', {route:'/today',canGoBack:false,depth:0,step:'replace',painted:true})")
        waitUntil("the native Today") { var v = false; withToday.onActivity { v = it.nativeFrame()?.today?.drawable == true }; v }
        Thread.sleep(1_000)
        withToday.moveToState(Lifecycle.State.CREATED)
        waitUntil("the view kept") { viewFile.exists() }
        withToday.close()
        val today = List(3) { launch().also { waitUntil("the view kept") { viewFile.exists() } } }.sorted()[1]
        val line = "launch to first frame, median of 3 (emulator, warm process): without the picture $plain ms, from the picture $picture ms, from the kept Today $today ms"
        android.util.Log.i("FrameTiming", line)
        // Beside the kit gallery's pictures, which the CI job pulls.
        shell("mkdir -p /data/local/tmp/kit-gallery")
        val (out, input) = InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommandRw("dd of=/data/local/tmp/kit-gallery/frame-timing.txt")
        ParcelFileDescriptor.AutoCloseOutputStream(input).use { it.write((line + "\n").toByteArray()) }
        ParcelFileDescriptor.AutoCloseInputStream(out).use { it.readBytes() }
        assertTrue("the picture's first frame within 2 s on the emulator: $line", picture < 2_000)
        assertTrue("the kept Today's first frame within 2 s on the emulator: $line", today < 2_000)
    }
}
