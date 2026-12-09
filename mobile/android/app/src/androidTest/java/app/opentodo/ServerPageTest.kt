package app.opentodo

import android.webkit.WebView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ServerPageTest {
    @Test fun aNativeUpdateRequiresTheServerAtSchedulingAndAtExecution() {
        val main = InstrumentationRegistry.getInstrumentation()
        val server = "https://todo.example"
        val provider = "https://signin.example"
        var reported: String? = null
        lateinit var web: WebView
        main.runOnMainSync {
            // Report the earlier document to simulate a navigation racing an already scheduled update.
            web = object : WebView(context) {
                override fun getUrl(): String? = reported ?: super.getUrl()
            }
            web.settings.javaScriptEnabled = true
        }
        try {
            for ((document, seen, expected) in listOf(
                Triple(server, server, "1"),
                Triple(server, provider, "0"),
                Triple(provider, server, "0"),
            )) {
                main.runOnMainSync {
                    reported = seen
                    web.loadDataWithBaseURL("$document/", "<title>$seen</title>", "text/html", "utf-8", null)
                }
                web.waitForJs("window.location.origin + ' ' + document.title", "\"$document $seen\"")
                web.js("window.updated = 0")
                main.runOnMainSync { web.evaluateForServer(server, "window.updated = 1") }
                assertEquals(expected, web.js("window.updated"))
            }
        } finally {
            main.runOnMainSync { web.destroy() }
        }
    }
}
