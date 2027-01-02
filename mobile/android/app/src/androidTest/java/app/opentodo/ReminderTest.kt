package app.opentodo

import android.Manifest
import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.service.notification.StatusBarNotification
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.rule.GrantPermissionRule
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** Task 4.5: the handed-over schedule fires as notifications, with Snooze, Dismiss and a tap (native-shells D4). */
@RunWith(AndroidJUnit4::class)
class ReminderTest {
    @get:Rule val compose = createEmptyComposeRule()
    @get:Rule val notifications: GrantPermissionRule =
        if (Build.VERSION.SDK_INT >= 33) GrantPermissionRule.grant(Manifest.permission.POST_NOTIFICATIONS) else GrantPermissionRule.grant()

    private lateinit var server: FakeServer

    @Before fun setUp() {
        resetApp()
        allowExactAlarms()
        server = FakeServer()
        Prefs(context).server = server.origin
    }

    @After fun tearDown() {
        server.shutdown()
        resetApp()
    }

    private fun schedule(id: String, inMs: Long, title: String? = "Water the plants"): String {
        val r = JSONObject().put("id", id).put("taskId", "task-$id").put("fireAt", System.currentTimeMillis() + inMs)
        if (title != null) r.put("title", title)
        return JSONArray().put(r).toString()
    }

    /**
     * The pending section of `dumpsys alarm` (from its "63 pending alarms:" header to the next
     * line indented no deeper): the removal and delivery histories list the same tags.
     */
    private fun pendingSection(): List<String> {
        val lines = shell("dumpsys alarm").lines()
        val start = lines.indexOfFirst { Regex("""^\d+ pending alarms:""").containsMatchIn(it.trim()) }
        if (start < 0) return emptyList()
        val indent = lines[start].indexOfFirst { !it.isWhitespace() }
        val end = (start + 1 until lines.size).firstOrNull { i ->
            val l = lines[i]; l.isNotBlank() && l.indexOfFirst { !it.isWhitespace() } <= indent
        } ?: lines.size
        return lines.subList(start, end)
    }

    /**
     * The app's pending alarms (`tag=*walarm*:app.opentodo/.AlarmReceiver`). A debug build's
     * package (`app.opentodo.debug`) differs from the receiver's class package, so dumpsys
     * names the receiver in full there (`app.opentodo.debug/app.opentodo.AlarmReceiver`).
     */
    private fun armedAlarms(): Int {
        val receiver = ComponentName(context, AlarmReceiver::class.java).flattenToShortString()
        return pendingSection().count { it.contains("*walarm*:$receiver") }
    }

    private fun shown(id: String): StatusBarNotification? =
        context.getSystemService(NotificationManager::class.java).activeNotifications.firstOrNull { it.id == Notifier.notificationId(id) }

    private fun waitForNotification(id: String, timeoutMs: Long = 30_000): StatusBarNotification {
        var n: StatusBarNotification? = null
        waitUntil("the notification of $id", timeoutMs) { n = shown(id); n != null }
        return n!!
    }

    @Test fun anExactAlarmFiresTheNotification() {
        assertTrue("exact alarms allowed for the test", Scheduler.canExact(context))
        Scheduler.replace(context, schedule("r1", 3_000))
        val n = waitForNotification("r1")
        assertEquals("Water the plants", n.notification.extras.getString(Notification.EXTRA_TITLE))
        val actions = n.notification.actions.map { it.title.toString() }
        assertEquals(listOf(context.getString(R.string.action_done), context.getString(R.string.action_snooze), context.getString(R.string.action_dismiss)), actions)
    }

    @Test fun withoutExactAlarmsTheInexactFallbackIsArmed() {
        // Android may hold an inexact alarm back by minutes, so this checks it is armed, not that it fired.
        val before = armedAlarms()
        val list = ReminderSchedule.parse(schedule("r2", 60 * 60_000), System.currentTimeMillis())
        Prefs(context).reminders = ReminderSchedule.toJson(list)
        Scheduler.arm(context, list, exact = false)
        var armed = 0
        try {
            waitUntil("the inexact alarm in dumpsys alarm") { armed = armedAlarms(); armed > before }
            Scheduler.clear(context)
            waitUntil("the alarm to be cancelled") { armedAlarms() < armed }
        } catch (e: AssertionError) {
            val all = shell("dumpsys alarm").lines()
            val headers = all.filter { l -> l.isNotBlank() && l.indexOfFirst { !it.isWhitespace() } <= 2 }.take(60)
            val ours = all.withIndex().filter { it.value.contains(context.packageName) }.take(15).map { "${it.index}:${it.value.trim()}" }
            throw AssertionError("${e.message}; before=$before armed=$armed; headers: $headers; lines: $ours")
        }
    }

    @Test fun withoutATitleTheNotificationSaysReminder() {
        // No title handed over (titles off, or an encrypted account): the generic text.
        Scheduler.replace(context, schedule("r8", 60 * 60_000, title = null))
        assertTrue(Notifier.reminder(context, Scheduler.find(context, "r8")!!))
        assertEquals(context.getString(R.string.reminder_generic), waitForNotification("r8").notification.extras.getString(Notification.EXTRA_TITLE))
    }

