package app.opentodo.frame

import app.opentodo.contract.ShellNavStep.POP
import app.opentodo.contract.ShellNavStep.PUSH
import app.opentodo.contract.ShellNavStep.REPLACE
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** native-chrome-android D1, D7: the frame's screens follow the web history, and the width rule. */
class NavStackTest {
    private val dropped = mutableListOf<String>()
    private val stack = NavStack<String>(pictures = 3) { dropped += it }

    @Test
    fun theFirstPageIsShownAsItIs() {
        assertEquals(Move.NONE, stack.navigated("/today", 0, REPLACE))
        assertEquals(1, stack.size)
    }

    @Test
    fun aTaskIsPushedAndBackPopsToTheList() {
        stack.navigated("/upcoming", 0, REPLACE)
        assertEquals(Move.PUSH, stack.navigated("/task/a", 2, PUSH))
        assertEquals("/upcoming", stack.below?.route)
        assertEquals(Move.POP, stack.navigated("/upcoming", 0, POP))
        assertEquals(1, stack.size)
        assertEquals("/upcoming", stack.top?.route)
    }

    @Test
    fun aLinkInsideAPageIsAPushEvenToAList() {
        // The scenario "A link inside a page": a project from a task, depth 2 to 0, is a new screen.
        stack.navigated("/upcoming", 0, REPLACE)
        stack.navigated("/task/a", 2, PUSH)
        assertEquals(Move.PUSH, stack.navigated("/project/p", 0, PUSH))
        assertEquals(3, stack.size)
    }

    @Test
    fun aSwitchBetweenListsHasNoMove() {
        stack.navigated("/today", 0, REPLACE)
        assertEquals(Move.NONE, stack.navigated("/upcoming", 0, PUSH))
        assertEquals(Move.NONE, stack.navigated("/today", 0, POP))
    }

    @Test
    fun aRepeatedReportChangesNothing() {
        stack.navigated("/today", 0, REPLACE)
        stack.navigated("/task/a", 2, PUSH)
        // The same route reported again (painted after not painted).
        assertEquals(Move.NONE, stack.navigated("/task/a", 2, PUSH))
        assertEquals(2, stack.size)
    }

    @Test
    fun aStepBackOverSeveralEntriesDropsTheirPictures() {
        stack.navigated("/today", 0, REPLACE)
        stack.navigated("/settings", 1, PUSH); stack.keep("settings")
        stack.navigated("/settings/you", 2, PUSH); stack.keep("you")
        assertEquals(Move.POP, stack.navigated("/today", 0, POP))
        assertEquals(1, stack.size)
        assertEquals(listOf("settings", "you"), dropped.sorted())
    }

    @Test
    fun aPopToARouteNotOnTheStackReplacesTheTop() {
        stack.navigated("/task/a", 2, REPLACE)
        assertEquals(Move.POP, stack.navigated("/today", 0, POP))
        assertEquals(1, stack.size)
        assertEquals("/today", stack.top?.route)
    }

    @Test
    fun atMostThreePicturesAreKeptHere() {
        stack.navigated("/today", 0, REPLACE); stack.keep("p0")
        for (i in 1..4) { stack.navigated("/task/$i", 2, PUSH); stack.keep("p$i") }
        assertEquals(listOf("p0", "p1"), dropped)
        assertEquals("p4", stack.top?.picture)
        // A new picture of the same screen replaces its old one.
        stack.keep("p4b")
        assertTrue("p4" in dropped)
    }

    @Test
    fun forgettingPicturesKeepsTheScreens() {
        stack.navigated("/today", 0, REPLACE); stack.keep("a")
        stack.navigated("/task/1", 2, PUSH); stack.keep("b")
        stack.forgetPictures()
        assertEquals(2, stack.size)
        assertNull(stack.top?.picture)
        stack.clear()
        assertEquals(0, stack.size)
    }

    @Test
    fun theWidthRule() {
        assertTrue(NavStack.framed(setting = true, widthDp = 411, onServerPage = true))
        assertFalse(NavStack.framed(setting = true, widthDp = 600, onServerPage = true))
        assertFalse(NavStack.framed(setting = true, widthDp = 700, onServerPage = true))
        assertFalse(NavStack.framed(setting = false, widthDp = 411, onServerPage = true))
        // A login wall or another site in the web view has no frame.
        assertFalse(NavStack.framed(setting = true, widthDp = 411, onServerPage = false))
    }

    /** native-tablet-android D1: the tablet frame from 600 dp, the pane from 900, the list beside it. */
    @Test
    fun theTabletWidths() {
        for (w in listOf(412, 599)) assertFalse("$w dp", NavStack.tablet(setting = true, widthDp = w, onServerPage = true))
        for (w in listOf(600, 673, 899, 900, 1280)) assertTrue("$w dp", NavStack.tablet(setting = true, widthDp = w, onServerPage = true))
        assertFalse(NavStack.tablet(setting = false, widthDp = 1280, onServerPage = true))
        assertFalse(NavStack.tablet(setting = true, widthDp = 1280, onServerPage = false))
        assertEquals(400, NavStack.listWidthDp(620))
        assertEquals(400, NavStack.listWidthDp(1000))
        assertEquals(440, NavStack.listWidthDp(1100))
    }

    @Test
    fun aPlaceOfTheBarStartsTheHistoryOver() {
        // android-back-tab-start-over: task 1, Today, task 2, Today; only the last Today stays.
        stack.navigated("/", 0, REPLACE)
        stack.navigated("/task/1", 2, PUSH)
        stack.navigated("/today", 0, PUSH)
        stack.navigated("/task/2", 2, PUSH)
        stack.navigated("/today", 0, PUSH)
        stack.startOver()
        assertEquals(1, stack.size)
        assertEquals("/today", stack.top?.route)
        assertNull(stack.below)
        assertEquals(Move.PUSH, stack.navigated("/task/3", 2, PUSH))
        assertEquals("/today", stack.below?.route)
    }

    @Test
    fun onlyAPlainPressOfTheBarStartsOver() {
        assertTrue(NavStack.startsOver(1000, 1200, PUSH, 0, barPlace = true))
        // No press, a hold (no time kept), too late, a task, a step back, a screen that is no place of the bar.
        assertFalse(NavStack.startsOver(null, 1200, PUSH, 0, barPlace = true))
        assertFalse(NavStack.startsOver(1000, 1000 + NavStack.START_OVER_MS + 1, PUSH, 0, barPlace = true))
        assertFalse(NavStack.startsOver(1000, 1200, PUSH, 2, barPlace = true))
        assertFalse(NavStack.startsOver(1000, 1200, POP, 0, barPlace = true))
        assertFalse(NavStack.startsOver(1000, 1200, PUSH, 0, barPlace = false))
    }
}
