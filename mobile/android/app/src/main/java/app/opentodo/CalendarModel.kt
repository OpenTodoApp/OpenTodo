package app.opentodo

import java.time.LocalDate
import java.time.YearMonth
import java.time.temporal.WeekFields
import java.util.Locale
import org.json.JSONObject

/**
 * What the Calendar widget shows (android-upcoming-calendar-widgets D1, D4), from the web app's
 * last publication only: the number of open tasks per day, the app's first day of the week
 * (0 = Sunday; null when the web app sent none) and whether a day opens Day (the current
 * workspace has Calendar on) or Upcoming. Locked: no days. Pure for tests.
 */
data class CalendarModel(
    val updatedAt: Long,
    val locked: Boolean,
    val weekStart: Int?,
    val dayView: Boolean,
    val days: Map<String, Int>,
    /** The app's logical today when published, and the minutes after midnight its day starts (D7). */
    val today: String? = null,
    val dayStart: Int? = null,
    /** calendar-widget-titles D1: the first titles of each day of two months, open ones first; empty from an older web app. */
    val items: Map<String, List<Item>> = emptyMap(),
    /** calendar-widget-titles D1: the tasks completed on each day up to today. */
    val done: Map<String, Int> = emptyMap(),
) {
    /** One title in a day: [color] is the project's `0xRRGGBB` (null: none), [done] completed that day. */
    data class Item(val id: String, val title: String, val color: Int?, val done: Boolean)

    /**
     * What a day's cell lists (calendar-widget-titles D3): at most [max] titles, completed ones only
     * with [showDone], and how many more the day holds ("+N").
     */
    fun cell(date: LocalDate, max: Int, showDone: Boolean): Pair<List<Item>, Int> {
        val key = date.toString()
        val all = items[key].orEmpty().filter { showDone || !it.done }
        val total = count(date) + if (showDone) done[key] ?: 0 else 0
        val shown = all.take(max)
        return shown to (total - shown.size).coerceAtLeast(0)
    }

    /** The app's logical today at [now], for the ring and the month shown (android-upcoming-calendar-widgets D7). */
    fun logicalToday(now: java.time.LocalDateTime = java.time.LocalDateTime.now()): LocalDate = WidgetModel.logicalToday(dayStart, today, now)

    /** The open tasks due on [date] (zero for a day the web app did not publish). */
    fun count(date: LocalDate): Int = days[date.toString()] ?: 0

    /** The address a tap on [date] opens (shared fixture bridge/actions.json `calendarPaths`). */
    fun dayPath(date: LocalDate): String = if (dayView) "/day/$date" else "/upcoming"

    /** The address a tap on the month's name opens. */
    fun monthPath(month: YearMonth): String = if (dayView) "/month/${month.atDay(1)}" else "/upcoming"

    companion object {
        /** The months the widget shows: this one and the next five (shellPublish.ts CALENDAR_MONTHS). */
        const val MONTHS = 6
        private const val MAX_DAYS = 400
        private val DATE = Regex("""\d{4}-\d\d-\d\d""")
        private val COLOR = Regex("""#[0-9A-Fa-f]{6}""")

        /**
         * calendar-widget-titles D3: how many titles fit a cell of a widget [heightDp] tall: six week rows
         * share what the header, the weekdays and the update line leave; none on a small widget, which keeps the dots.
         */
        fun titlesPerCell(heightDp: Int): Int = ((((heightDp - 74) / 6) - 19) / 13).coerceIn(0, 3)

        /** Null when nothing was published yet, or by a web app that publishes no calendar. */
        fun parse(json: String?): CalendarModel? {
            if (json.isNullOrEmpty()) return null
            val o = try { JSONObject(json) } catch (e: Exception) { return null }
            val c = o.optJSONObject("calendar") ?: return null
            val locked = o.optBoolean("locked", false)
            val days = LinkedHashMap<String, Int>()
            val d = c.optJSONObject("days")
            if (!locked && d != null) for (key in d.keys()) {
                val n = d.optInt(key, 0)
                if (DATE.matches(key) && n > 0 && days.size < MAX_DAYS) days[key] = n
            }
            val items = LinkedHashMap<String, List<Item>>()
            val its = c.optJSONObject("items")
            if (!locked && its != null) for (key in its.keys()) {
                val arr = its.optJSONArray(key) ?: continue
                if (!DATE.matches(key) || items.size >= MAX_DAYS) continue
                val list = (0 until minOf(arr.length(), 3)).mapNotNull { i ->
                    val t = arr.optJSONObject(i) ?: return@mapNotNull null
                    val id = t.optString("id", "").takeIf { s -> s.isNotEmpty() && s.length <= 100 } ?: return@mapNotNull null
                    val title = t.optString("title", "").take(200).ifEmpty { return@mapNotNull null }
                    val color = t.optString("color", "").takeIf { s -> COLOR.matches(s) }?.substring(1)?.toInt(16)
                    Item(id, title, color, t.optBoolean("done", false))
                }
                if (list.isNotEmpty()) items[key] = list
            }
            val done = LinkedHashMap<String, Int>()
            val dn = c.optJSONObject("done")
            if (!locked && dn != null) for (key in dn.keys()) {
                val n = dn.optInt(key, 0)
                if (DATE.matches(key) && n > 0 && done.size < MAX_DAYS) done[key] = n
            }
            return CalendarModel(
                updatedAt = o.optLong("updatedAt", 0),
                locked = locked,
                weekStart = if (c.has("weekStart")) c.optInt("weekStart", -1).takeIf { it in 0..6 } else null,
                dayView = c.optBoolean("dayView", true),
                days = days,
                today = o.optString("today", "").takeIf { DATE.matches(it) },
                dayStart = if (o.has("dayStart")) o.optInt("dayStart", -1).takeIf { it in 0 until 24 * 60 } else null,
                items = items,
                done = done,
            )
        }

        /** Six weeks of seven days covering [month], each week starting on [weekStart] (0 = Sunday), as the app's Month. */
        fun grid(month: YearMonth, weekStart: Int): List<List<LocalDate>> {
            val first = month.atDay(1)
            val back = (first.dayOfWeek.value % 7 - weekStart + 7) % 7
            val start = first.minusDays(back.toLong())
            return (0 until 6).map { w -> (0 until 7).map { d -> start.plusDays((w * 7 + d).toLong()) } }
        }

        /** The phone's first day of the week (0 = Sunday), for a publication without one. */
        fun localeWeekStart(locale: Locale = Locale.getDefault()): Int = WeekFields.of(locale).firstDayOfWeek.value % 7

        /** A widget's month, counted from the current one: 0 to [MONTHS] − 1. */
        fun clampOffset(offset: Int): Int = offset.coerceIn(0, MONTHS - 1)
    }
}
