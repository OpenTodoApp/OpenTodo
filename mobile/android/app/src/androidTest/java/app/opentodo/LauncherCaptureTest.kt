package app.opentodo

import android.content.Intent
import android.net.Uri
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import app.opentodo.surfaces.add.FIELD
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.RecordedRequest
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/** Exercise the explicit MainActivity intent already stored by gesture launchers. */
@RunWith(AndroidJUnit4::class)
class LauncherCaptureTest {
    @get:Rule val compose = createEmptyComposeRule()
    private val server = FakeServer()
    private val copy = ShellStore.open(File(context.filesDir, "shell-cache"), server.origin)

    @Before fun setUp() {
        resetApp()
        Prefs(context).server = server.origin
    }

    @After fun tearDown() {
        resetApp()
        copy.clear()
        server.shutdown()
    }

    @Test fun configuredGestureUsesThePreparedLine() {
        capture("/?add=Plan%20trip&workspace=office&project=home&label=l1&priority=1&due=tomorrow",
            "#Home @errand p1 tomorrow Plan trip", older = false)
    }

    @Test fun projectGestureUsesThePickerOnAnOlderServer() {
        capture("/?add=&project=home", "#Home ", older = true)
    }

    @Test fun olderServerProvidesEveryPickerToken() {
        capture("/?add=Plan%20trip&project=home&label=l1&priority=1&due=tomorrow",
            "#Home @errand p1 tomorrow Plan trip", older = true)
    }

    @Test fun coldGestureUsesTheSavedApp() {
        capture("/?add=", "", older = false, cached = true)
    }

    @Test fun coldGestureKeepsTheProjectWhenTheServiceWorkerNeedsTheDocument() {
        // A worker with no cached document asks the network, bypassing WebViewClient.
        val pages = server.server.dispatcher
        server.server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse =
                if (request.path == "/sw.js") MockResponse().setHeader("Content-Type", "text/javascript")
                    .setBody("self.onfetch = e => e.respondWith(fetch(e.request))")
                else pages.dispatch(request)
        }
        server.rootPage = """
            <!doctype html><script>
            navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
              .then(() => fetch('/worker-ready'));
            </script>
        """.trimIndent()
        ActivityScenario.launch(MainActivity::class.java).use { server.waitForPath("/worker-ready") }
        server.rootPage = null
        capture("/?add=&project=home", "#Home ", older = true, cached = true)
    }

    @Test fun slowColdStartWaitsForTheEditor() {
        capture("/?add=Plan", "Plan", older = false, startupMs = 7_000)
    }

    @Test fun lockedColdStartHandsTheOriginalLinkToTheApp() {
        val path = "/?add=Plan&project=home"
        savePage("""
            <!doctype html><script>
            window.opentodoShellChannel.postMessage(JSON.stringify({ v: 2, kind: 'event', id: 'lock', name: 'locked' }));
            </script>
        """.trimIndent())
        launch(path)
        server.waitForPath(path)
        compose.onNodeWithTag(FIELD).assertDoesNotExist()
    }

    private fun savePage(page: String) {
        val index = ShellCache.Entry("index.html", "test")
        assertTrue(copy.replace(copy.generation(), "test\tindex.html", listOf(index),
            mapOf(index.path to page.toByteArray()), null))
    }

    private fun launch(path: String) {
        context.startActivity(Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("opentodo-open:" + Uri.encode(path)))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
    }

    private fun capture(path: String, expected: String, older: Boolean, cached: Boolean = false, startupMs: Int = 0) {
        val plain = JSONObject(javaClass.classLoader!!.getResource("fixtures/quick-add-plain.json")!!.readText()).getString("data")
        val page = """
            <!doctype html><script>
            const port = window.opentodoShellChannel;
            port.onmessage = event => {
              const m = JSON.parse(event.data);
              const reply = result => port.postMessage(JSON.stringify({ v: 2, kind: 'answer', id: m.id, ...result }));
              if (m.kind === 'intent' && m.name === 'quick-add-preset' && m.args.path === ${JSONObject.quote(path)}) {
                if ($older) reply({ error: { code: 'invalid', message: 'unknown intent quick-add-preset' } });
                else reply({ data: { status: 'applied', text: ${JSONObject.quote(expected)} } });
              }
              if (m.kind === 'query' && m.name === 'quick-add') {
                const data = $plain;
                // The fixture includes a title. The empty editor's date choice contains only the date.
                const dates = data.tools.find(t => t.id === 'date').options;
                dates.find(o => o.id === 'tomorrow').line = 'tomorrow';
                reply({ data });
                if (m.args.text === ${JSONObject.quote(expected)}) fetch('/api/v1/preview');
              }
            };
            setTimeout(() => port.postMessage(JSON.stringify({ v: 2, kind: 'event', id: 'ready', name: 'ready' })), $startupMs);
            </script>
        """.trimIndent()
        // Only the chosen source has a working channel. API requests must still reach the server.
        if (cached) savePage(page) else server.rootPage = page
        launch(path)
        waitUntil("the configured preview or the full-app fallback") {
            server.paths.any { it == "/api/v1/preview" || it.startsWith("/?add=") }
        }
        assertFalse("Launcher fell through to the full app", server.paths.any { it.startsWith("/?add=") })
        waitUntil("the capture panel above the launcher") {
            var resumed = false
            InstrumentationRegistry.getInstrumentation().runOnMainSync {
                resumed = ActivityLifecycleMonitorRegistry.getInstance().getActivitiesInStage(Stage.RESUMED)
                    .any { it is QuickAddPanelActivity && !it.isFinishing }
            }
            resumed
        }
        compose.waitUntil(5_000) { compose.onAllNodesWithTag(FIELD).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag(FIELD).assertIsDisplayed().assertIsFocused()
    }
}
