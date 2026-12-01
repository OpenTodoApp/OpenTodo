package app.opentodo

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.json.JSONObject
import org.junit.Test

/** shell-reminders-on D4: a background run ends when the web app says it is done, or at its limit. */
class HiddenRunTest {
    @Test fun theRunEndsOnTheSignal() = runBlocking {
        val done = CompletableDeferred<Unit>()
        launch { done.complete(Unit) }
        val start = System.nanoTime()
        assertTrue(awaitBackgroundDone(done, 60_000))
        assertTrue("ended on the signal, not at the limit", System.nanoTime() - start < 30_000_000_000L)
    }

    @Test fun aSignalBeforeTheWaitCounts() = runBlocking {
        assertTrue(awaitBackgroundDone(CompletableDeferred(Unit), 60_000))
    }

    @Test fun theRunEndsAtTheLimitWhenNothingIsHeard() = runBlocking {
        val done = CompletableDeferred<Unit>()
        assertFalse(awaitBackgroundDone(done, 50))
        assertFalse("the wait does not end the signal's source", done.isCancelled)
    }

    @Test fun theLimitIsNinetySeconds() {
        assertEquals(90_000L, HiddenRunWorker.LIMIT_MS)
    }

    /** #2183: the web app's `backgroundDone(json)` as the shared fixture captured it. */
    @Test fun readsWhetherTheRunsActionFailed() {
        val text = javaClass.classLoader!!.getResource("bridge/quick-add-notification.json")!!.readText()
        val done = JSONObject(text).getJSONArray("done")
        assertTrue((0 until done.length()).any { done.getJSONObject(it).getBoolean("failed") })
        for (i in 0 until done.length()) {
            val d = done.getJSONObject(i)
            assertEquals(d.toString(), d.getBoolean("failed"), runFailed(if (d.isNull("json")) null else d.getString("json")))
        }
        assertFalse(runFailed("not json"))
    }

    @Test fun aNotificationActionThatWasNotStoredRunsAgainAFewTimes() {
        val done = ReminderSchedule.actionPath("r 1", "done")
        val failed = "{\"added\":[],\"failed\":true}"
        // Stored: the run ends.
        assertFalse(retriesAction(done, heard = true, result = null, attempt = 0))
        // Failed, or not heard within the limit (the page never loaded, the web app hung): again.
        assertTrue(retriesAction(done, heard = true, result = failed, attempt = 0))
        assertTrue(retriesAction(done, heard = false, result = null, attempt = 0))
        assertTrue(retriesAction(ReminderSchedule.actionPath("r", "snooze"), heard = false, result = null, attempt = 0))
        // Not forever.
        assertTrue(retriesAction(done, heard = false, result = null, attempt = HiddenRunWorker.ACTION_ATTEMPTS - 2))
        assertFalse(retriesAction(done, heard = false, result = null, attempt = HiddenRunWorker.ACTION_ATTEMPTS - 1))
        // The hourly refresh and other runs are not repeated.
        assertFalse(retriesAction("/", heard = false, result = failed, attempt = 0))
    }
}
