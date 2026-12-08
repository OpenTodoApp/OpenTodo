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
        val patch = org.json.JSONObject(WearProtocol.editPatchJson(edit))
        assertEquals("Buy oat milk", patch.getString("title"))
        assertEquals(2, patch.getInt("priority"))
        assertEquals("2026-12-07", patch.getJSONObject("due").getString("date"))
        assertEquals("09:30", patch.getJSONObject("due").getString("time"))
        assertEquals("p1", patch.getString("project_id"))
        assertEquals(2, patch.getJSONArray("labels").length())

        val inboxEdit = WearProtocol.Action.Edit(
            taskId = "t2",
            title = "Inbox item",
            priority = 4,
            dueDate = null,
            projectId = null,
            workspaceId = "w1",
            labelIds = emptyList(),
        )
        val inboxPatch = org.json.JSONObject(WearProtocol.editPatchJson(inboxEdit))
        assertTrue(inboxPatch.isNull("due"))
        assertTrue(inboxPatch.isNull("project_id"))
        assertEquals("w1", inboxPatch.getString("workspace_id"))
        assertTrue(org.json.JSONObject(WearProtocol.uncompletePatchJson()).isNull("completed_at"))
        assertEquals(WearProtocol.Action.Refresh, WearProtocol.parseAction("""{"kind":"refresh"}"""))
    }

    @Test fun renameFromPartialSnapshotPreservesUnseenFields() {
        val raw = """{"kind":"edit","id":"t1","title":"New title","dueDate":null,"projectId":null,"labels":[],"priority":4,"fields":["title"]}"""
        val edit = WearProtocol.parseAction(raw) as WearProtocol.Action.Edit
        val patch = org.json.JSONObject(WearProtocol.editPatchJson(edit))
        assertEquals(setOf("title"), patch.keys().asSequence().toSet())
        assertEquals("New title", patch.getString("title"))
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
