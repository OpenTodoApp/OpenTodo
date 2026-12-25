package app.opentodo

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** android-push-kinds: every kind a device can choose reads and shows as the web app shows it. */
class ActivityPushTest {
    private val s = object : ActivityPush.Strings {
        override fun assigned(name: String) = "$name assigned you a task"
        override fun completed(name: String) = "$name completed a task"
        override fun reopened(name: String) = "$name reopened a task"
        override fun changesBy(name: String) = "$name changed this project"
        override val mentioned = "Mentions"
        override val unblocked = "Ready to start"
        override val page = "Task page replies"
        override val routine = "Routine notices"
        override val changes = "A shared project changed"
        override val someone = "Someone"
    }

    private fun shown(json: String) = ActivityPush.parse(JSONObject(json))?.let { ActivityPush.shown(it, s) }

    private fun message(json: String) = UnifiedPush.message(json.toByteArray(), 0)

    @Test fun everyKindIsAMessage() {
        for (type in listOf("assigned", "status", "mentioned", "unblocked", "page")) {
            assertTrue(type, message("""{"type":"$type","taskId":"t1"}""") is UnifiedPush.Message.Activity)
        }
        assertTrue(message("""{"type":"routine","runId":"r1","ruleId":"x"}""") is UnifiedPush.Message.Activity)
        assertTrue(message("""{"type":"changes","projectId":"p1"}""") is UnifiedPush.Message.Activity)
        assertNull(message("""{"type":"somethingNew","taskId":"t1"}"""))
    }

    @Test fun aPushWithNothingToOpenShowsNothing() {
        assertNull(message("""{"type":"assigned"}"""))
        assertNull(message("""{"type":"changes","taskIds":["t1"]}"""))
        assertNull(message("""{"type":"routine"}"""))
        assertNull(message("""{"type":"mentioned","taskId":"${"x".repeat(101)}"}"""))
    }

    @Test fun anAssignmentAndAStatusChange() {
        assertEquals(ActivityPush.Shown("Ada assigned you a task", "Milk", "task:t1", "/?task=t1"),
            shown("""{"type":"assigned","taskId":"t1","actorName":"Ada","title":"Milk"}"""))
        assertEquals("Someone completed a task", shown("""{"type":"status","taskId":"t1","completed":true}""")!!.title)
        assertEquals("Ada reopened a task", shown("""{"type":"status","taskId":"t1","actorName":"Ada"}""")!!.title)
    }

    @Test fun theOtherCategoriesNameTheKindAndWhoActed() {
        assertEquals(ActivityPush.Shown("Mentions · Ada", "Milk", "task:t1", "/?task=t1"),
            shown("""{"type":"mentioned","taskId":"t1","actorName":"Ada","title":"Milk"}"""))
        assertEquals(ActivityPush.Shown("Ready to start", "", "task:t1", "/?task=t1"), shown("""{"type":"unblocked","taskId":"t1"}"""))
        assertEquals(ActivityPush.Shown("Routine notices", "Weekly: Failed", "routine:r 1", "/routines/w%2F1?run=r+1"),
            shown("""{"type":"routine","runId":"r 1","ruleId":"w/1","title":"Weekly","text":"Failed"}"""))
    }

    @Test fun changesToASharedProject() {
        assertEquals(ActivityPush.Shown("Groceries", "Ada: Milk, Bread +1", "project:p1", "/project/p1"),
            shown("""{"type":"changes","projectId":"p1","actorName":"Ada","title":"Groceries","titles":["Milk","Bread"],"taskIds":["a","b"],"count":3}"""))
        // Without content (sealed or the device's choice): the kind and who acted.
        assertEquals(ActivityPush.Shown("A shared project changed", "Ada changed this project", "project:p1", "/project/p1"),
            shown("""{"type":"changes","projectId":"p1","actorName":"Ada","count":3}"""))
    }

    @Test fun anEncryptedTitleIsNeverShown() {
        assertEquals("", shown("""{"type":"assigned","taskId":"t1","title":"enc:abc"}""")!!.body)
        assertEquals("A shared project changed", shown("""{"type":"changes","projectId":"p1","title":"enc:x"}""")!!.title)
    }
}
