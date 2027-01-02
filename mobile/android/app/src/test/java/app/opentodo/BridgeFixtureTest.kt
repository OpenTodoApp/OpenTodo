package app.opentodo

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.file.Files
import java.time.LocalDate
import java.time.YearMonth
import java.util.Base64

/**
 * The bridge contract with the web app (native-shells "The bridge is optional"): the
 * files in mobile/contract/fixtures (on the test classpath as fixtures/) are the exact strings web/src/lib/shell.ts hands
 * over, written by web/src/lib/shellBridge.fixture.test.ts from the web app's own
 * builders, with what this shell must read from them. Neither side builds its own JSON.
 */
class BridgeFixtureTest {
    private fun fixture(name: String): JSONObject {
        val url = javaClass.classLoader!!.getResource("fixtures/$name")
        assertNotNull("missing bridge fixture $name (web: UPDATE_BRIDGE_FIXTURES=1)", url)
        return JSONObject(url!!.readText())
    }

    private fun nullableString(o: JSONObject, key: String): String? = if (o.isNull(key)) null else o.getString(key)

    private fun checkReminders(name: String) {
        val f = fixture(name)
        assertEquals(name, "scheduleReminders", f.getString("method"))
        val want = f.getJSONArray("expect")
        val got = ReminderSchedule.parse(f.getString("payload"), f.getLong("now"))
        assertEquals(name, (0 until want.length()).map { i ->
            val o = want.getJSONObject(i)
            ShellReminder(
                o.getString("id"), o.getString("taskId"), o.getLong("fireAt"), nullableString(o, "title"),
                nullableString(o, "due"), o.optBoolean("urgent", false),
            )
        }, got)
    }

    /** android-withdraw-without-push D2: the completed tasks' reminders the web app hands over, and which shown notifications go. */
    @Test fun withdrawalsFollowTheFixture() {
        val f = fixture("reminders-withdraw.json")
        assertEquals("withdrawReminders", f.getString("method"))
        val delivered = f.getJSONObject("expect").getJSONArray("delivered")
        val rows = (0 until delivered.length()).map { delivered.getJSONObject(it) }
        val id = { o: JSONObject -> o.getString("identifier").removePrefix("opentodo.reminder.") }
        assertEquals(
            rows.filter { it.getBoolean("removed") }.map(id).toSet(),
            ReminderSchedule.withdrawn(f.getString("payload"), rows.map { id(it) to it.getLong("at") }),
        )
        // What does not parse removes nothing, and does not stop the rest.
        val shown = listOf("a" to 10L, "b" to 10L)
        assertEquals(emptySet<String>(), ReminderSchedule.withdrawn("no json", shown))
        assertEquals(setOf("b"), ReminderSchedule.withdrawn("""[{"id":"a"},7,{"id":"b","before":10}]""", shown))
        // In the visible app, a background run and the Play build alike.
        for (screen in listOf(true, false)) for (play in listOf(true, false)) {
            assertTrue(Bridge.capabilityList(play = play, hasScreen = screen, background = !screen, sdkInt = 26, biometric = false).contains("withdraw-reminders"))
        }
        assertTrue(Bridge.script("1.0.0", listOf("reminders")).contains("withdrawReminders: function (json) { send('withdrawReminders', [String(json)]) }"))
    }

    /** A row's subtasks, done of all (widget-rows-like-app D1); null when the fixture says none. */
    private fun subtasks(r: JSONObject): WidgetModel.Subtasks? =
        r.optJSONObject("subtasks")?.let { WidgetModel.Subtasks(it.getInt("done"), it.getInt("total")) }

