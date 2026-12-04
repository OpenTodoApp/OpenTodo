package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Test

/** push-categories D6: one Android channel per category, Reminders keeping the one they had. */
class PushCategoriesTest {
    private fun event(category: String, taskId: String? = "t1", completed: Boolean? = null, ruleId: String? = null) =
        UnifiedPush.Message.Event(category, taskId, null, completed, ruleId, null, null)

    @Test fun remindersKeepTheirChannel() {
        assertEquals(Notifier.CHANNEL, PushCategories.channelId(PushCategories.REMINDER))
    }

    @Test fun everyOtherCategoryHasItsOwnChannel() {
        val ids = PushCategories.EVENTS.map { PushCategories.channelId(it) }
        assertEquals(PushCategories.EVENTS.size, ids.toSet().size)
        for (id in ids) assert(id != Notifier.CHANNEL && id != Notifier.URGENT_CHANNEL && id != Focus.CHANNEL && id != QuickAddNotification.CHANNEL) { id }
    }

    /** The server's categories, in the delivery channels' order (internal/push Categories). */
    @Test fun theServersCategories() {
        assertEquals(listOf("assigned", "mentioned", "unblocked", "status", "page", "routine"), PushCategories.EVENTS)
    }

    @Test fun wordsAndTags() {
        assertEquals(PushCategories.Text.COMPLETED, PushCategories.text(event("status", completed = true)))
        assertEquals(PushCategories.Text.REOPENED, PushCategories.text(event("status", completed = false)))
        assertEquals(PushCategories.Text.PAGE_REPLIED, PushCategories.text(event("page")))
        assertEquals(PushCategories.Text.COMPLETED, PushCategories.text(event("page", completed = true)))
        assertEquals(PushCategories.Text.ROUTINE, PushCategories.text(event("routine", taskId = null, ruleId = "r1")))
        assertEquals("mentioned:t1", PushCategories.tag(event("mentioned")))
        assertEquals("routine:r1", PushCategories.tag(event("routine", taskId = null, ruleId = "r1")))
        assertEquals(ReminderSchedule.taskPath("t1"), PushCategories.path(event("assigned")))
        assertEquals("/", PushCategories.path(event("routine", taskId = null, ruleId = "r1")))
    }
}
