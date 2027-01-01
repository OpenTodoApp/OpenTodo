package app.opentodo

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.temporal.ChronoUnit
import org.json.JSONObject

/**
 * What the Habit widget shows (android-habit-widget D1), built from the web app's last
 * publication only: each active habit's current state, streak, optional target/amount progress,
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
        val nextAmount: Double? = null,
        val unit: String? = null,
        val target: Int? = null,
        val period: String? = null,
        val kept: Int? = null,
        val color: String? = null,
        val days: List<Day> = emptyList(),
        val asOf: LocalDate? = null,
        val cycleEnd: LocalDate? = null,
        val checkedOn: LocalDate? = null,
    ) {
        val isAmount: Boolean get() = goal != null && goal > 0.0
        val isTiny: Boolean get() = checked && (state == "tiny" || (if (checkedOn == null) days.lastOrNull()
            else days.lastOrNull { it.day == checkedOn.toString() })?.state == "tiny")
        fun actionDate(today: LocalDate): String = (checkedOn ?: today).toString()
    }

    fun logicalToday(now: LocalDateTime = LocalDateTime.now()): LocalDate =
        WidgetModel.logicalToday(dayStart ?: 0, today, now)

    fun habit(id: String?): Habit? = if (id == null) null else habits.firstOrNull { it.id == id }

    fun pickable(): List<Habit> = if (locked) emptyList() else habits.filter { it.title != null }

    companion object {
        const val MAX_HABITS = 50
        const val MAX_DAYS = 28
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")

        fun parse(json: String?): HabitModel? {
            if (json.isNullOrEmpty()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            // Earlier test builds cached an array under "habits". The iPhone widget uses an object there.
            val list = o.optJSONArray("habitHistory") ?: o.optJSONArray("habits") ?: return null
            val locked = o.optBoolean("locked", false)
            val today = date(o.optString("today"))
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
                val asOf = today ?: days.lastOrNull()?.let { date(it.day) }
                val checked = h.optBoolean("checked", false)
                val cycleEnd = if (locked || goal != null || asOf == null) null
                    else date(h.optString("cycleEnd"))?.takeIf { it >= asOf }
                val checkedOn = if (!checked || cycleEnd == null || asOf == null) null
                    else date(h.optString("checkedOn"))?.takeIf { it <= asOf }
                habits += Habit(
                    id = id,
                    title = if (locked) null else text(h, "title", 200),
                    checked = checked,
                    asOf = asOf,
                    cycleEnd = cycleEnd,
                    checkedOn = checkedOn,
                    state = when {
                        locked -> null
                        checkedOn != null && h.optBoolean("checkedTiny") -> "tiny"
                        else -> text(h, "state", 16)
                    },
                    streak = h.optInt("streak", 0).coerceAtLeast(0),
                    best = if (!locked && h.has("best")) h.optInt("best", 0).coerceAtLeast(0) else null,
                    amount = amount,
                    goal = goal,
                    step = step,
                    nextAmount = if (goal != null) h.optDouble("nextAmount").takeIf { it.isFinite() && it > 0 } else null,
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
                today = today?.toString(),
                dayStart = if (o.has("dayStart")) o.optInt("dayStart", -1).takeIf { it in 0 until 24 * 60 } else null,
                habits = habits,
            )
        }

        private fun date(value: String): LocalDate? =
            if (DATE.matches(value)) runCatching { LocalDate.parse(value) }.getOrNull() else null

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

    data class Entry(val op: String, val at: Long, val amount: Double? = null)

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
            if ((op == OP_CHECK || op == OP_TINY || op == OP_UNCHECK) && at > 0) out[k] = Entry(op, at,
                item.optDouble("amount").takeIf { it.isFinite() && it >= 0 })
        }
        return out
    }

    fun toJson(pending: Map<String, Entry>): String = JSONObject().apply {
        pending.forEach { (k, v) ->
            put(k, JSONObject().put("op", v.op).put("at", v.at).put("amount", v.amount))
        }
    }.toString()

    fun active(pending: Map<String, Entry>, now: Long): Map<String, Entry> =
        pending.filterValues { now - it.at in 0 until HIDE_MS }

    fun record(pending: Map<String, Entry>, habitId: String, date: String, op: String, isAmount: Boolean, now: Long, amount: Double? = null): Map<String, Entry> {
        val k = key(habitId, date)
        val live = active(pending, now)
        return live + (k to Entry(op, now, if (isAmount) amount else null))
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
            if (pubToday != null && date > pubToday) return@filter true
            if (pubToday != null && date < pubToday && date != h.checkedOn?.toString()) return@filter false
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

    /** Apply unconfirmed changes on the day they were made, before advancing the display. */
    fun apply(published: HabitModel.Habit, today: LocalDate, pending: Map<String, Entry>, now: Long): HabitModel.Habit {
        val live = active(pending, now)
        var row = published
        if (live.isNotEmpty()) {
            // An Undo or tiny upgrade can refer to a carried check. A tap just before day
            // start also belongs on yesterday, even while the worker is still saving it.
            val original = row.checkedOn ?: row.asOf
            if (original != null && original < today) {
                live[key(row.id, original.toString())]?.let { row = applyEntry(row, original, it) }
            }
            val yesterday = today.minusDays(1)
            if (original != null && original < yesterday) {
                live[key(row.id, yesterday.toString())]?.let { row = applyEntry(rollForward(row, yesterday), yesterday, it) }
            }
        }
        val rolled = rollForward(row, today)
        val entry = live[key(rolled.id, today.toString())] ?: return rolled
        return applyEntry(rolled, today, entry)
    }

    private fun applyEntry(row: HabitModel.Habit, date: LocalDate, entry: Entry): HabitModel.Habit {
        val amount = if (!row.isAmount) null else if (entry.op == OP_UNCHECK) 0.0 else entry.amount ?: return row
        val checked = if (amount != null) amount >= row.goal!! else entry.op != OP_UNCHECK
        val tiny = entry.op == OP_TINY
        val had = row.checked || (row.amount ?: 0.0) > 0.0
        val has = checked || (amount ?: 0.0) > 0.0
        val delta = when {
            had == has -> 0
            has -> 1
            else -> -1
        }
        val kept = row.kept?.let { (it + delta).coerceAtLeast(0) }
        val holds = checked && row.cycleEnd != null && (row.target == null || (kept ?: 0) >= row.target)
        val mark = when {
            tiny -> "tiny"
            checked -> "done"
            has -> "partial"
            else -> "pending"
        }
        return row.copy(
            checked = checked,
            checkedOn = if (holds) date else null,
            state = if (tiny) "tiny" else if (checked) "kept" else "due",
            amount = amount,
            streak = (row.streak + delta).coerceAtLeast(0),
            kept = kept,
            days = row.days.map { if (it.day == date.toString()) it.copy(state = mark) else it },
        )
    }

    /** The engine decides which checks last beyond one day. Never copy a mark onto a new date. */
    private fun rollForward(habit: HabitModel.Habit, today: LocalDate): HabitModel.Habit {
        val last = habit.asOf ?: return habit
        if (last == today) return habit
        // Travelling west can move the date back without leaving the cycle.
        val beforeEnd = habit.cycleEnd != null && today <= habit.cycleEnd
        val held = beforeEnd && habit.checkedOn != null && habit.checkedOn <= today
        val inCycle = held || (beforeEnd && today >= last)
        val gap = ChronoUnit.DAYS.between(last, today).coerceIn(0, HabitModel.MAX_DAYS.toLong()).toInt()
        val days = if (today < last) habit.days.filter { it.day <= today.toString() } else {
            val extra = List(gap) { i ->
                val d = today.minusDays((gap - 1 - i).toLong())
                HabitModel.Day(d.toString(), if (d == today) "pending" else "blank")
            }
            (habit.days + extra).takeLast(HabitModel.MAX_DAYS)
        }
        return habit.copy(
            asOf = today,
            checked = held,
            checkedOn = if (held) habit.checkedOn else null,
            cycleEnd = if (inCycle) habit.cycleEnd else null,
            state = when {
                !held -> "due"
                habit.isTiny -> "tiny"
                else -> habit.state
            },
            amount = if (habit.isAmount) 0.0 else null,
            kept = if (inCycle) habit.kept else habit.kept?.let { 0 },
            days = days,
        )
    }
}