    private fun checkWidget(name: String) {
        val f = fixture(name)
        assertEquals(name, "publishWidget", f.getString("method"))
        val want = f.getJSONObject("expect")
        val rows: JSONArray = want.getJSONArray("rows")
        val expected = WidgetModel(
            updatedAt = want.getLong("updatedAt"),
            locked = want.getBoolean("locked"),
            count = want.getInt("count"),
            overdue = want.getInt("overdue"),
            canComplete = want.getBoolean("canComplete"),
            rows = (0 until rows.length()).map { i ->
                val r = rows.getJSONObject(i)
                WidgetModel.Row(r.getString("id"), nullableString(r, "title"), nullableString(r, "time"), nullableString(r, "date"), nullableString(r, "project"), r.getInt("priority"), r.getBoolean("overdue"), nullableString(r, "due"), nullableString(r, "deadline"), subtasks(r))
            },
            more = want.getInt("more"),
            upcoming = want.optJSONObject("upcoming")?.let { u ->
                val up = u.getJSONArray("rows")
                WidgetModel.Upcoming(
                    count = u.getInt("count"),
                    rows = (0 until up.length()).map { i ->
                        val r = up.getJSONObject(i)
                        WidgetModel.Row(r.getString("id"), nullableString(r, "title"), nullableString(r, "time"), r.getString("date"), nullableString(r, "project"), r.getInt("priority"), false, nullableString(r, "due"), nullableString(r, "deadline"), subtasks(r), r.getBoolean("projected"))
                    },
                    more = u.getInt("more"),
                )
            },
            // inbox-widget D1: the Inbox in the app's order, title and priority only.
            inbox = want.optJSONObject("inbox")?.let { i ->
                val list = i.getJSONArray("rows")
                WidgetModel.Inbox(
                    count = i.getInt("count"),
                    rows = (0 until list.length()).map { n ->
                        val r = list.getJSONObject(n)
                        WidgetModel.Row(r.getString("id"), nullableString(r, "title"), null, null, null, r.getInt("priority"), false, deadline = nullableString(r, "deadline"), subtasks = subtasks(r))
                    },
                    more = i.getInt("more"),
                )
            },
            // android-project-widget D1: the sidebar's projects, each with its name (none while locked), count and rows.
            projects = want.optJSONArray("projects")?.let { ps ->
                (0 until ps.length()).map { n ->
                    val p = ps.getJSONObject(n)
                    val list = p.getJSONArray("rows")
                    WidgetModel.Project(
                        id = p.getString("id"),
                        name = nullableString(p, "name"),
                        count = p.getInt("count"),
                        rows = (0 until list.length()).map { i ->
                            val r = list.getJSONObject(i)
                            WidgetModel.Row(r.getString("id"), nullableString(r, "title"), nullableString(r, "time"), null, null, r.getInt("priority"), false, nullableString(r, "due"), nullableString(r, "deadline"), subtasks(r))
                        },
                        more = p.getInt("more"),
                    )
                }
            },
            canCompleteOn = want.getBoolean("canCompleteOn"),
            canTomorrow = want.optBoolean("canTomorrow"),
            today = nullableString(want, "today"),
            dayStart = if (want.isNull("dayStart")) null else want.getInt("dayStart"),
            deadlineDates = want.getBoolean("deadlineDates"),
        )
        val payload = f.getString("payload")
        assertEquals(name, expected, WidgetModel.parse(payload))
        // android-upcoming-calendar-widgets D1: the calendar's days, its first day of the week and where a day opens.
        val calendar = want.optJSONObject("calendar")
        val got = CalendarModel.parse(payload)
        if (calendar == null) assertNull(name, got)
        else {
            val days = calendar.getJSONObject("days")
            val expectedDays = days.keys().asSequence().associateWith { days.getInt(it) }
            assertEquals(name, CalendarModel(want.getLong("updatedAt"), want.getBoolean("locked"), calendar.getInt("weekStart"), calendar.getBoolean("dayView"), expectedDays, nullableString(want, "today"), want.getInt("dayStart")), got?.copy(items = emptyMap(), done = emptyMap()))
            // calendar-widget-titles D1: every published day's titles are read, ids and titles as sent.
            val sent = org.json.JSONObject(payload).getJSONObject("calendar").optJSONObject("items")
            val sentTitles = sent?.keys()?.asSequence()?.associateWith { d -> sent.getJSONArray(d).let { a -> (0 until a.length()).map { a.getJSONObject(it).getString("title") } } }.orEmpty()
            assertEquals(name, sentTitles, got?.items?.mapValues { (_, list) -> list.map { it.title } })
        }
    }

    @Test fun reminders() = checkReminders("reminders.json")

    @Test fun remindersOfAnEncryptedAccountCarryNoTitles() = checkReminders("reminders-encrypted.json")

    @Test fun signOutEmptiesTheSchedule() = checkReminders("reminders-signed-out.json")

