package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WearProtocolTest {
    @Test fun parsesCompleteAddHabitAndRefreshActions() {
        assertEquals(
            WearProtocol.Action.Complete("t1", "2026-12-06"),
            WearProtocol.parseAction("""{"kind":"complete","id":"t1","date":"2026-12-06"}"""),
        )
        assertEquals(
            WearProtocol.Action.Complete("t2", null),
            WearProtocol.parseAction("""{"kind":"complete","id":"t2","date":"bad"}"""),
        )
        val add = WearProtocol.parseAction("""{"kind":"add","text":"Buy milk","id":"abc-123"}""") as WearProtocol.Action.Add
        assertEquals("Buy milk", add.text)
        assertEquals("abc-123", add.id)
        assertEquals(
            WearProtocol.Action.Habit("h1"),
            WearProtocol.parseAction("""{"kind":"habit","id":"h1"}"""),
        )
        assertEquals(WearProtocol.Action.Refresh, WearProtocol.parseAction("""{"kind":"refresh"}"""))
    }

    @Test fun rejectsInvalidOrEmptyPayloads() {
        assertNull(WearProtocol.parseAction(null))
        assertNull(WearProtocol.parseAction("not-json"))
        assertNull(WearProtocol.parseAction("""{"kind":"unknown"}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"complete","id":""}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"add","text":"   "}"""))
        val generated = WearProtocol.parseAction("""{"kind":"add","text":"Call Alex"}""") as WearProtocol.Action.Add
        assertTrue(generated.id.isNotEmpty())
    }
}