    /** reminder-sound D3: a silent reminder goes on the quiet channel, which has no sound; the others stay on Reminders. */
    /** encrypted-reminder-titles D6: the lock screen's version, where Android hides private content. */
    @Test fun aHiddenLockScreenReadsReminder() {
        for (silent in listOf(false, true)) {
            val id = "public-$silent"
            Notifier.reminder(context, ShellReminder(id, "task-1", System.currentTimeMillis(), "Water the plants", "Today 14:00", silent = silent))
            val public = waitForNotification(id).notification.publicVersion
            assertEquals(context.getString(R.string.reminder_generic), public.extras.getCharSequence(Notification.EXTRA_TITLE).toString())
            assertNull(public.extras.getCharSequence(Notification.EXTRA_TEXT))
        }
    }

    /** encrypted-reminder-titles D6: locking takes the shown reminders away; a locked account's later publications take nothing. */
    @Test fun lockingTheAccountClosesShownReminders() {
        fun publish(locked: Boolean) = WidgetStore.publish(context, "{\"updatedAt\":1,\"locked\":$locked,\"count\":1,\"tasks\":[]}")
        fun show(id: String) = Notifier.reminder(context, ShellReminder(id, "task-$id", System.currentTimeMillis(), "Water the plants"))
        publish(false)
        show("one")
        show("two")
        waitForNotification("one")
        waitForNotification("two")
        publish(false)
        assertNotNull(shown("one"))
        publish(true)
        waitUntil("the reminders to close") { shown("one") == null && shown("two") == null }
        show("three")
        waitForNotification("three")
        publish(true)
        Thread.sleep(500)
        assertNotNull(shown("three"))
    }

    @Test fun aSilentReminderUsesTheQuietChannel() {
        val quiet = JSONObject().put("id", "r10").put("taskId", "task-r10").put("fireAt", System.currentTimeMillis() + 60 * 60_000).put("silent", true)
        Scheduler.replace(context, JSONArray().put(quiet).toString())
        assertTrue(Notifier.reminder(context, Scheduler.find(context, "r10")!!))
        assertEquals(Notifier.QUIET_CHANNEL, waitForNotification("r10").notification.channelId)
        val channel = context.getSystemService(NotificationManager::class.java).getNotificationChannel(Notifier.QUIET_CHANNEL)
        assertEquals(null, channel.sound)
        Scheduler.replace(context, schedule("r11", 60 * 60_000))
        assertTrue(Notifier.reminder(context, Scheduler.find(context, "r11")!!))
        assertEquals(Notifier.CHANNEL, waitForNotification("r11").notification.channelId)
    }

    /** android-withdraw-without-push: through the bridge, as the web app calls it once a task is completed. */
    @Test fun aCompletedTasksNotificationGoesWithoutAPush() {
        val fired = System.currentTimeMillis() - 60_000
        for (id in listOf("done", "next", "other")) assertTrue(Notifier.show(context, id, "task-$id", "Water the plants", fired))
        for (id in listOf("done", "next", "other")) waitForNotification(id)
        lateinit var web: WebView
        ActivityScenario.launch(MainActivity::class.java).onActivity { web = it.findViewById(R.id.web) }
        server.waitForPath("/")
        web.waitForJs("location.origin + location.pathname", "\"${server.origin}/\"")
        web.waitForJs("window.opentodoShell.capabilities.indexOf('withdraw-reminders') >= 0", "true")
        // "next" belongs to a repeating task whose earlier occurrence was completed before this one fired.
        val list = JSONArray().put(JSONObject().put("id", "done").put("before", fired + 30_000)).put(JSONObject().put("id", "next").put("before", fired - 30_000))
        web.js("window.opentodoShell.withdrawReminders(${JSONObject.quote(list.toString())}); 0")
        waitUntil("the completed task's notification to go") { shown("done") == null }
        assertTrue("the next occurrence's stays", shown("next") != null)
        assertTrue("another task's stays", shown("other") != null)
    }

    /** android-withdraw-without-push D6: armed by a reminder that shows, gone with it, and not armed while UnifiedPush delivers. */
    @Test fun aShowingReminderArmsTheNextSync() {
        assertTrue("nothing shows", !Scheduler.checkShown(context))
        val now = System.currentTimeMillis()
        Scheduler.replace(context, JSONArray().put(JSONObject().put("id", "r12").put("taskId", "task-12").put("fireAt", now)).toString())
        waitForNotification("r12")
        assertTrue(Scheduler.checkShown(context))
        Prefs(context).push = UnifiedPush.State("token", "org.example.push", "vapid", "https://push.example.org/x", WebPush.newKeys()).toJson()
        assertTrue("the push closes it", !Scheduler.checkShown(context))
        Prefs(context).push = null
        Notifier.withdraw(context, setOf("task-12"))
        waitUntil("the reminder to close") { shown("r12") == null }
        assertTrue("nothing shows any more", !Scheduler.checkShown(context))
    }