    /** android-urgent-alarms D3: Android reads the urgent flag of the shared hand-over and rings that reminder as an alarm. */
    @Test fun urgentRemindersFollowTheFixture() = checkReminders("reminders-urgent.json")

    @Test fun widget() = checkWidget("widget.json")

    @Test fun lockedWidget() = checkWidget("widget-locked.json")

    /** upcoming-widget-options: Start with Today and Show repeating occurrences, projected dates outside the count. */
    @Test fun upcomingOptionsWidget() = checkWidget("widget-upcoming-options.json")

    /** widget-rows-like-app D2: deadlines as dates. */
    @Test fun deadlineDatesWidget() = checkWidget("widget-deadline-dates.json")

    @Test fun signOutEmptiesTheWidget() = checkWidget("widget-signed-out.json")

    /** ios-app-icon-badge D5: the iPhone app's badge key changes nothing on Android. */
    @Test fun badgeKeyIsIgnored() = assertEquals(WidgetModel.parse(fixture("widget.json").getString("payload")), WidgetModel.parse(fixture("widget-badge.json").getString("payload")))

    /** completed-widget D1: the days and today's count the web app publishes, and counts only once locked. */
    private fun checkCompleted(name: String) {
        val f = fixture(name)
        assertEquals(name, "publishWidget", f.getString("method"))
        val want = f.getJSONObject("expect")
        val days = want.getJSONArray("days")
        val expected = CompletedModel(
            updatedAt = want.getLong("updatedAt"),
            locked = want.getBoolean("locked"),
            today = want.getInt("today"),
            days = (0 until days.length()).map { i -> days.getJSONObject(i).let { CompletedModel.Day(it.getString("day"), it.getInt("done")) } },
        )
        assertEquals(name, expected, CompletedModel.parse(f.getString("payload")))
    }

    @Test fun completedWidget() = checkCompleted("widget-completed.json")

    @Test fun lockedCompletedWidget() = checkCompleted("widget-completed-locked.json")

    /** A publication without completions (an older web app) leaves the Completed widget asking to open the app. */
    @Test fun completedWidgetNeedsAPublication() {
        assertEquals(null, CompletedModel.parse(fixture("widget.json").getString("payload")))
    }

    /** app-links D6: the link the web app hands openAppLink opens with its list, and the shared vectors hold. */
    @Test fun appLinks() {
        val f = fixture("app-links.json")
        val handed = f.getJSONArray("handed")
        assertEquals(1, handed.length())
        val call = handed.getJSONObject(0)
        assertTrue(AppLink.allows(AppLink.list(call.getString("schemes")), call.getString("url")))
        val v = f.getJSONObject("vectors")
        val links = v.getJSONArray("links")
        for (i in 0 until links.length()) {
            val c = links.getJSONObject(i)
            assertEquals(c.getString("url"), if (c.isNull("scheme")) null else c.getString("scheme"), AppLink.scheme(c.getString("url")))
        }
        val entries = v.getJSONArray("entries")
        for (i in 0 until entries.length()) {
            val c = entries.getJSONObject(i)
            assertEquals(c.getString("entry"), c.getBoolean("ok"), AppLink.validEntry(c.getString("entry")))
        }
        val allows = v.getJSONArray("allows")
        for (i in 0 until allows.length()) {
            val c = allows.getJSONObject(i)
            val list = c.getJSONArray("list").let { a -> (0 until a.length()).map { a.getString(it) } }
            assertEquals("$list ${c.getString("url")}", c.getBoolean("ok"), AppLink.allows(list, c.getString("url")))
        }
    }

    /** obsidian-origin: the note link the web app hands openExternal is accepted, and only the D2 shape is. */
    @Test fun obsidianNoteLinks() {
        val f = fixture("external-links.json")
        val handed = f.getJSONArray("handed")
        assertEquals(1, handed.length())
        for (i in 0 until handed.length()) assertTrue(handed.getString(i), ObsidianLink.valid(handed.getString(i)))
        val accepted = f.getJSONArray("accepted")
        for (i in 0 until accepted.length()) assertTrue(accepted.getString(i), ObsidianLink.valid(accepted.getString(i)))
        val refused = f.getJSONArray("refused")
        for (i in 0 until refused.length()) assertFalse(refused.getString(i), ObsidianLink.valid(refused.getString(i)))
    }

