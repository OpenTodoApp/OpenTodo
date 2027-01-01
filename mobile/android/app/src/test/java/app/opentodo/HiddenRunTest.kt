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
        val text = javaClass.classLoader!!.getResource("fixtures/quick-add-notification.json")!!.readText()
        val done = JSONObject(text).getJSONArray("done")
        assertTrue((0 until done.length()).any { done.getJSONObject(it).getBoolean("failed") })
        for (i in 0 until done.length()) {
            val d = done.getJSONObject(i)
            assertEquals(d.toString(), d.getBoolean("failed"), runFailed(if (d.isNull("json")) null else d.getString("json")))
        }
        assertFalse(runFailed("not json"))
    }

    @Test fun habitWorkSurvivesAnOfflinePeriodLongerThanTheNormalRetryLimit() {
        val late = HiddenRunWorker.ACTION_ATTEMPTS + 3
        val failed = """{"added":[],"failed":true}"""
        val saved = """{"added":[],"habits":[{"id":"a","date":"2026-12-19","op":"check"}]}"""
        val entry = "a@2026-12-19:check"
        assertTrue(retriesHabit(entry, null, late, offline = true))
        assertTrue(retriesHabit(entry, failed, late, offline = true))
        assertFalse(retriesHabit(entry, saved, late, offline = true))
        assertFalse(retriesHabit(entry, saved, late, offline = false))
        assertTrue(retriesHabit(entry, failed, 0, offline = false))
        assertFalse(retriesHabit(entry, failed, late, offline = false))
    }

    @Test fun onlyTheRequestedDatedActionAcknowledgesTheTap() {
        val saved = """{"habits":[{"id":"a","date":"2026-12-19","op":"check","amount":2}]}"""
        val entry = "a@2026-12-19:check~2.0"
        assertFalse(retriesHabit(entry, saved, 0, offline = false))
        for (different in listOf("b@2026-12-19:check~2.0", "a@2026-12-20:check~2.0", "a@2026-12-19:uncheck", "a@2026-12-19:check", "a@2026-12-19:check~3.0")) {
            assertTrue(different, retriesHabit(different, saved, 0, offline = false))
        }
        assertTrue(retriesHabit(entry, """{"habits":[{}]}""", 0, offline = false))
        val extra = JSONObject(saved).apply { getJSONArray("habits").put(JSONObject()) }.toString()
        assertTrue(retriesHabit(entry, extra, 0, offline = false))
        val invalid = JSONObject(saved).apply { getJSONArray("habits").getJSONObject(0).put("amount", "2") }.toString()
        assertTrue(retriesHabit(entry, invalid, 0, offline = false))
    }

    @Test fun aNotificationActionThatWasNotStoredRunsAgainAFewTimes() {
        val done = ReminderSchedule.actionPath("r 1", "done", 1_800_000_000_000)
        val failed = "{\"added\":[],\"failed\":true}"
        // Stored: the run ends.
        assertFalse(retriesAction(done, heard = true, loadFailed = false, result = null, attempt = 0))
        // The web app says it did not store it, or the page did not load: again.
        assertTrue(retriesAction(done, heard = true, loadFailed = false, result = failed, attempt = 0))
        assertTrue(retriesAction(done, heard = false, loadFailed = true, result = null, attempt = 0))
        assertTrue(retriesAction(ReminderSchedule.actionPath("r", "snooze"), heard = false, loadFailed = true, result = null, attempt = 0))
        // Not forever.
        assertTrue(retriesAction(done, heard = false, loadFailed = true, result = null, attempt = HiddenRunWorker.ACTION_ATTEMPTS - 2))
        assertFalse(retriesAction(done, heard = false, loadFailed = true, result = null, attempt = HiddenRunWorker.ACTION_ATTEMPTS - 1))
        // The hourly refresh and other runs are not repeated.
        assertFalse(retriesAction("/", heard = false, loadFailed = true, result = failed, attempt = 0))
    }

    /** An older server's web app applies Done without calling backgroundDone: its run ends at the limit, as before. */
    @Test fun aPageThatLoadedAndSaidNothingIsNotRunAgain() {
        val done = ReminderSchedule.actionPath("r 1", "done", 1_800_000_000_000)
        assertFalse(retriesAction(done, heard = false, loadFailed = false, result = null, attempt = 0))
    }

    @Test fun theActionNamesTheFiringItAnswers() {
        assertEquals("/?reminder=r+1&action=done&at=1800000000000", ReminderSchedule.actionPath("r 1", "done", 1_800_000_000_000))
        assertEquals("/?reminder=r+1&action=done", ReminderSchedule.actionPath("r 1", "done"))
    }

    /** #2795: widget ticks a run did not store are kept and run again, a few times at most. */
    @Test fun aWidgetRunThatDidNotStoreItsTicksRunsAgain() {
        val failed = "{\"added\":[],\"failed\":true}"
        assertFalse(retriesWidget(heard = true, loadFailed = false, result = "{\"added\":[]}", attempt = 0))
        assertTrue(retriesWidget(heard = true, loadFailed = false, result = failed, attempt = 0))
        assertTrue(retriesWidget(heard = false, loadFailed = true, result = null, attempt = 0))
        assertFalse(retriesWidget(heard = false, loadFailed = true, result = null, attempt = HiddenRunWorker.ACTION_ATTEMPTS - 1))
        // An older web app that loaded and said nothing may have stored them.
        assertFalse(notStored(heard = false, loadFailed = false, result = null))
    }

    @Test fun aRunWaitsLongerForTheServerThanTheLaunchScreen() {
        assertTrue(HiddenRunWorker.COPY_DEADLINE_MS >= ShellCache.COPY_DEADLINE_MS)
        assertTrue(HiddenRunWorker.COPY_DEADLINE_MS < HiddenRunWorker.LIMIT_MS)
    }
}
