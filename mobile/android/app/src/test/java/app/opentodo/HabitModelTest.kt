package app.opentodo

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HabitModelTest {
    private val now = 1_792_670_400_000L
    private val today = LocalDate.of(2026, 10, 22)

    private val unlockedJson = """
        {
          "updatedAt": 1792670400000,
          "locked": false,
          "count": 0,
          "overdue": 0,
          "tasks": [],
          "actions": ["complete", "complete-on", "habit-check"],
          "today": "2026-10-22",
          "dayStart": 240,
          "habits": [
            {
              "id": "h-read",
              "title": "Read 20 min",
              "checked": false,
              "state": "due",
              "streak": 4,
              "best": 12,
              "days": [
                {"day": "2026-10-20", "state": "done"},
                {"day": "2026-10-21", "state": "done"},
                {"day": "2026-10-22", "state": "pending"}
              ]
            },
            {
              "id": "h-water",
              "title": "Drink water",
              "checked": false,
              "state": "due",
              "streak": 1,
              "amount": 4,
              "goal": 8,
              "step": 2,
              "unit": "cups",
              "days": [
                {"day": "2026-10-21", "state": "done"},
                {"day": "2026-10-22", "state": "partial"}
              ]
            }
          ]
        }
    """.trimIndent()

    @Test
    fun `parses unlocked and locked habit publications`() {
        val model = HabitModel.parse(unlockedJson)
        assertNotNull(model)
        assertTrue(model!!.canCheck)
        assertEquals(2, model.habits.size)
        assertEquals("Read 20 min", model.habit("h-read")?.title)
        assertEquals(4, model.habit("h-read")?.streak)
        assertTrue(model.habit("h-water")!!.isAmount)
        assertEquals(4.0, model.habit("h-water")!!.amount!!, 0.001)
        assertEquals(8.0, model.habit("h-water")!!.goal!!, 0.001)

        val lockedJson = unlockedJson.replace("\"locked\": false", "\"locked\": true")
        val locked = HabitModel.parse(lockedJson)!!
        assertFalse(locked.canCheck)
        assertTrue(locked.pickable().isEmpty())
        assertNull(locked.habit("h-read")?.title)
        assertTrue(locked.habit("h-read")!!.days.isEmpty())
        assertEquals(4, locked.habit("h-read")?.streak)
    }

    @Test
    fun `optimistic check and uncheck flip state, streak and today cell and prune once confirmed`() {
        val model = HabitModel.parse(unlockedJson)!!
        val read = model.habit("h-read")!!

        // Tap to check in
        val op = HabitPending.nextOp(read)
        assertEquals(HabitPending.OP_CHECK, op)
        val pending = HabitPending.record(emptyMap(), read.id, "2026-10-22", op, false, now)
        val checked = HabitPending.apply(read, today, pending, now + 1000)
        assertTrue(checked.checked)
        assertEquals(5, checked.streak)
        assertEquals("done", checked.days.last().state)

        // Tap again to untick before sync
        val undoOp = HabitPending.nextOp(checked)
        assertEquals(HabitPending.OP_UNCHECK, undoOp)
        val pendingUndo = HabitPending.record(pending, read.id, "2026-10-22", undoOp, false, now + 2000)
        val unchecked = HabitPending.apply(read, today, pendingUndo, now + 3000)
        assertFalse(unchecked.checked)
        assertEquals(4, unchecked.streak)
        assertEquals("pending", unchecked.days.last().state)

        // Prune drops check once publication confirms checked = true
        val confirmedModel = model.copy(habits = listOf(read.copy(checked = true, streak = 5)))
        assertTrue(HabitPending.prune(pending, confirmedModel, now + 5000).isEmpty())

        // Prune drops expired entries after 30 minutes
        assertTrue(HabitPending.prune(pending, model, now + HabitPending.HIDE_MS + 1).isEmpty())
    }

    @Test
    fun `amount habit increments by step and resets on uncheck`() {
        val model = HabitModel.parse(unlockedJson)!!
        val water = model.habit("h-water")!!

        var pending = HabitPending.record(emptyMap(), water.id, "2026-10-22", HabitPending.OP_CHECK, true, now)
        val step1 = HabitPending.apply(water, today, pending, now + 100)
        assertEquals(6.0, step1.amount!!, 0.001)
        assertFalse(step1.checked)

        pending = HabitPending.record(pending, water.id, "2026-10-22", HabitPending.OP_CHECK, true, now + 200)
        val step2 = HabitPending.apply(water, today, pending, now + 300)
        assertEquals(8.0, step2.amount!!, 0.001)
        assertTrue(step2.checked)
        assertEquals("done", step2.days.last().state)

        assertEquals(HabitPending.OP_UNCHECK, HabitPending.nextOp(step2))
        pending = HabitPending.record(pending, water.id, "2026-10-22", HabitPending.OP_UNCHECK, true, now + 400)
        val cleared = HabitPending.apply(water, today, pending, now + 500)
        assertEquals(0.0, cleared.amount!!, 0.001)
        assertFalse(cleared.checked)
    }

    @Test fun amountTargetSurvivesIntermediatePublicationsAndRestart() {
        val model = HabitModel.parse(unlockedJson)!!
        val water = model.habit("h-water")!!
        val pending = HabitPending.record(emptyMap(), water.id, today.toString(), HabitPending.OP_CHECK, true, now, amount = 8.0)
        val intermediate = model.copy(habits = listOf(water.copy(amount = 6.0)), updatedAt = now + 100)
        val retained = HabitPending.prune(HabitPending.parse(HabitPending.toJson(pending)), intermediate, now + 200)
        val effective = HabitPending.apply(intermediate.habit(water.id)!!, today, retained, now + 200)
        assertEquals(8.0, effective.amount!!, 0.001)
        assertTrue(effective.checked)
        assertTrue(HabitPending.prune(retained, intermediate.copy(habits = listOf(effective)), now + 300).isEmpty())
    }

    @Test
    fun `day rollover resets checked state and slides window forward`() {
        val model = HabitModel.parse(unlockedJson)!!
        val doneRead = model.habit("h-read")!!.copy(
            checked = true,
            days = listOf(
                HabitModel.Day("2026-10-21", "done"),
                HabitModel.Day("2026-10-22", "done"),
            ),
        )
        val nextDay = HabitPending.apply(doneRead, LocalDate.of(2026, 10, 23), emptyMap(), now)
        val longGap = HabitPending.apply(doneRead, today.plusDays(90), emptyMap(), now)
        assertEquals(today.plusDays(90).toString(), longGap.days.last().day)
        assertFalse(nextDay.checked)
        assertEquals("2026-10-23", nextDay.days.last().day)
        assertEquals("pending", nextDay.days.last().state)
    }

    @Test
    fun `size modes and combined widget action paths work as specified`() {
        assertEquals(HabitWidget.SizeMode.COMPACT, HabitWidget.sizeMode(70, 70))
        assertEquals(HabitWidget.SizeMode.COMPACT, HabitWidget.sizeMode(120, 120))
        assertEquals(HabitWidget.SizeMode.COMPACT, HabitWidget.sizeMode(100, 200))
        assertEquals(HabitWidget.SizeMode.WIDE, HabitWidget.sizeMode(110, 60))
        assertEquals(HabitWidget.SizeMode.WIDE, HabitWidget.sizeMode(150, 75))
        assertEquals(HabitWidget.SizeMode.WIDE, HabitWidget.sizeMode(180, 60))
        assertEquals(HabitWidget.SizeMode.LARGE, HabitWidget.sizeMode(180, 160))
        assertFalse(HabitWidget.showWideStrip(150, 75))
        assertFalse(HabitWidget.showWideStrip(210, 60))
        assertTrue(HabitWidget.showWideStrip(210, 80))
        assertEquals(
            "/?complete=t1&habit=h-read%402026-10-22%3Acheck",
            WidgetStore.widgetActionPath(listOf("t1"), listOf("h-read@2026-10-22:check")),
        )
        assertEquals(
            "/habits?habit=h-read%402026-10-22%3Acheck",
            WidgetStore.widgetActionPath(emptyList(), listOf("h-read@2026-10-22:check")),
        )
        assertNull(WidgetStore.widgetActionPath(emptyList(), emptyList()))
        assertEquals(WidgetAction.Open("/habits/h-read"), WidgetAction.route(WidgetAction.KIND_OPEN_HABIT, "h-read"))
        assertEquals(WidgetAction.ToggleHabit("h-read"), WidgetAction.route(WidgetAction.KIND_HABIT_TOGGLE, "h-read"))
    }

    @Test
    fun `habit compat enriches only unlocked payloads missing habits`() {
        assertTrue(HabitCompat.needsEnrich("""{"updatedAt":1,"locked":false,"count":0,"tasks":[]}"""))
        assertFalse(HabitCompat.needsEnrich("""{"updatedAt":1,"locked":true,"count":0,"tasks":[]}"""))
        assertFalse(HabitCompat.needsEnrich(unlockedJson))
        assertFalse(HabitCompat.needsEnrich("""{"updatedAt":1,"locked":false,"_habitCompat":true,"habits":[]}"""))
        assertTrue(HabitCompat.hasNativeHabits(unlockedJson))
        assertFalse(HabitCompat.hasNativeHabits("""{"updatedAt":1,"locked":false,"_habitCompat":true,"habits":[]}"""))
        assertTrue(HabitCompat.enrichScript("""{"locked":false}""").contains("indexedDB.open('opentodo')"))
        assertTrue(HabitCompat.toggleScript().contains("data-check-in"))
        assertTrue(HabitCompat.toggleScript().contains("check|tiny|uncheck"))
    }

    @Test fun tinyHabitOptimisticAndUpgrade() {
        val base = HabitModel.Habit(
            id = "h1",
            title = "Read",
            checked = false,
            state = "due",
            streak = 3,
            days = listOf(HabitModel.Day("2026-10-12", "pending")),
        )
        val today = LocalDate.of(2026, 10, 12)
        val now = 1_000_000L
        assertEquals(HabitPending.OP_TINY, HabitPending.nextTinyOp(base))

        val pendingTiny = HabitPending.record(emptyMap(), "h1", "2026-10-12", HabitPending.OP_TINY, false, now)
        val roundTripped = HabitPending.parse(HabitPending.toJson(pendingTiny))
        val tinyApplied = HabitPending.apply(base, today, roundTripped, now + 1000)
        assertTrue(tinyApplied.checked)
        assertTrue(tinyApplied.isTiny)
        assertEquals(4, tinyApplied.streak)
        assertEquals("tiny", tinyApplied.days.last().state)
        assertEquals(HabitPending.OP_UNCHECK, HabitPending.nextTinyOp(tinyApplied))
        assertEquals(HabitPending.OP_CHECK, HabitPending.nextOp(tinyApplied, allowUpgradeFromTiny = true))
        assertEquals(HabitPending.OP_UNCHECK, HabitPending.nextOp(tinyApplied, allowUpgradeFromTiny = false))

        // Main check button upgrades tiny -> full check when tiny button is separate.
        val pendingFull = HabitPending.record(roundTripped, "h1", "2026-10-12", HabitPending.OP_CHECK, false, now + 2000)
        val fullApplied = HabitPending.apply(base, today, pendingFull, now + 3000)
        assertTrue(fullApplied.checked)
        assertFalse(fullApplied.isTiny)
        assertEquals(4, fullApplied.streak)
        assertEquals("done", fullApplied.days.last().state)
    }

    @Test fun olderBundleNeedsPublishedStateOrAnExplicitReceipt() {
        val model = HabitModel.parse(unlockedJson)!!
        val amount = HabitCompat.HabitAction("h-water", today.toString(), "check", 6.0)
        assertFalse(publishedHabitMatches(model, amount))
        assertTrue(publishedHabitMatches(model, amount.copy(amount = 4.0)))
        assertFalse(publishedHabitMatches(model, amount.copy(date = "2026-10-21", amount = 4.0)))
        assertTrue(publishedHabitMatches(model, HabitCompat.HabitAction("h-read", "2026-10-21", "check")))
        assertFalse(publishedHabitMatches(model, HabitCompat.HabitAction("h-read", "2026-10-21", "tiny")))
        assertTrue(habitReceipts("""{"added":[]}""").isEmpty())
        assertEquals(setOf(amount), habitReceipts("""{"habits":[{"id":"h-water","date":"2026-10-22","op":"check","amount":6}]}"""))
    }

    @Test fun habitCompatRestLogBodyCoversDoneTinyClearAndAmount() {
        val check = HabitCompat.parseWireEntry("h-read@2026-12-07:check")!!
        assertEquals("h-read", check.id)
        assertEquals("2026-12-07", check.date)
        assertEquals("check", check.op)
        assertNull(HabitCompat.parseWireEntry("malformed"))

        val doneBody = org.json.JSONObject(HabitCompat.restLogBody(check, null, "Europe/Berlin"))
        assertEquals("2026-12-07", doneBody.getString("date"))
        assertEquals("done", doneBody.getString("state"))
        assertEquals("Europe/Berlin", doneBody.getString("timezone"))

        val tiny = HabitCompat.parseWireEntry("h-read@2026-12-07:tiny")!!
        assertEquals("tiny", org.json.JSONObject(HabitCompat.restLogBody(tiny, null, "UTC")).getString("state"))

        val uncheck = HabitCompat.parseWireEntry("h-read@2026-12-07:uncheck")!!
        assertEquals("clear", org.json.JSONObject(HabitCompat.restLogBody(uncheck, null, "UTC")).getString("state"))

        val amountHabit = HabitModel.Habit(
            id = "h-water",
            title = "Water",
            checked = false,
            state = "due",
            streak = 0,
            days = emptyList(),
            goal = 8.0,
            step = 1.0,
            unit = "glasses",
        )
        val addBody = org.json.JSONObject(HabitCompat.restLogBody(check, amountHabit, "UTC"))
        assertEquals(1.0, addBody.getDouble("set_amount"), 0.001)
        assertFalse(addBody.has("state"))
        val queued = HabitCompat.parseWireEntry("h-water@2026-12-07:check~3.0")!!
        for (publishedAmount in listOf(2.0, 3.0)) {
            val replay = org.json.JSONObject(HabitCompat.restLogBody(queued, amountHabit.copy(amount = publishedAmount), "UTC"))
            assertEquals(3.0, replay.getDouble("set_amount"), 0.001)
            assertFalse(replay.has("amount"))
        }

        val clearAmtBody = org.json.JSONObject(HabitCompat.restLogBody(uncheck, amountHabit, "UTC"))
        assertEquals(0, clearAmtBody.getInt("set_amount"))
        assertFalse(clearAmtBody.has("state"))
    }
}