    /** theme-engine D8: the bars the web app hands over are read as written; a malformed payload is ignored. */
    @Test fun systemBars() {
        val f = fixture("system-bars.json")
        assertEquals("setSystemBars", f.getString("method"))
        val handed = f.getJSONArray("handed")
        assertTrue(handed.length() >= 2)
        for (i in 0 until handed.length()) {
            val h = handed.getJSONObject(i)
            val bars = SystemBars.parse(h.getString("payload"))
            assertNotNull(h.getString("payload"), bars)
            assertEquals(h.getString("payload"), 0xFF000000.toInt() or h.getString("color").substring(1).toInt(16), bars!!.color)
            assertEquals(h.getString("payload"), h.getBoolean("lightIcons"), bars.lightIcons)
        }
        val refused = f.getJSONArray("refused")
        for (i in 0 until refused.length()) assertEquals(refused.getString(i), null, SystemBars.parse(refused.getString(i)))
    }

    /** shell-repairs D2: the chunks the web app hands saveFile make the file, with its name and type; a malformed call fails. */
    @Test fun saveFile() {
        val f = fixture("save-file.json")
        assertEquals("saveFile", f.getString("method"))
        val calls = f.getJSONArray("calls")
        val want = f.getJSONObject("expect")
        val answers = want.getJSONArray("answers")
        assertEquals(calls.length(), answers.length())
        val dir = Files.createTempDirectory("opentodo-save-fixture").toFile()
        try {
            val save = FileSave(dir)
            for (i in 0 until calls.length()) {
                val step = save.accept(calls.getString(i))
                if (i < calls.length() - 1) {
                    assertEquals("call $i", FileSave.Step.More, step)
                    assertEquals("call $i", FileSave.MORE, answers.getString(i))
                    continue
                }
                // The last answer is the save dialog's: here the file it would be given.
                assertEquals(FileSave.SAVED, answers.getString(i))
                assertTrue("call $i gives the whole file", step is FileSave.Step.Whole)
                val whole = step as FileSave.Step.Whole
                assertEquals(want.getString("name"), whole.name)
                assertEquals(want.getString("type"), whole.type)
                assertEquals(want.getString("bytes"), Base64.getEncoder().encodeToString(whole.file.readBytes()))
            }
            val refused = f.getJSONArray("refused")
            assertTrue(refused.length() >= 1)
            for (i in 0 until refused.length()) {
                assertEquals(refused.getString(i), null, FileSave.parse(refused.getString(i)))
                assertEquals(refused.getString(i), FileSave.Step.Failed, FileSave(dir).accept(refused.getString(i)))
            }
        } finally {
            dir.deleteRecursively()
        }
    }

