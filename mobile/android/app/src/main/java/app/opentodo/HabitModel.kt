package app.opentodo

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit
import org.json.JSONObject

/**
 * What the Habit widget shows (android-habit-widget D1), built from the web app's last
 * publication only: each active habit's today state, streak, optional target/amount progress,
 * and 28-day history. Locked: id, checked and streak only (no title, unit or days). Pure for tests.
 */
data class HabitModel(
    val updatedAt: Long,
    val locked: Boolean,
    val canCheck: Boolean,
    val today: String?,
    val dayStart: Int?,
    val habits: List<Habit>,
) {
    data class Day(val day: String, val state: String)

    data class Habit(
        val id: String,
        val title: String?,
        val checked: Boolean,
        val state: String?,
        val streak: Int,
        val best: Int? = null,
        val amount: Double? = null,
        val goal: Double? = null,
        val step: Double? = null,
        val unit: String? = null,
        val target: Int? = null,
        val period: String? = null,
        val kept: Int? = null,
        val color: String? = null,
        val days: List<Day> = emptyList(),
    ) {
        val isAmount: Boolean get() = goal != null && goal > 0.0
        val isTiny: Boolean get() = state == "tiny" || days.lastOrNull()?.state == "tiny"
    }

    fun logicalToday(now: LocalDateTime = LocalDateTime.now()): LocalDate =
        WidgetModel.logicalToday(dayStart, today, now)

    fun habit(id: String?): Habit? = if (id == null) null else habits.firstOrNull { it.id == id }

    fun pickable(): List<Habit> = if (locked) emptyList() else habits.filter { it.title != null }

    companion object {
        const val MAX_HABITS = 50
        const val MAX_DAYS = 28
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")

        fun parse(json: String?): HabitModel? {
            if (json.isNullOrEmpty()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            val list = o.optJSONArray("habits") ?: return null
            val locked = o.optBoolean("locked", false)
            val actions = o.optJSONArray("actions")
            val canCheck = !locked && actions != null && (0 until actions.length()).any { actions.optString(it) == "habit-check" }
            val habits = ArrayList<Habit>()
            for (i in 0 until list.length()) {
                val h = list.optJSONObject(i) ?: continue
                val id = h.optString("id").takeIf { it.isNotEmpty() } ?: continue
                val days = ArrayList<Day>()
                val rawDays = h.optJSONArray("days")
                if (!locked && rawDays != null) {
                    for (d in 0 until rawDays.length()) {
                        val item = rawDays.optJSONObject(d) ?: continue
                        val day = text(item, "day", 10)?.takeIf { DATE.matches(it) } ?: continue
                        val state = text(item, "state", 16) ?: continue
                        days += Day(day, state)
                    }
                }
                val goal = if (!locked && h.has("goal")) h.optDouble("goal", 0.0).takeIf { it > 0.0 } else null
                val amount = if (goal != null && h.has("amount")) h.optDouble("amount", 0.0).coerceAtLeast(0.0) else null
                val step = if (goal != null && h.has("step")) h.optDouble("step", 1.0).takeIf { it > 0.0 } else null
                val target = if (!locked && h.has("target")) h.optInt("target", 0).takeIf { it > 0 } else null
                val kept = if (target != null && h.has("kept")) h.optInt("kept", 0).coerceAtLeast(0) else null
                habits += Habit(
                    id = id,
                    title = if (locked) null else text(h, "title", 200),
                    checked = h.optBoolean("checked", false),
                    state = if (locked) null else text(h, "state", 16),
                    streak = h.optInt("streak", 0).coerceAtLeast(0),
                    best = if (!locked && h.has("best")) h.optInt("best", 0).coerceAtLeast(0) else null,
                    amount = amount,
                    goal = goal,
                    step = step,
                    unit = if (goal != null) text(h, "unit", 40) else null,
                    target = target,
                    period = if (target != null) text(h, "period", 10) else null,
                    kept = kept,
                    color = if (locked) null else text(h, "color", 40),
                    days = days.takeLast(MAX_DAYS),
                )
                if (habits.size == MAX_HABITS) break
            }
            return HabitModel(
                updatedAt = o.optLong("updatedAt", 0),
                locked = locked,
                canCheck = canCheck,
                today = text(o, "today", 10)?.takeIf { DATE.matches(it) },
                dayStart = if (o.has("dayStart")) o.optInt("dayStart", -1).takeIf { it in 0 until 24 * 60 } else null,
                habits = habits,
            )
        }

        private fun text(o: JSONObject, key: String, max: Int): String? =
            if (o.isNull(key)) null else o.optString(key).take(max).ifEmpty { null }
    }
}

/**
 * Optimistic Habit widget toggles not yet confirmed by a publication (android-habit-widget D3):
 * keyed by `<habitId>@<YYYY-MM-DD>`, TTL 30 minutes like [WidgetPending]. Pure for tests.
 */
object HabitPending {
    const val HIDE_MS = WidgetPending.HIDE_MS
    const val OP_CHECK = "check"
    const val OP_TINY = "tiny"
    const val OP_UNCHECK = "uncheck"

    data class Entry(val op: String, val at: Long, val steps: Int = 1, val amount: Double? = null)

    fun key(habitId: String, date: String): String = "$habitId@$date"

    fun wireEntry(habitId: String, date: String, op: String): String = "$habitId@$date:$op"

    fun parse(json: String?): Map<String, Entry> {
        if (json.isNullOrEmpty()) return emptyMap()
        val o = try { JSONObject(json) } catch (e: Exception) { return emptyMap() }
        val out = LinkedHashMap<String, Entry>()
        for (k in o.keys()) {
            val item = o.optJSONObject(k) ?: continue
            val op = item.optString("op")
            val at = item.optLong("at", 0)
            val steps = item.optInt("steps", 1).coerceAtLeast(1)
            if ((op == OP_CHECK || op == OP_TINY || op == OP_UNCHECK) && at > 0) out[k] = Entry(op, at, steps,
                item.optDouble("amount").takeIf { it.isFinite() && it >= 0 })
        }
        return out
    }

    fun toJson(pending: Map<String, Entry>): String = JSONObject().apply {
        pending.forEach { (k, v) ->
            put(k, JSONObject().put("op", v.op).put("at", v.at).put("steps", v.steps).put("amount", v.amount))
        }
    }.toString()

    fun active(pending: Map<String, Entry>, now: Long): Map<String, Entry> =
        pending.filterValues { now - it.at in 0 until HIDE_MS }

    fun record(pending: Map<String, Entry>, habitId: String, date: String, op: String, isAmount: Boolean, now: Long, amount: Double? = null): Map<String, Entry> {
        val k = key(habitId, date)
        val live = active(pending, now)
        val prev = live[k]
        val steps = if (isAmount && op == OP_CHECK && prev?.op == OP_CHECK) (prev.steps + 1).coerceAtMost(50) else 1
        return live + (k to Entry(op, now, steps, amount))
    }

    /** Drops expired entries, removed habits, and toggles already reflected by [published]. */
    fun prune(pending: Map<String, Entry>, published: HabitModel?, now: Long): Map<String, Entry> {
        if (published == null) return active(pending, now)
        val byId = published.habits.associateBy { it.id }
        val pubToday = published.today
        return active(pending, now).filter { (k, entry) ->
            val sep = k.lastIndexOf('@')
            if (sep <= 0) return@filter false
            val id = k.substring(0, sep)
            val date = k.substring(sep + 1)
            val h = byId[id] ?: return@filter false
            if (pubToday != null && date != pubToday) return@filter false
            if (h.isAmount) {
                if (entry.op == OP_UNCHECK) h.checked || (h.amount ?: 0.0) > 0.0
                else if (entry.amount != null) (h.amount ?: 0.0) != entry.amount
                else published.updatedAt < entry.at
            } else {
                when (entry.op) {
                    OP_TINY -> !h.isTiny
                    OP_CHECK -> !(h.checked && !h.isTiny)
                    else -> h.checked
                }
            }
        }
    }

    /** What the next main-button tap on [effective] should ask for. */
    fun nextOp(effective: HabitModel.Habit, allowUpgradeFromTiny: Boolean = false): String = when {
        allowUpgradeFromTiny && effective.isTiny -> OP_CHECK
        effective.checked -> OP_UNCHECK
        else -> OP_CHECK
    }

    /** What the next tiny-habit button tap on [effective] should ask for: uncheck if already tiny, else log tiny. */
    fun nextTinyOp(effective: HabitModel.Habit): String = if (effective.isTiny) OP_UNCHECK else OP_TINY

    /**
     * Effective habit state at [today] combining [published] with logical day rollover and any
     * active optimistic toggle in [pending].
     */
    fun apply(published: HabitModel.Habit, today: LocalDate, pending: Map<String, Entry>, now: Long): HabitModel.Habit {
        val todayIso = today.toString()
        val rolled = rollForward(published, today)
        val entry = active(pending, now)[key(rolled.id, todayIso)] ?: return rolled
        return if (rolled.isAmount) {
            val goal = rolled.goal ?: 1.0
            val step = rolled.step ?: 1.0
            val cur = rolled.amount ?: 0.0
            if (entry.op == OP_CHECK) {
                val next = entry.amount ?: (cur + step * entry.steps)
                val done = next >= goal
                val gained = cur <= 0.0 && next > 0.0
                rolled.copy(
                    checked = done,
                    state = if (done) "kept" else "due",
                    amount = next,
                    streak = if (gained) rolled.streak + 1 else rolled.streak,
                    days = replaceToday(rolled.days, todayIso, if (done) "done" else "partial"),
                )
            } else {
                val had = rolled.checked || cur > 0.0
                rolled.copy(
                    checked = false,
                    state = "due",
                    amount = 0.0,
                    streak = if (had) (rolled.streak - 1).coerceAtLeast(0) else rolled.streak,
                    days = replaceToday(rolled.days, todayIso, "pending"),
                )
            }
        } else {
            when (entry.op) {
                OP_TINY -> {
                    val gained = !rolled.checked
                    rolled.copy(
                        checked = true,
                        state = "tiny",
                        streak = if (gained) rolled.streak + 1 else rolled.streak,
                        kept = rolled.kept?.let { if (gained) it + 1 else it },
                        days = replaceToday(rolled.days, todayIso, "tiny"),
                    )
                }
                OP_CHECK -> {
                    val gained = !rolled.checked
                    rolled.copy(
                        checked = true,
                        state = "kept",
                        streak = if (gained) rolled.streak + 1 else rolled.streak,
                        kept = rolled.kept?.let { if (gained) it + 1 else it },
                        days = replaceToday(rolled.days, todayIso, "done"),
                    )
                }
                else -> {
                    val lost = rolled.checked
                    rolled.copy(
                        checked = false,
                        state = "due",
                        streak = if (lost) (rolled.streak - 1).coerceAtLeast(0) else rolled.streak,
                        kept = rolled.kept?.let { if (lost) (it - 1).coerceAtLeast(0) else it },
                        days = replaceToday(rolled.days, todayIso, "pending"),
                    )
                }
            }
        }
    }

    /** When the logical day has moved past the last published day, reset today's state to unchecked and slide the 28-day window. */
    private fun rollForward(habit: HabitModel.Habit, today: LocalDate): HabitModel.Habit {
        val lastStr = habit.days.lastOrNull()?.day ?: return habit
        val last = try { LocalDate.parse(lastStr) } catch (e: Exception) { return habit }
        val diff = ChronoUnit.DAYS.between(last, today).toInt()
        if (diff <= 0) return habit
        val extra = (1..diff.coerceAtMost(HabitModel.MAX_DAYS)).map { offset ->
            val d = today.minusDays((diff.coerceAtMost(HabitModel.MAX_DAYS) - offset).toLong())
            HabitModel.Day(d.toString(), if (d == today) "pending" else "blank")
        }
        return habit.copy(
            checked = false,
            state = "due",
            amount = if (habit.isAmount) 0.0 else habit.amount,
            days = (habit.days + extra).takeLast(HabitModel.MAX_DAYS),
        )
    }

    private fun replaceToday(days: List<HabitModel.Day>, todayIso: String, state: String): List<HabitModel.Day> {
        if (days.isEmpty()) return days
        val last = days.last()
        return if (last.day == todayIso) days.dropLast(1) + HabitModel.Day(todayIso, state) else days
    }
}
