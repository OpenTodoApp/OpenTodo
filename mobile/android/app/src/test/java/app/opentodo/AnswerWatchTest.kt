package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** android-unreachable-server: a server that never answers ends in the copy or the error screen, never an empty web view. */
class AnswerWatchTest {
    @Test fun anUnansweredRequestIsDue() {
        val watch = AnswerWatch()
        val t = watch.asked()
        assertTrue(watch.due(t))
    }

    @Test fun anAnswerVoidsTheDeadline() {
        val watch = AnswerWatch()
        val t = watch.asked()
        watch.answered()
        assertFalse(watch.due(t))
    }

    @Test fun aNewerRequestVoidsTheOlderDeadline() {
        val watch = AnswerWatch()
        val first = watch.asked()
        val second = watch.asked()
        assertFalse(watch.due(first))
        assertTrue(watch.due(second))
    }

    @Test fun withACopyTheAppOpensBeforeTheLaunchScreenGoes() {
        assertTrue(ShellCache.answerDeadline(hasCopy = true) < LaunchHold.CAP_MS)
        assertEquals(ShellCache.Unanswered.OPEN_COPY, ShellCache.whenUnanswered(hasCopy = true, servingCopy = false))
    }

    @Test fun withoutACopyTheErrorScreenFollows() {
        assertEquals(10_000L, ShellCache.answerDeadline(hasCopy = false))
        assertEquals(ShellCache.Unanswered.SHOW_ERROR, ShellCache.whenUnanswered(hasCopy = false, servingCopy = false))
    }

    @Test fun theCopyIsNeverOpenedTwice() {
        // A page the copy does not hold (a task page) went to the network while the copy is served.
        assertEquals(ShellCache.Unanswered.SHOW_ERROR, ShellCache.whenUnanswered(hasCopy = true, servingCopy = true))
    }
}