    @Test fun doneAppliesInTheBackgroundAtTheActionAddress() {
        Scheduler.replace(context, schedule("r9", 60 * 60_000))
        val r = Scheduler.find(context, "r9")!!
        assertTrue(Notifier.reminder(context, r))
        waitForNotification("r9").notification.actions[0].actionIntent.send()
        waitUntil("the notification to go") { shown("r9") == null }
        // #2183: the address names the firing the notification answered.
        assertEquals("/?reminder=r9&action=done&at=${r.fireAt}", server.waitForPath("/?reminder=", timeoutMs = 60_000))
    }

    @Test fun snoozeAppliesInTheBackgroundAtTheActionAddress() {
        Scheduler.replace(context, schedule("r3", 60 * 60_000))
        val r = Scheduler.find(context, "r3")!!
        assertTrue(Notifier.reminder(context, r))
        val n = waitForNotification("r3")
        n.notification.actions[1].actionIntent.send()
        waitUntil("the notification to go") { shown("r3") == null }
        // #2183: the address names the firing the notification answered.
        assertEquals("/?reminder=r3&action=snooze&at=${r.fireAt}", server.waitForPath("/?reminder=", timeoutMs = 60_000))
    }

    @Test fun pickerKeepsTheNotificationUntilConfirmedAndIgnoresAReplacedFiring() {
        val picker = ReminderNotificationAction.SNOOZE_UNTIL
        NotificationActions.save(context, listOf(ReminderNotificationAction.DONE, ReminderNotificationAction.SNOOZE_30M, picker))
        assertEquals(listOf(ReminderNotificationAction.DONE), NotificationActions.configured(context))
        Prefs(context).widget = """{"snoozeUntil":true}"""
        ActivityScenario.launch(NotificationActionsActivity::class.java)
        Scheduler.replace(context, schedule("pick", 60 * 60_000))
        val r = Scheduler.find(context, "pick")!!
        assertTrue(Notifier.reminder(context, r))
        val button = waitForNotification("pick").notification.actions[2]
        assertEquals(context.getString(R.string.action_snooze_until), button.title.toString())
        assertTrue(Notifier.isActive(context, r.id, r.fireAt))
        assertEquals(r.fireAt, Scheduler.find(context, r.id)?.fireAt)

        val later = r.copy(fireAt = r.fireAt + 120_000L)
        assertTrue(Notifier.reminder(context, later))
        waitUntil("new firing") { Notifier.isActive(context, r.id, later.fireAt) }
        ReminderActions.run(context, r.id, picker.wire, r.fireAt, r.fireAt + 600_000L)
        assertTrue(Notifier.isActive(context, r.id, later.fireAt))
        assertEquals(r.fireAt, Scheduler.find(context, r.id)?.fireAt)

        val target = later.fireAt + 600_000L
        ReminderActions.run(context, r.id, picker.wire, later.fireAt, target)
        waitUntil("confirmed snooze") { shown("pick") == null }
        assertEquals(target, Scheduler.find(context, r.id)!!.fireAt)
        // WorkManager may also deliver a previous run's retry to this test server.
        val firing = "/?reminder=pick&action=snooze&at=${later.fireAt}"
        assertEquals("$firing&until=$target", server.waitForPath(firing, timeoutMs = 60_000))
    }

    @Test fun dismissAppliesInTheBackgroundAtTheActionAddress() {
        Scheduler.replace(context, schedule("r4", 60 * 60_000))
        val r = Scheduler.find(context, "r4")!!
        assertTrue(Notifier.reminder(context, r))
        waitForNotification("r4").notification.actions[2].actionIntent.send()
        waitUntil("the notification to go") { shown("r4") == null }
        // #2183: the address names the firing the notification answered.
        assertEquals("/?reminder=r4&action=dismiss&at=${r.fireAt}", server.waitForPath("/?reminder=", timeoutMs = 60_000))
    }

    @Test fun aTapOpensTheTask() {
        // The app in front, as when Android delivers the tap (a test process may not start activities from the background).
        androidx.test.core.app.ActivityScenario.launch(MainActivity::class.java)
        server.waitForPath("/")
        Scheduler.replace(context, schedule("r5", 60 * 60_000))
        assertTrue(Notifier.reminder(context, Scheduler.find(context, "r5")!!))
        waitForNotification("r5").notification.contentIntent.send()
        assertEquals("/?task=task-r5", server.waitForPath("/?task="))
    }

    @Test fun aRebootArmsTheStoredScheduleAgain() {
        // As after a reboot: the schedule is stored, nothing is armed.
        val list = ReminderSchedule.parse(schedule("r6", 3_000), System.currentTimeMillis())
        Prefs(context).reminders = ReminderSchedule.toJson(list)
        BootReceiver().onReceive(context, Intent(Intent.ACTION_BOOT_COMPLETED))
        waitForNotification("r6")
    }

    @Test fun anEmptyHandOverClearsTheSchedule() {
        Scheduler.replace(context, schedule("r7", 60 * 60_000))
        Scheduler.replace(context, "[]")
        assertEquals("[]", Prefs(context).reminders)
    }
}
