package app.opentodo

import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HabitModelTest {
    @Test fun historyDoesNotCollideWithTheIphoneSummary() {
        val summary = """{"kept":0,"due":0,"rows":[]}"""
        val json = """{"habits":$summary,"habitHistory":[{"id":"read","checked":true}]}"""
        assertEquals("read", HabitModel.parse(json)!!.habits.single().id)
        assertNull(HabitModel.parse("""{"habits":$summary}"""))
    }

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

        var pending = HabitPending.record(emptyMap(), water.id, "2026-10-22", HabitPending.OP_CHECK, true, now, 6.0)
        val step1 = HabitPending.apply(water, today, pending, now + 100)
        assertEquals(6.0, step1.amount!!, 0.001)
        assertFalse(step1.checked)

        pending = HabitPending.record(pending, water.id, "2026-10-22", HabitPending.OP_CHECK, true, now + 200, 8.0)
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

    @Test fun yesterdayClearsEvenWhenTheHistoryIsMissing() {
        val json = """{"today":"2026-10-22","dayStart":240,"habits":[{"id":"run","checked":true,"amount":8,"goal":8,"step":2}]}"""
        val model = HabitModel.parse(json)!!
        val habit = model.habits.single()
        val at = today.plusDays(1).atTime(4, 0)
        assertTrue(HabitPending.apply(habit, model.logicalToday(at.minusMinutes(1)), emptyMap(), now).checked)
        val morning = HabitPending.apply(habit, model.logicalToday(at), emptyMap(), now)
        assertFalse(morning.checked)
        assertEquals(0.0, morning.amount!!, 0.001)
        assertEquals(HabitPending.OP_CHECK, HabitPending.nextOp(morning))
        assertEquals(today.plusDays(1), HabitModel.parse(json.replace("\"dayStart\":240,", ""))!!.logicalToday(at))
    }

    @Test fun weeklyCheckSurvivesOnlyItsCycleAndUndoUsesTheActualDay() {
        val json = """{"today":"2026-10-22","dayStart":0,"habits":[{"id":"run","checked":true,"checkedOn":"2026-10-22",
            "cycleEnd":"2026-10-25","target":1,"kept":1,"period":"week","days":[{"day":"2026-10-22","state":"done"}]}]}"""
        val habit = HabitModel.parse(json)!!.habits.single()
        val sunday = today.plusDays(3)
        val kept = HabitPending.apply(habit, sunday, emptyMap(), now)
        assertTrue(kept.checked)
        assertEquals(HabitPending.OP_UNCHECK, HabitPending.nextOp(kept))
        assertEquals(listOf("2026-10-22"), kept.days.filter { it.state == "done" }.map { it.day })
        val undo = HabitPending.record(emptyMap(), habit.id, today.toString(), HabitPending.OP_UNCHECK, false, now)
        val undone = HabitPending.apply(habit, sunday, undo, now)
        assertFalse(undone.checked)
        assertEquals(0, undone.kept)
        assertFalse(undone.days.any { it.state == "done" })
        val monday = HabitPending.apply(habit, sunday.plusDays(1), emptyMap(), now)
        assertFalse(monday.checked)
        assertEquals(0, monday.kept)
        assertEquals("done", monday.days.first().state)
    }

    @Test fun partialTargetResetsOnlyTheDailyButtonAndKeepsNewerTaps() {
        val model = HabitModel.parse("""{"today":"2026-10-22","habits":[{"id":"swim","checked":true,"cycleEnd":"2026-10-31",
            "period":"month","kept":1,"target":3,"days":[{"day":"2026-10-22","state":"done"}]}]}""")!!
        val h = model.habits.single()
        val next = today.plusDays(1)
        val tomorrow = HabitPending.apply(h, next, emptyMap(), now)
        assertFalse(tomorrow.checked)
        assertEquals(1, tomorrow.kept)
        assertEquals(0, HabitPending.apply(h, LocalDate.of(2026, 11, 1), emptyMap(), now).kept)
        val tap = HabitPending.record(emptyMap(), h.id, next.toString(), HabitPending.OP_CHECK, false, now)
        assertEquals(tap, HabitPending.prune(tap, model, now + 1))
        assertEquals(2, HabitPending.apply(h, next, tap, now + 1).kept)
    }

    @Test fun anUnconfirmedTapJustBeforeDayStartStaysOnItsDay() {
        val daily = HabitModel.parse(unlockedJson)!!.habit("h-read")!!
        val tap = HabitPending.record(emptyMap(), daily.id, today.toString(), HabitPending.OP_TINY, false, now)
        val morning = today.plusDays(1)
        val fresh = HabitPending.apply(daily, morning, tap, now + 30_000)
        assertFalse(fresh.checked)
        assertFalse(fresh.isTiny)
        assertEquals(morning.toString(), fresh.actionDate(morning))
        assertEquals("tiny", fresh.days.first { it.day == today.toString() }.state)
        val weekly = daily.copy(cycleEnd = today.plusDays(3))
        val held = HabitPending.apply(weekly, morning, tap, now + 30_000)
        assertTrue(held.checked)
        assertTrue(held.isTiny)
        assertEquals(today.toString(), held.actionDate(morning))
        val full = HabitPending.record(tap, daily.id, held.actionDate(morning), HabitPending.OP_CHECK, false, now + 31_000)
        assertFalse(HabitPending.apply(weekly, morning, full, now + 31_100).isTiny)
    }

    @Test fun aFreshPublicationKeepsAnUndoOnTheCarriedCheckUntilConfirmed() {
        val json = """{"today":"2026-10-24","habits":[{"id":"read","checked":true,"checkedOn":"2026-10-22","cycleEnd":"2026-10-25"}]}"""
        val model = HabitModel.parse(json)!!
        val habit = model.habits.single()
        val undo = HabitPending.record(emptyMap(), habit.id, today.toString(), HabitPending.OP_UNCHECK, false, now)
        assertEquals(undo, HabitPending.prune(undo, model, now + 1))
        assertFalse(HabitPending.apply(habit, today.plusDays(2), undo, now + 1).checked)
        val confirmed = HabitModel.parse(json.replace("true", "false"))
        assertTrue(HabitPending.prune(undo, confirmed, now + 2).isEmpty())
        val locked = HabitModel.parse(json.replace("\"today\":", "\"locked\":true,\"today\":"))!!.habits.single()
        assertNull(locked.checkedOn)
        assertNull(locked.cycleEnd)
        for (invalid in listOf("2026-10-29", "2026-02-31", "2026-10-22:check")) {
            assertNull(HabitModel.parse(json.replace("2026-10-22", invalid))!!.habits.single().checkedOn)
        }
    }

    @Test fun aCarriedTinyCheckOutlivesTheGridAndKeepsItsDayWhenTravelling() {
        val json = """{"today":"2026-12-30","habits":[{"id":"read","checked":true,"checkedTiny":true,
            "checkedOn":"2026-12-01","cycleEnd":"2026-12-31","days":[{"day":"2026-12-30","state":"blank"}]}]}"""
        val h = HabitModel.parse(json)!!.habits.single()
        for (day in listOf(29, 30, 31)) {
            val date = LocalDate.of(2026, 12, day)
            val shown = HabitPending.apply(h, date, emptyMap(), now)
            assertTrue(shown.checked)
            assertTrue(shown.isTiny)
            assertEquals("2026-12-01", shown.actionDate(date))
            assertEquals(HabitPending.OP_CHECK, HabitPending.nextOp(shown, allowUpgradeFromTiny = true))
        }
        for (date in listOf(LocalDate.of(2026, 11, 30), LocalDate.of(2027, 1, 1))) {
            val shown = HabitPending.apply(h, date, emptyMap(), now)
            assertFalse(shown.checked)
            assertFalse(shown.isTiny)
        }
    }

    @Test
    fun `size modes work as specified`() {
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
}
