package app.opentodo.frame

import app.opentodo.frame.Frame.Companion.AddOutside
import org.junit.Assert.assertEquals
import org.junit.Test

/** #3643: a widget's "+" from a cold start opens the native sheet, not the web composer. */
class FrameAddOutsideTest {
    @Test
    fun hostedWaitsForTheFirstChromeEvenWithTheColdStartPlaceholder() {
        // The cold start draws placeholder chrome (shown, addTask null) before the page
        // sends its own; that placeholder must not send the add to the web sheet.
        assertEquals(AddOutside.WAIT, Frame.addOutside(hosted = true, chromeSeen = false, addTask = null))
        assertEquals(AddOutside.NATIVE, Frame.addOutside(hosted = true, chromeSeen = true, addTask = true))
    }

    @Test
    fun theWebSheetWhereThereIsNoNativeOne() {
        // An older web app's chrome says nothing of addTask; a screen adding a note says false.
        assertEquals(AddOutside.WEB, Frame.addOutside(hosted = true, chromeSeen = true, addTask = null))
        assertEquals(AddOutside.WEB, Frame.addOutside(hosted = true, chromeSeen = true, addTask = false))
        assertEquals(AddOutside.WEB, Frame.addOutside(hosted = false, chromeSeen = false, addTask = null))
    }
}
