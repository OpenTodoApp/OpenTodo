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
        assertEquals(
            WearProtocol.Action.Uncomplete("t1"),
            WearProtocol.parseAction("""{"kind":"uncomplete","id":"t1"}"""),
        )
        val edit = WearProtocol.parseAction(
            """{"kind":"edit","id":"t1","title":"Buy oat milk","priority":2,"dueDate":"2026-12-07","dueTime":"09:30","projectId":"p1","labels":["l1","l2"]}""",
        ) as WearProtocol.Action.Edit
        assertEquals("t1", edit.taskId)
        assertEquals("Buy oat milk", edit.title)
        assertEquals(2, edit.priority)
        assertEquals("2026-12-07", edit.dueDate)
        assertEquals("09:30", edit.dueTime)
        assertEquals("p1", edit.projectId)
        assertEquals(listOf("l1", "l2"), edit.labelIds)
        assertEquals(WearProtocol.Action.Refresh, WearProtocol.parseAction("""{"kind":"refresh"}"""))
    }

    @Test fun renameFromPartialSnapshotPreservesUnseenFields() {
        val raw = """{"kind":"edit","id":"t1","title":"New title","dueDate":null,"projectId":null,"labels":[],"priority":4,"fields":["title"]}"""
        val edit = WearProtocol.parseAction(raw) as WearProtocol.Action.Edit
        assertEquals(setOf("title"), edit.changedFields)
        assertEquals("New title", edit.title)
    }

    @Test fun theWorkerRequiresAReceiptForItsOwnRequest() {
        val id = java.util.UUID.fromString("07767ca5-c252-4b79-862c-fce47c317850")
        assertNull(wearActionResult(null, id))
        assertNull(wearActionResult("""{"added":[]}""", id))
        assertNull(wearActionResult("""{"wear":{"id":"other","status":"applied"}}""", id))
        assertEquals("applied", wearActionResult("""{"wear":{"id":"$id","status":"applied"}}""", id))
    }

    @Test fun preUpgradeRequestsAreForwardedToTheEngine() {
        val patch = """{"completed_at":null}"""
        val action = org.json.JSONObject(requireNotNull(legacyWearAction("t1", patch, false)))
        assertEquals("legacyEdit", action.getString("kind"))
        assertEquals("t1", action.getString("id"))
        assertTrue(action.getJSONObject("patch").isNull("completed_at"))
    }

    @Test fun rejectsInvalidOrEmptyPayloads() {
        assertNull(WearProtocol.parseAction(null))
        assertNull(WearProtocol.parseAction("not-json"))
        assertNull(WearProtocol.parseAction("""{"kind":"unknown"}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"complete","id":""}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"uncomplete","id":""}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"edit","id":"t1","title":"   "}"""))
        assertNull(WearProtocol.parseAction("""{"kind":"add","text":"   "}"""))
        val generated = WearProtocol.parseAction("""{"kind":"add","text":"Call Alex"}""") as WearProtocol.Action.Add
        assertTrue(generated.id.isNotEmpty())
    }
}
