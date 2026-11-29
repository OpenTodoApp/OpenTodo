package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** android-unreachable-server: a server that never answers ends in the copy or the error screen, never an empty web view. */
class AnswerWatchTest {
    private val base = "http://192.168.1.20:8080"
    private val copy = setOf("index.html", "assets/app.js")

    @Test fun anUnansweredRequestIsDue() {
        val watch = AnswerWatch()
        val t = watch.asked("$base/")
        assertTrue(watch.due(t))
        assertEquals("$base/", watch.waiting())
    }

    @Test fun anAnswerVoidsTheDeadline() {
        val watch = AnswerWatch()
        val t = watch.asked("$base/")
        watch.answered()
        assertFalse(watch.due(t))
        assertNull(watch.waiting())
    }

    @Test fun aNewerRequestVoidsTheOlderDeadline() {
        val watch = AnswerWatch()
        val first = watch.asked("$base/")
        val second = watch.asked("$base/today")
        assertFalse(watch.due(first))
        assertTrue(watch.due(second))
    }

    @Test fun theLaunchScreenCoversTheCopysLoad() {
        // Cold start at 1 000; the server has not answered at the copy's deadline.
        val hold = LaunchHold(startedAt = 1_000)
        val opened = 1_000 + ShellCache.COPY_DEADLINE_MS
        assertTrue(hold.holds(opened))
        hold.extend(opened)
        // The copy's page gets a whole cap from then, past the first cap at 6 000.
        assertTrue(hold.holds(6_500))
        assertTrue(hold.holds(opened + LaunchHold.CAP_MS - 1))
        assertFalse(hold.holds(opened + LaunchHold.CAP_MS))
        // The copy's page loads: the launch screen goes with it.
        hold.loaded(4_200)
        assertFalse(hold.holds(4_700))
    }

    @Test fun theCopyAtTheCapStillGetsTheLaunchScreen() {
        val hold = LaunchHold(startedAt = 1_000)
        hold.extend(6_000)
        assertTrue(hold.holds(10_999))
    }

    @Test fun nothingRevivesAShownLaunchScreen() {
        val hold = LaunchHold(startedAt = 1_000)
        hold.show()
        hold.extend(2_000)
        assertFalse(hold.holds(2_000))
    }

    @Test fun withACopyTheAppOpensFromIt() {
        assertEquals(ShellCache.Unanswered.OPEN_COPY, ShellCache.whenUnanswered(hasCopy = true, servingCopy = false))
    }

    @Test fun withoutACopyTheErrorScreenFollows() {
        assertEquals(ShellCache.Unanswered.SHOW_ERROR, ShellCache.whenUnanswered(hasCopy = false, servingCopy = false))
    }

    @Test fun theCopyIsNeverOpenedTwice() {
        assertEquals(ShellCache.Unanswered.SHOW_ERROR, ShellCache.whenUnanswered(hasCopy = true, servingCopy = true))
    }

    @Test fun theCopyOpensThePageItHolds() {
        assertEquals("$base/today?task=1", ShellCache.copyUrl("$base/today?task=1", base, copy))
        assertEquals("$base/", ShellCache.copyUrl("$base/", base, copy))
    }

    @Test fun aPageTheCopyCannotServeOpensTheAppsStart() {
        assertEquals("$base/", ShellCache.copyUrl("$base/t/abc", base, copy))
        assertEquals("$base/", ShellCache.copyUrl("$base/api/v1/health", base, copy))
    }
}