    /**
     * android-back-opens-sidebar: the visible app lists `root-back` and runs the fixture's script on
     * Back at its first screen; it stays only on the page's "true", and waits as long as the fixture says.
     */
    @Test fun rootBackFollowsTheFixture() {
        val f = fixture("root-back.json")
        assertEquals(f.getString("leftSwipeScript"), Bridge.ROOT_LEFT_SWIPE_SCRIPT)
        assertEquals(f.getString("leavingScript"), Bridge.ROOT_LEAVE_SCRIPT)
        assertEquals(f.getString("closeDrawerScript"), Bridge.CLOSE_PHONE_DRAWER_SCRIPT)
        assertEquals(f.getLong("waitMs"), Bridge.ROOT_BACK_WAIT_MS)
        val visible = Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 36, biometric = false)
        assertTrue(visible.toString(), visible.contains(f.getString("capability")))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 36, biometric = false).contains(f.getString("capability")))
        for (kind in listOf("leftSwipeAnswers", "closeDrawerAnswers")) {
            val answers = f.getJSONObject(kind)
            assertTrue(Bridge.rootBackHandled(answers.getString("handled")))
            for (k in listOf("declined", "withoutCapability", "nothingListens")) {
                assertFalse(k, Bridge.rootBackHandled(answers.getString(k)))
            }
        }
        // No answer (a page that never replied) and an empty one leave the app as before.
        assertFalse(Bridge.rootBackHandled(null))
        assertFalse(Bridge.rootBackHandled("null"))
    }

    /** android-app-lock D1: the web app's calls read, turn on and turn off; the answers are the two states. */
    @Test fun appLockFollowsTheFixture() {
        val f = fixture("app-lock.json")
        assertEquals("app-lock", f.getString("capability"))
        val calls = f.getJSONArray("calls")
        val wanted = listOf<Boolean?>(null, true, false)
        assertEquals(wanted.size, calls.length())
        for (i in 0 until calls.length()) assertEquals(wanted[i], AppLock.request(calls.getJSONArray(i).optString(0, "")))
        val answers = f.getJSONArray("answers")
        assertEquals(listOf(AppLock.answer(true), AppLock.answer(false)), (0 until answers.length()).map { answers.getString(it) })
    }

    /** shell-repairs D5: every kind the web app hands haptic has its feedback; an unknown one has none. */
    @Test fun haptics() {
        val f = fixture("haptics.json")
        assertEquals("haptic", f.getString("method"))
        val kinds = f.getJSONArray("kinds")
        assertTrue(kinds.length() >= 2)
        for (sdk in listOf(26, 30, 36)) {
            assertEquals(5, kinds.length())
            assertEquals(Haptic.constant("tick", sdk), Haptic.constant(f.getString("unknown"), sdk))
        }
    }

    /** The page side offers both methods: saveFile answers through the promise channel, haptic is sent only. */
    @Test fun thePageScriptHasTheNewMethods() {
        val script = Bridge.script("1.0.0", listOf("reminders", "files", "haptics"))
        assertTrue(script, script.contains("saveFile: function (json) { return call('saveFile', [String(json)]) }"))
        assertTrue(script, script.contains("haptic: function (kind) { send('haptic', [String(kind)]) }"))
        assertTrue(script, script.contains("\"files\"") && script.contains("\"haptics\""))
    }

    /** text-size D3: the page gets the system font scale as a number, and a bad one reads as 1. */
    @Test fun thePageScriptHandsTheFontScale() {
        assertTrue(Bridge.script("1.0.0", listOf("reminders"), textScale = 1.3f).contains("textScale: 1.3,"))
        assertTrue(Bridge.script("1.0.0", listOf("reminders")).contains("textScale: 1.0,"))
        assertEquals("1", Bridge.textScaleLiteral(Float.NaN))
        assertEquals("1", Bridge.textScaleLiteral(0f))
    }

    /** text-size D3: the system text zoom stays until the page applies the scale; an older page never says so. */
    @Test fun textZoomWaitsForThePage() {
        assertTrue(Bridge.script("1.0.0", listOf("reminders")).contains("textScaleApplied: function () { send('textScaleApplied', []) }"))
        assertEquals(130, Bridge.TextZoom.of(applied = false, system = 130))
        assertEquals(100, Bridge.TextZoom.of(applied = true, system = 130))
    }

    private fun strings(f: JSONObject, key: String): List<String> = f.getJSONArray(key).let { a -> (0 until a.length()).map { a.getString(it) } }

    /**
     * shell-reminders-on: what only the visible app, only a background run and both list.
     * `biometric` and `geofences` depend on the device and the store build and are not in the fixture.
     */
    @Test fun capabilitiesOfTheVisibleAppAndOfABackgroundRun() {
        val f = fixture("capabilities.json")
        val visibleOnly = strings(f, "visibleOnly")
        val backgroundOnly = strings(f, "backgroundOnly")
        val both = strings(f, "both")
        assertTrue(visibleOnly.contains("alarm-settings") && backgroundOnly.contains("background"))
        val visible = Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 34, biometric = false)
        for (c in visibleOnly + both) assertTrue("the visible app lists $c: $visible", visible.contains(c))
        for (c in backgroundOnly) assertFalse("the visible app does not list $c: $visible", visible.contains(c))
        val run = Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false)
        for (c in backgroundOnly + both) assertTrue("a background run lists $c: $run", run.contains(c))
        for (c in visibleOnly) assertFalse("a background run does not list $c: $run", run.contains(c))
    }

    /** Every shell's page script has the methods, whatever it lists: one without the capability does nothing. */
    @Test fun thePageScriptHasTheMethodsOfTheNewCapabilities() {
        val methods = fixture("capabilities.json").getJSONObject("methods")
        assertEquals("alarm-settings", methods.getString("openAlarmSettings"))
        assertEquals("background", methods.getString("backgroundDone"))
        assertEquals("completion-sound", methods.getString("playCompletionSound"))
        assertEquals("urgent-alarms", methods.getString("allowUrgentAlarms"))
        val script = Bridge.script("1.0.0", listOf("reminders", "widgets"))
        // backgroundDone may carry what the run saved (android-quick-add-notification D4).
        for (m in methods.keys()) assertTrue("$m in the page script", script.contains("$m: function () { send('$m', []) }") ||
            script.contains("$m: function (json) { send('$m', json == null ? [] : [String(json)]) }"))
    }

    /**
     * shell-reveal-on-paint D2: the web app's call after its first frame. Only the visible app,
     * which holds a launch screen, lists the capability; the call has no arguments.
     */
    @Test fun firstPaintFollowsTheFixture() {
        val f = fixture("painted.json")
        assertEquals("first-paint", f.getString("capability"))
        assertEquals("painted", f.getString("method"))
        val calls = f.getJSONArray("calls")
        assertEquals(1, calls.length())
        assertEquals(0, calls.getJSONArray(0).length())
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("first-paint"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("first-paint"))
        // native-list-reorder: the visible app's native lists send their route with `reorder`.
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("list-reorder"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("list-reorder"))
        // native-list-move: and carry a row into another section.
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("list-move"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("list-move"))
        // native-list-select: the native selection, with the same screen.
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("list-select"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("list-select"))
        // native-row-details: the visible app's native rows draw Detailed rows and every fact.
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("row-details"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("row-details"))
        // #3642: the phone drawer over the native list, with the same screen.
        assertTrue(Bridge.capabilityList(play = true, hasScreen = true, background = false, sdkInt = 34, biometric = false).contains("frame-drawer"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false).contains("frame-drawer"))
        assertTrue(Bridge.script("1.0.0", listOf("first-paint")).contains("painted: function () { send('painted', []) }"))
    }

    @Test fun completionSoundRespectsRingerMode() {
        assertTrue(CompletionSound.allowsSound(android.media.AudioManager.RINGER_MODE_NORMAL))
        assertFalse(CompletionSound.allowsSound(android.media.AudioManager.RINGER_MODE_SILENT))
        assertFalse(CompletionSound.allowsSound(android.media.AudioManager.RINGER_MODE_VIBRATE))
    }

    @Test fun completionSoundMatchesWebSamples() {
        val expected = fixture("completion-sound.json")
        val clip = CompletionSound.samples()
        assertEquals(expected.getInt("sampleRate"), CompletionSound.SAMPLE_RATE)
        assertEquals(expected.getInt("frames"), clip.size)
        val samples = expected.getJSONArray("samples")
        for (i in 0 until samples.length()) {
            val pair = samples.getJSONArray(i)
            val frame = pair.getInt(0)
            assertTrue("frame $frame", kotlin.math.abs(clip[frame].toInt() - pair.getInt(1)) <= 1)
        }
    }

    /** shell-reminders-on D3: `alarm-settings` needs a screen and Android 12; nothing else changes with the API level. */
    @Test fun alarmSettingsByApiLevelAndScreen() {
        assertFalse(Bridge.alarmSettings(hasScreen = true, sdkInt = 26))
        assertFalse(Bridge.alarmSettings(hasScreen = true, sdkInt = 30))
        assertTrue(Bridge.alarmSettings(hasScreen = true, sdkInt = 31))
        assertTrue(Bridge.alarmSettings(hasScreen = true, sdkInt = 36))
        assertFalse(Bridge.alarmSettings(hasScreen = false, sdkInt = 31))
        assertFalse(Bridge.alarmSettings(hasScreen = false, sdkInt = 36))
        val old = Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 30, biometric = false)
        val new = Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 31, biometric = false)
        assertEquals(old + "alarm-settings" + "urgent-alarms", new)
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 36, biometric = false).contains("alarm-settings"))
        // android-urgent-alarms D4: asking needs a person, so never in a background run.
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 36, biometric = false).contains("urgent-alarms"))
    }

    /** `background` only in a run without a screen; the Play build drops geofences; biometric needs a screen. */
    @Test fun capabilityListByBuildAndRun() {
        assertEquals(listOf("reminders", "widgets", "workspace-lists", "withdraw-reminders", "geofences", "push"), Bridge.capabilityList(play = false, hasScreen = false, background = false, sdkInt = 36, biometric = true))
        assertEquals(listOf("reminders", "widgets", "workspace-lists", "withdraw-reminders", "push", "background"), Bridge.capabilityList(play = true, hasScreen = false, background = true, sdkInt = 36, biometric = false))
        val visible = Bridge.capabilityList(play = true, hasScreen = true, background = true, sdkInt = 36, biometric = true)
        assertTrue("workspace-lists" in visible)
        assertFalse(visible.toString(), visible.contains("background") || visible.contains("geofences"))
        assertTrue(visible.toString(), visible.contains("biometric") && visible.contains("links"))
    }

    /**
     * shell-push D5: `push` in the visible app and in a background run (which reads pushState
     * to notice a new endpoint), in every build and on every Android version; the fixture
     * lists it under `both`.
     */
    @Test fun pushIsACapabilityOfEveryRun() {
        assertTrue(strings(fixture("capabilities.json"), "both").contains("push"))
        for (play in listOf(false, true)) for (sdk in listOf(26, 30, 33, 34, 36)) {
            assertTrue(Bridge.capabilityList(play = play, hasScreen = true, background = false, sdkInt = sdk, biometric = false).contains("push"))
            assertTrue(Bridge.capabilityList(play = play, hasScreen = false, background = true, sdkInt = sdk, biometric = false).contains("push"))
            assertTrue(Bridge.capabilityList(play = play, hasScreen = false, background = false, sdkInt = sdk, biometric = false).contains("push"))
        }
    }

    /** The answer of scheduleReminders: exact alarms only matter once notifications are allowed. */
    @Test fun reminderAnswers() {
        assertEquals("granted", Bridge.reminderAnswer(notifications = true, exact = true))
        assertEquals("exact-denied", Bridge.reminderAnswer(notifications = true, exact = false))
        assertEquals("denied", Bridge.reminderAnswer(notifications = false, exact = true))
        assertEquals("denied", Bridge.reminderAnswer(notifications = false, exact = false))
    }

    @Test fun addressesTheWebAppReads() {
        val f = fixture("actions.json")
        val actions = f.getJSONArray("reminderActions")
        for (i in 0 until actions.length()) {
            val a = actions.getJSONObject(i)
            assertEquals(a.getString("path"), ReminderSchedule.actionPath(a.getString("id"), a.getString("action"), a.optLong("at", 0)))
        }
        val tasks = f.getJSONArray("taskPaths")
        for (i in 0 until tasks.length()) {
            val t = tasks.getJSONObject(i)
            assertEquals(t.getString("path"), ReminderSchedule.taskPath(t.getString("taskId")))
        }
        assertEquals(f.getJSONObject("quickAdd").getString("path"), ReminderSchedule.QUICK_ADD_PATH)
        // android-widget-list D2: the Today widget's completion circle.
        val complete = f.getJSONArray("completePaths")
        assertTrue(complete.length() > 0)
        for (i in 0 until complete.length()) {
            val c = complete.getJSONObject(i)
            val ids = c.getJSONArray("taskIds").let { a -> (0 until a.length()).map { a.getString(it) } }
            assertEquals(c.getString("path"), WidgetStore.completePath(ids))
        }
        // android-upcoming-calendar-widgets D4: a calendar day and the month's name, with Calendar on and off.
        val calendar = f.getJSONArray("calendarPaths")
        assertTrue(calendar.length() > 0)
        for (i in 0 until calendar.length()) {
            val c = calendar.getJSONObject(i)
            val model = CalendarModel(0, false, 1, c.getBoolean("dayView"), emptyMap())
            val path = if (c.has("date")) model.dayPath(LocalDate.parse(c.getString("date"))) else model.monthPath(YearMonth.parse(c.getString("month")))
            assertEquals(c.toString(), c.getString("path"), path)
        }
    }

    @Test fun notificationButtonsInTheFixturesOrder() {
        val f = fixture("actions.json")
        fun order(key: String, id: String): List<String> {
            val arr = f.getJSONArray(key)
            return (0 until arr.length()).map { arr.getJSONObject(it) }.filter { it.getString("id") == id }.map { it.getString("action") }
        }
        assertEquals(order("reminderActions", "abc"), ReminderSchedule.REMINDER_ACTIONS)
        assertEquals(order("locationActions", "g-arrive"), ReminderSchedule.LOCATION_ACTIONS)
    }
}
