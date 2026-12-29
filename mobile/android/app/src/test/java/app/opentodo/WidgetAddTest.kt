package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A widget's + opens quick add on its own list (#3644). */
class WidgetAddTest {
    @Test fun theAddressNamesTheList() {
        assertEquals("/?add=&list=today", WidgetStore.addPath("today"))
        assertEquals("/?add=&list=project%3Ap1", WidgetStore.addPath("project:p1"))
    }

    @Test fun theNativeSheetOpensOnThatList() {
        assertEquals("/today", WidgetStore.addRoute(WidgetStore.addPath("today")))
        assertEquals("/upcoming", WidgetStore.addRoute(WidgetStore.addPath("upcoming")))
        assertEquals("/inbox", WidgetStore.addRoute(WidgetStore.addPath("inbox")))
        assertEquals("/project/p1", WidgetStore.addRoute(WidgetStore.addPath("project:p1")))
    }

    @Test fun anyOtherAddressHasNoList() {
        assertNull(WidgetStore.addRoute(ReminderSchedule.QUICK_ADD_PATH))
        assertNull(WidgetStore.addRoute("/?add=milk"))
        assertNull(WidgetStore.addRoute(WidgetStore.addPath("someday")))
        assertNull(WidgetStore.addRoute(WidgetStore.addPath("project:")))
    }

    /** Any app can send the address. */
    @Test fun anAddressThatDoesNotDecodeHasNoList() {
        assertNull(WidgetStore.addRoute("/?add=&list=%zz"))
        assertNull(WidgetStore.addRoute("/?add=&list=%"))
    }
}
