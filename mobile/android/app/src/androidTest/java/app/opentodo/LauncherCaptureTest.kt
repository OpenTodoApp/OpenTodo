package app.opentodo

import android.content.Intent
import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** Exercise the explicit MainActivity intent already stored by gesture launchers. */
@RunWith(AndroidJUnit4::class)
class LauncherCaptureTest {
    private val server = FakeServer()

    @Before fun setUp() {
        resetApp()
        Prefs(context).server = server.origin
    }

    @After fun tearDown() {
        resetApp()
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

    private fun capture(path: String, expected: String, older: Boolean) {
        val plain = JSONObject(javaClass.classLoader!!.getResource("fixtures/quick-add-plain.json")!!.readText()).getString("data")
        server.rootPage = """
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
                if (m.args.text === ${JSONObject.quote(expected)}) fetch('/preview');
              }
            };
            port.postMessage(JSON.stringify({ v: 2, kind: 'event', id: 'ready', name: 'ready' }));
            </script>
        """.trimIndent()
        context.startActivity(Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("opentodo-open:" + Uri.encode(path)))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
        waitUntil("the configured preview or the full-app fallback", 12_000) {
            server.paths.any { it == "/preview" || it.startsWith("/?add=") }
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
    }
}
