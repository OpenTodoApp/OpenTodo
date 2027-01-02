package app.opentodo

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import java.util.concurrent.CopyOnWriteArrayList

@RunWith(AndroidJUnit4::class)
class HabitWidgetSyncTest {
    @Test fun anOlderRefreshCannotReplaceASavedCheckButALockAlwaysWins() {
        resetApp()
        val now = System.currentTimeMillis()
        fun publish(at: Long, checked: Boolean, locked: Boolean = false) {
            WidgetStore.publish(context, """{"updatedAt":$at,"today":"2026-12-25","locked":$locked,"count":0,"tasks":[],"actions":["habit-check"],"habits":[{"id":"read","checked":$checked}]}""")
        }
        try {
            publish(now, true)
            publish(now - 100, false)
            assertEquals(true, HabitModel.parse(Prefs(context).widget)?.habit("read")?.checked)
            publish(now - 50, false, locked = true)
            assertEquals(true, HabitModel.parse(Prefs(context).widget)?.locked)
        } finally {
            resetApp()
        }
    }

    @Test fun changingTimeZoneStillRequestsTheNewReminderSchedule() {
        val work = WorkManager.getInstance(context)
        work.cancelAllWork().result.get()
        work.pruneWork().result.get()
        resetApp()
        val server = FakeServer()
        try {
            server.rootPage = """<!doctype html><script>window.opentodoShell.backgroundDone("{}")</script>"""
            Prefs(context).server = server.origin
            BootReceiver().onReceive(context, android.content.Intent(android.content.Intent.ACTION_TIMEZONE_CHANGED))
            waitUntil("a refresh for the new time zone") { work.getWorkInfosForUniqueWork("pushed").get().isNotEmpty() }
        } finally {
            work.cancelAllWork().result.get()
            work.pruneWork().result.get()
            server.shutdown()
            resetApp()
        }
    }

    @Test fun anUpgradeRefreshesAnUnlockedPublicationWithoutCycleDates() {
        val work = WorkManager.getInstance(context)
        work.cancelAllWork().result.get()
        work.pruneWork().result.get()
        resetApp()
        val server = MockWebServer()
        server.enqueue(MockResponse().setHeader("Content-Type", "text/html").setBody(
            """<!doctype html><script>window.opentodoShell.backgroundDone("{}")</script>""",
        ))
        server.start()
        try {
            val prefs = Prefs(context)
            prefs.server = server.url("/").toString().removeSuffix("/").replace("127.0.0.1", "localhost")
            val replaced = android.content.Intent(android.content.Intent.ACTION_MY_PACKAGE_REPLACED)
            fun upgrade(locked: Boolean) {
                prefs.widget = """{"today":"${java.time.LocalDate.now()}","count":0,"tasks":[],"locked":$locked,
                    "actions":["habit-check"],"habits":[{"id":"read","checked":false}]}"""
                BootReceiver().onReceive(context, replaced)
            }
            fun refreshes() = work.getWorkInfosForUniqueWork("pushed").get()
            upgrade(true)
            assertEquals(0, refreshes().size)
            upgrade(false)
            waitUntil("connected refresh after upgrade") { refreshes().isNotEmpty() }
            assertEquals(NetworkType.CONNECTED, refreshes().single().constraints.requiredNetworkType)
        } finally {
            work.cancelAllWork().result.get()
            work.pruneWork().result.get()
            server.shutdown()
            resetApp()
        }
    }

    @Test fun anOfflineSaveGetsAConnectedSyncWithoutAnotherTap() {
        val work = WorkManager.getInstance(context)
        work.cancelAllWork().result.get()
        work.pruneWork().result.get()
        resetApp()
        val paths = CopyOnWriteArrayList<String>()
        val server = MockWebServer()
        val date = java.time.LocalDate.now().toString()
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path ?: "/"
                if (path != "/" && !path.startsWith("/habits?")) return MockResponse().setResponseCode(404)
                paths += path
                // The follow-up can load the page even if the sync endpoint is still down.
                val receipt = if (path == "/") """{"syncPending":true}""" else
                    """{"added":[],"habits":[{"id":"read","date":"$date","op":"check"}],"syncPending":true}"""
                return MockResponse().setHeader("Content-Type", "text/html").setBody(
                    """<!doctype html><script>window.opentodoShell.backgroundDone(JSON.stringify($receipt))</script>""",
                )
            }
        }
        server.start()
        try {
            val prefs = Prefs(context)
            prefs.server = server.url("/").toString().removeSuffix("/").replace("127.0.0.1", "localhost")
            prefs.widget = """{"today":"$date","locked":false,"actions":["habit-check"],"habits":[{"id":"read","checked":false}]}"""
            WidgetStore.toggleHabit(context, "read")
            fun sync() = work.getWorkInfosForUniqueWork(HiddenRunWorker.HABIT_SYNC).get().singleOrNull()
            waitUntil("a sync scheduled after the local save") { sync() != null }
            assertEquals(NetworkType.CONNECTED, sync()!!.constraints.requiredNetworkType)
            val tap = "/habits?habit=read%40$date%3Acheck"
            val network = context.getSystemService(ConnectivityManager::class.java)
            if (network.getNetworkCapabilities(network.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true) {
                waitUntil("the sync attempt to finish") {
                    paths.contains("/") && sync()?.let { it.runAttemptCount > 0 && it.state != WorkInfo.State.RUNNING } == true
                }
                assertEquals(WorkInfo.State.ENQUEUED, sync()!!.state)
                assertEquals(listOf(tap, "/"), paths.toList())
            } else {
                assertEquals(listOf(tap), paths.toList())
            }
        } finally {
            work.cancelAllWork().result.get()
            work.pruneWork().result.get()
            server.shutdown()
            resetApp()
        }
    }
}
