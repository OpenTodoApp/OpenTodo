package app.opentodo

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.os.Build
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.rule.GrantPermissionRule
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class PinnedListNotificationTest {
    @get:Rule val compose = createEmptyComposeRule()
    @get:Rule val permission: GrantPermissionRule =
        if (Build.VERSION.SDK_INT >= 33) GrantPermissionRule.grant(Manifest.permission.POST_NOTIFICATIONS) else GrantPermissionRule.grant()

    private val manager get() = context.getSystemService(NotificationManager::class.java)
    private val date = "2026-07-14"
    private val prefs get() = Prefs(context)

    @Before fun setUp() {
        resetApp()
        publish()
    }

    @After fun tearDown() = resetApp()

    private var revision = 0L

    private fun publish(due: String = date, locked: Boolean = false) {
        WidgetStore.publish(context, """{"updatedAt":${++revision},"locked":$locked,"actions":["complete","complete-on"],
            "tasks":[{"id":"a","title":"Read","due":"$due"}],
            "upcoming":{"count":1,"tasks":[{"id":"a","date":"$date","title":"Read","due":"$due"}]},
            "views":[{"id":"v","name":"Secret","count":1,"tasks":[{"id":"a","title":"Read","due":"$due"}]}]}""")
    }

    private fun shown() = manager.activeNotifications.singleOrNull { it.tag == PinnedNotification.CHANNEL }?.notification

    private fun awaitNotification(): Notification {
        waitUntil("pinned notification") { shown() != null }
        return shown()!!
    }

    private fun tick(): PendingIntent {
        val row = WidgetModel.parse(prefs.widget)!!.upcoming!!.rows.single()
        return PinnedNotification.tick(context, prefs.pinnedList!!, row.id, date, row.due)
    }

    private fun send(tap: PendingIntent) {
        val sent = CountDownLatch(1)
        tap.send(0, { _, _, _, _, _ -> sent.countDown() }, null)
        assertTrue(sent.await(10, TimeUnit.SECONDS))
        InstrumentationRegistry.getInstrumentation().waitForIdleSync()
    }

    @Test fun privateAndRestoredOnlyWhileSelected() {
        assertNull(shown())
        assertFalse(PinnedNotification.pin(context, "view:gone"))
        assertTrue(PinnedNotification.pin(context, "view:v"))
        val n = awaitNotification()
        assertTrue(n.flags and Notification.FLAG_ONGOING_EVENT != 0)
        assertEquals(Notification.VISIBILITY_PRIVATE, n.visibility)
        assertEquals("Secret", n.extras.getString(Notification.EXTRA_TITLE))
        assertEquals(context.getString(R.string.pinned_list), n.publicVersion.extras.getString(Notification.EXTRA_TITLE))
        assertNull(n.publicVersion.extras.getCharSequence(Notification.EXTRA_TEXT))
        assertNull(n.publicVersion.bigContentView)
        assertNull(n.publicVersion.contentIntent)
        assertNull(manager.getNotificationChannel(PinnedNotification.CHANNEL).sound)
        assertFalse(prefs.pinnedList!!.contains("Secret"))
        publish(locked = true)
        waitUntil("hidden while locked") { shown() == null }
        assertFalse(PinnedNotification.pin(context, "today"))
        publish()
        awaitNotification()
        manager.cancel(PinnedNotification.CHANNEL, PinnedNotification.ID)
        waitUntil("dismissed") { shown() == null }
        PinnedNotification.restore(context)
        awaitNotification()
        WidgetStore.clear(context)
        waitUntil("sign-out") { shown() == null }
        assertNull(prefs.pinnedList)
        publish()
        PinnedNotification.restore(context)
        assertNull(shown())
    }

    @Test fun aRealRowClickUsesTheSharedOfflineQueueOnce() {
        assertTrue(PinnedNotification.pin(context, "upcoming"))
        val n = awaitNotification()
        val tap = tick()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val view = n.bigContentView.apply(context, FrameLayout(context))
            val rows = view.findViewById<LinearLayout>(R.id.pinned_rows)
            assertEquals(1, rows.childCount)
            assertEquals("Read", rows.findViewById<TextView>(R.id.row_title).text.toString())
            assertTrue(rows.findViewById<android.view.View>(R.id.row_check).performClick())
        }
        waitUntil("dated completion") { "a@$date" in WidgetStore.pending(context) }
        assertEquals(listOf("a@$date"), prefs.takeWidgetQueue())
        waitUntil("task gone") { shown()?.extras?.getCharSequence(Notification.EXTRA_TEXT) == context.getString(R.string.pinned_empty) }
        send(tap)
        assertTrue(prefs.takeWidgetQueue().isEmpty())
    }

    @Test fun lockAndSignOutInvalidateOldActionsAndUnsentCompletions() {
        assertTrue(PinnedNotification.pin(context, "upcoming"))
        val beforeLock = tick()
        publish(locked = true)
        publish()
        send(beforeLock)
        assertTrue(prefs.takeWidgetQueue().isEmpty())
        assertTrue(WidgetStore.pending(context).isEmpty())
        send(tick())
        waitUntil("new tap") { "a@$date" in WidgetStore.pending(context) }
        WidgetStore.clear(context)
        assertTrue(prefs.takeWidgetQueue().isEmpty())
        assertTrue(WidgetStore.pending(context).isEmpty())
    }

    @Test fun chooserRecoversFromAMissingViewAndLetsTheUserTurnItOff() {
        val missing = PinnedNotificationActivity.intent(context, "view:gone")
        ActivityScenario.launch<PinnedNotificationActivity>(missing).use {
            compose.onNodeWithText(context.getString(R.string.pinned_unpin)).assertDoesNotExist()
            compose.onNodeWithText(context.getString(R.string.widget_upcoming)).performClick()
        }
        assertEquals("upcoming", PinnedNotification.selected(context))
        awaitNotification()
        ActivityScenario.launch<PinnedNotificationActivity>(PinnedNotificationActivity.intent(context)).use {
            compose.onNodeWithText(context.getString(R.string.widget_upcoming)).assertIsSelected()
            compose.onNodeWithText(context.getString(R.string.pinned_unpin)).performClick()
        }
        waitUntil("unpin") { shown() == null }
        assertNull(PinnedNotification.selected(context))
    }

    @Test fun listMenuRequiresConfirmationAndCancelKeepsThePreviousPin() {
        assertTrue(PinnedNotification.pin(context, "today"))
        val before = prefs.pinnedList
        val intent = PinnedNotificationActivity.intent(context, "view:v")
        ActivityScenario.launch<PinnedNotificationActivity>(intent).use {
            compose.onNodeWithText("Secret").assertIsDisplayed()
            compose.onNodeWithText(context.getString(android.R.string.cancel)).performClick()
        }
        assertEquals(before, prefs.pinnedList)
        ActivityScenario.launch<PinnedNotificationActivity>(intent).use {
            compose.onNodeWithText(context.getString(R.string.pinned_pin)).performClick()
        }
        assertEquals("view:v", PinnedNotification.selected(context))
        ActivityScenario.launch<PinnedNotificationActivity>(intent).use {
            compose.onNodeWithText(context.getString(R.string.pinned_unpin)).performClick()
        }
        assertNull(PinnedNotification.selected(context))
    }

    @Test fun groupsUseWorkspaceNamesAndSwitchById() {
        WidgetStore.publish(context, """{"updatedAt":${++revision},"locked":false,
            "workspaces":[{"id":"h","name":"Home"},{"id":"w","name":"Work"}],
            "projects":[{"id":"a","name":"Books","workspaceId":"h"},{"id":"b","name":"Books","workspaceId":"w"}],
            "views":[{"id":"v","name":"Reading"}]}""")
        assertTrue(PinnedNotification.pin(context, "project:a"))
        ActivityScenario.launch<PinnedNotificationActivity>(PinnedNotificationActivity.intent(context)).use {
            compose.onNodeWithText(context.getString(R.string.frame_projects)).assertExists()
            compose.onNodeWithText(context.getString(R.string.widget_project_views)).assertExists()
            compose.onNodeWithText("Books · Home").assertIsSelected()
            compose.onNodeWithText("Books · Work").performClick()
        }
        assertEquals("project:b", PinnedNotification.selected(context))
    }

    @Test fun lockWhileOpenHidesNamesAndStillAllowsUnpin() {
        assertTrue(PinnedNotification.pin(context, "view:v"))
        ActivityScenario.launch<PinnedNotificationActivity>(PinnedNotificationActivity.intent(context)).use { picker ->
            compose.onNodeWithText("Secret").assertIsSelected()
            picker.onActivity { publish(locked = true) }
            compose.onNodeWithText("Secret").assertDoesNotExist()
            compose.onNodeWithText(context.getString(R.string.widget_project_unlock)).assertIsDisplayed()
            compose.onNodeWithText(context.getString(R.string.pinned_unpin)).performClick()
        }
        assertNull(PinnedNotification.selected(context))
    }

    @Test fun cannotReuseAnActionForAnotherListOccurrenceOrAccount() {
        assertTrue(PinnedNotification.pin(context, "upcoming"))
        val old = tick()
        assertTrue(PinnedNotification.pin(context, "today"))
        assertTrue(PinnedNotification.pin(context, "upcoming"))
        send(old)
        val current = tick()
        publish(due = "2026-07-21")
        send(current)
        publish(locked = true)
        send(current)
        WidgetStore.clear(context)
        publish()
        assertTrue(PinnedNotification.pin(context, "upcoming"))
        send(current)
        assertTrue(prefs.takeWidgetQueue().isEmpty())
        assertTrue(WidgetStore.pending(context).isEmpty())
    }
}
