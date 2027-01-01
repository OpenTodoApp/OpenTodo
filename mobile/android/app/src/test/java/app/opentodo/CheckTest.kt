package app.opentodo

import app.opentodo.kit.Check
import app.opentodo.kit.CheckState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The completion check's state machine (native-kit task 3.1), the same cases as the iOS app's `CheckTests`. */
class CheckTest {
    @Test
    fun completingFillsAtOnceWithTheSuccessHaptic() {
        assertEquals(Check.Tap(CheckState.PENDING, "success", Check.Ask.COMPLETE), Check.tap(CheckState.OPEN))
        assertTrue(Check.pops(CheckState.OPEN, CheckState.PENDING))
        assertTrue(Check.filled(CheckState.PENDING))
    }

    @Test
    fun aPendingCheckIgnoresTapsAndTheEnginesAnswerDoesNotPopAgain() {
        assertNull(Check.tap(CheckState.PENDING))
        assertFalse(Check.pops(CheckState.PENDING, CheckState.DONE))
    }

    @Test
    fun reopeningEmptiesWithoutHapticOrPop() {
        assertEquals(Check.Tap(CheckState.OPEN, null, Check.Ask.REOPEN), Check.tap(CheckState.DONE))
        assertFalse(Check.pops(CheckState.DONE, CheckState.OPEN))
        assertFalse(Check.filled(CheckState.OPEN))
    }

    @Test
    fun aTaskThePersonMayNotChangeIgnoresTaps() {
        for (s in CheckState.entries) assertNull(s.name, Check.tap(s, enabled = false))
    }

    @Test
    fun theRingFollowsThePriority() {
        assertEquals(listOf("p1", "p2", "p3", "borderInput", "borderInput"), listOf(1, 2, 3, 4, 0).map(Check::ring))
    }

    @Test
    fun filledCirclesFillP1AndP2LikeTheWebRow() {
        assertEquals(0.55f, Check.ringFill(1)!!, 0f)
        assertEquals(0.25f, Check.ringFill(2)!!, 0f)
        assertNull(Check.ringFill(3))
        assertNull(Check.ringFill(4))
    }

    @Test
    fun theRolesExistInTheFallbackTable() {
        for (role in listOf(Check.ring(1), Check.ring(2), Check.ring(3), Check.ring(4), Check.FILL, Check.MARK)) {
            assertTrue(role, app.opentodo.kit.FallbackRoles.LIGHT.containsKey(role))
        }
    }
}
