package app.opentodo.surfaces.list

import app.opentodo.contract.ShellListCard
import app.opentodo.contract.ShellListEmpty
import app.opentodo.contract.ShellListEvent
import app.opentodo.contract.ShellListStripDay
import app.opentodo.contract.ShellListSection
import app.opentodo.contract.ShellListTile
import app.opentodo.contract.ShellListView
import app.opentodo.contract.ShellRowView
import app.opentodo.contract.ShellTaskIntent

/**
 * What a native list draws, one item at a time, from the web app's `today` or `list` view
 * (native-today-android D1, D3; native-lists-android D6): the tiles, Upcoming's week, the cards
 * before the list, each section's heading, events and rows, the empty state and the cards after
 * the list. Every word comes from the view; this only
 * orders the parts and keeps their keys stable, so the lazy list animates moves, not redraws.
 */
sealed interface ListItem {
    val key: String

    data class Tiles(val tiles: List<ShellListTile>) : ListItem { override val key = "tiles" }
    /** Upcoming's week (native-lists-android D2). */
    data class Strip(val days: List<ShellListStripDay>) : ListItem { override val key = "strip" }
    /** A day's calendar events, above its rows. */
    data class Events(val section: String, val events: List<ShellListEvent>) : ListItem { override val key = "events:$section" }
    data class Card(val card: ShellListCard) : ListItem { override val key = "card:${card.kind}:${card.title}" }
    data class Heading(val section: ShellListSection, val open: Boolean) : ListItem { override val key = "head:${section.id}" }
    /**
     * A row; [first] and [last] in its section, where its group's card rounds its corners; [open]
     * whether a parent's subtasks show (null: it has none to fold).
     */
    data class Row(val row: ShellRowView, val section: String, val reorderable: Boolean, val first: Boolean = false, val last: Boolean = false, val open: Boolean? = null) : ListItem { override val key = "row:${row.id}" }
    data class More(val section: String, val count: Long) : ListItem { override val key = "more:$section" }
    data class Hint(val section: String, val text: String) : ListItem { override val key = "hint:$section" }
    data class Empty(val empty: ShellListEmpty) : ListItem { override val key = "empty" }
}

/** The section [this] belongs to (null: a part of the whole list). */
val ListItem.section: String?
    get() = when (this) {
        is ListItem.Events -> section
        is ListItem.More -> section
        is ListItem.Hint -> section
        is ListItem.Heading -> section.id
        is ListItem.Row -> section
        else -> null
    }

/**
 * Where ticked rows dragged together landed (native-list-select): their section, that section's rows
 * in their new order, and the unticked rows now above and below them there.
 */
data class Gathered(val section: String, val ids: List<String>, val above: String?, val below: String?)

object ListModel {
    /**
     * The items of [view]. [opened] holds the folded sections the person opened on this device and
     * [closed] the open ones they folded; [hidden] the rows the overlay keeps out until the view
     * agrees; [rowFolds] the parents folded (false) or opened (true) here until the view agrees, a
     * folded one's subtasks left out (native-lists-polish D2). A locked view draws nothing but its title.
     */
    fun items(
        view: ShellListView,
        opened: Set<String> = emptySet(),
        closed: Set<String> = emptySet(),
        order: Map<String, List<String>> = emptyMap(),
        rowFolds: Map<String, Boolean> = emptyMap(),
        hidden: (String, String) -> Boolean = { _, _ -> false },
    ): List<ListItem> {
        if (view.locked) return emptyList()
        val out = ArrayList<ListItem>()
        // The briefing is the header's line on the phone, above the tiles (ListHeader).
        val (briefing, cards) = view.cards.filter { it.end != true }.partition { it.kind == BRIEFING }
        briefing.forEach { out += ListItem.Card(it) }
        if (view.tiles.isNotEmpty()) out += ListItem.Tiles(view.tiles)
        view.strip?.takeIf { it.isNotEmpty() }?.let { out += ListItem.Strip(it) }
        cards.forEach { out += ListItem.Card(it) }
        // Rows a drag carried into another section (native-list-move) show there until the view agrees.
        val pool = HashMap<String, ShellRowView>()
        val home = HashMap<String, String>()
        for (s in view.sections) for (r in s.rows) if (r.id !in pool) { pool[r.id] = r; home[r.id] = s.id }
        val carried = HashMap<String, String>()
        for ((s, ids) in order) for (id in ids) if (home[id] != null && home[id] != s) carried[id] = s
        for (s in view.sections) {
            val own = s.rows.filter { carried[it.id] == null || carried[it.id] == s.id }
            val brought = order[s.id].orEmpty().filter { carried[it] == s.id }.mapNotNull { pool[it] }
            val rows = unfolded(reordered((own + brought).filter { !hidden(it.id, s.id) }, order[s.id]), rowFolds)
            val open = if (s.folded == true) s.id in opened else s.id !in closed
            if (s.title != null) out += ListItem.Heading(s, open)
            if (!open) continue
            s.hint?.let { out += ListItem.Hint(s.id, it) }
            s.events?.takeIf { it.isNotEmpty() }?.let { out += ListItem.Events(s.id, it) }
            rows.forEachIndexed { i, r ->
                out += ListItem.Row(r, s.id, s.reorderable, first = i == 0, last = i == rows.lastIndex, open = r.fold?.let { f -> rowFolds[r.id] ?: f.open })
            }
            s.more?.takeIf { it > 0 }?.let { out += ListItem.More(s.id, it) }
        }
        view.empty?.let { out += ListItem.Empty(it) }
        view.cards.filter { it.end == true }.forEach { out += ListItem.Card(it) }
        return dedupe(out)
    }

    /** The rows without the subtasks of a parent folded here: the rows after it that are deeper. */
    private fun unfolded(rows: List<ShellRowView>, rowFolds: Map<String, Boolean>): List<ShellRowView> {
        if (rowFolds.none { !it.value }) return rows
        var under: Long? = null
        return rows.filter { r ->
            val depth = r.depth ?: 0L
            val inside = under?.let { depth > it } == true
            if (!inside) under = if (rowFolds[r.id] == false) depth else null
            !inside
        }
    }

    /** A section's rows in the order a drag left them, until the view says it (rows it does not name keep their place after). */
    private fun reordered(rows: List<app.opentodo.contract.ShellRowView>, order: List<String>?): List<app.opentodo.contract.ShellRowView> {
        if (order == null) return rows
        val at = order.withIndex().associate { (i, id) -> id to i }
        return rows.sortedBy { at[it.id] ?: Int.MAX_VALUE }
    }

    /**
     * Where a drag left the row at [from] of [items], [steps] places down (up when negative), when
     * its section is one of [across] (native-list-move): it moves among the run of such sections
     * around it and lands in the section of the nearest part above it. That section and its rows in
     * their new order; null when it does not move or lands above the run's first heading.
     */
    fun landed(items: List<ListItem>, from: Int, steps: Int, across: Set<String>): Pair<String, List<String>>? {
        val moved = items.getOrNull(from) as? ListItem.Row ?: return null
        if (moved.section !in across) return null
        var start = from
        while (start > 0 && items[start - 1].section in across) start--
        var end = from
        while (end < items.lastIndex && items[end + 1].section in across) end++
        val to = (from + steps).coerceIn(start, end)
        if (to == from) return null
        val next = items.subList(start, end + 1).toMutableList()
        next.add(to - start, next.removeAt(from - start))
        val at = to - start
        // The section above it; at the top of a run that opens with rows (no heading, like Today's
        // first part under the Overdue card), the section of the row it now stands above (#4116).
        val section = next.subList(0, at).lastOrNull { it.section != null }?.section
            ?: (next.getOrNull(at + 1) as? ListItem.Row)?.section ?: return null
        val ids = next.withIndex().mapNotNull { (i, x) -> (x as? ListItem.Row)?.takeIf { i == at || (it.section == section && it.row.id != moved.row.id) }?.row?.id }
        return section to ids
    }

    /**
     * Where the row at [from] of [items] would land with the finger over the item at [over], in
     * its lower half when [lower] (android-list-drag): a line before an item of the run of
     * sections it moves among, or another section's heading of that run, which takes it last.
     * Its own section alone when that section is not one of [across]. Null when it would stay.
     */
    fun aim(items: List<ListItem>, from: Int, over: Int, lower: Boolean, across: Set<String>): Aim? {
        val moved = items.getOrNull(from) as? ListItem.Row ?: return null
        val (start, end) = run(items, from, across)
        val at = over.coerceIn(start, end)
        val item = items[at]
        // Another section's heading takes the row into that section: a folded one whole, an open one
        // in its upper half (its lower half is the line above its first row).
        if (over == at && item is ListItem.Heading && item.section.id != moved.section && (!item.open || !lower)) return Aim.Into(item.section.id)
        val want = if (over < start) start else if (over > end) end + 1 else if (lower) at + 1 else at
        // A line goes beside a row, or under the heading of a section with no rows; never above the run's first heading.
        val gap = (want..end + 1).firstOrNull { lineFits(items, it, start, moved) }
            ?: (want - 1 downTo start).firstOrNull { lineFits(items, it, start, moved) } ?: return null
        if (gap == from || gap == from + 1) return null
        return Aim.Line(gap)
    }

    /** Whether a line before the item at [g] stands beside a row, or under the heading of a section with no rows. */
    private fun lineFits(items: List<ListItem>, g: Int, start: Int, moved: ListItem.Row): Boolean {
        if (g == start && items[start] is ListItem.Heading) return false
        val prev = items.getOrNull(g - 1)
        if (items.getOrNull(g) is ListItem.Row || prev is ListItem.Row) return true
        val section = prev?.section ?: return false
        return prev !is ListItem.More && items.none { it is ListItem.Row && it.section == section && it !== moved }
    }

    /** Where a drag carries a row (android-list-drag): before the item at [gap], or into a section, last. */
    sealed interface Aim {
        data class Line(val gap: Int) : Aim
        data class Into(val section: String) : Aim
    }

    /**
     * The section the row at [from] lands in for [aim], and that section's rows in their new
     * order; null when nothing changes.
     */
    fun dropped(items: List<ListItem>, from: Int, aim: Aim, across: Set<String>): Pair<String, List<String>>? {
        val moved = items.getOrNull(from) as? ListItem.Row ?: return null
        return when (aim) {
            is Aim.Into -> aim.section to (items.filterIsInstance<ListItem.Row>().filter { it.section == aim.section && it.row.id != moved.row.id }.map { it.row.id } + moved.row.id)
            is Aim.Line -> {
                val to = if (aim.gap > from) aim.gap - 1 else aim.gap
                if (moved.section in across) landed(items, from, to - from, across)
                else {
                    val own = items.withIndex().filter { (_, x) -> x is ListItem.Row && x.section == moved.section }
                    val ids = own.map { (it.value as ListItem.Row).row.id }
                    val place = own.count { it.index < aim.gap && it.index != from }
                    val next = ids.filter { it != moved.row.id }.toMutableList().apply { add(place, moved.row.id) }
                    if (next == ids) null else moved.section to next
                }
            }
        }
    }

    /**
     * Where ticked rows carried together land (native-list-select): the row at [from] dropped at
     * [aim] carries every row of [ticked] (the list's ticked rows, in the order it shows them). The
     * section it lands in, that section's rows in their new order with the ticked ones gathered at
     * the drop, and the unticked rows now above and below them; null when the row is not ticked or
     * lands nowhere.
     */
    fun gathered(items: List<ListItem>, from: Int, aim: Aim, ticked: List<String>, across: Set<String>): Gathered? {
        val moved = items.getOrNull(from) as? ListItem.Row ?: return null
        if (moved.row.id !in ticked) return null
        val (section, placed) = dropped(items, from, aim, across) ?: return null
        val carried = ticked.toSet()
        val at = placed.indexOf(moved.row.id)
        val ids = ArrayList<String>()
        var above: String? = null
        var below: String? = null
        placed.forEachIndexed { i, id ->
            when {
                i == at -> ids += ticked
                id in carried -> {}
                else -> {
                    ids += id
                    if (i < at) above = id else if (below == null) below = id
                }
            }
        }
        return Gathered(section, ids, above, below)
    }

    /** The ticked rows of [items], in the order the list shows them. */
    fun tickedInOrder(items: List<ListItem>, ticked: Set<String>, view: ShellListView? = null): List<String> {
        val shown = items.mapNotNull { (it as? ListItem.Row)?.row?.id?.takeIf { id -> id in ticked } }.distinct()
        // Ticked rows a folded section keeps out of sight (dragged onto its heading) still count.
        val folded = view?.sections.orEmpty().flatMap { s -> s.rows.map { it.id } }.filter { it in ticked && it !in shown }.distinct()
        return shown + folded
    }

    /** The first and last index of the items a row at [from] moves among: its section's, or the run of [across] sections around it. */
    private fun run(items: List<ListItem>, from: Int, across: Set<String>): Pair<Int, Int> {
        val own = (items[from] as ListItem.Row).section
        val inRun: (ListItem) -> Boolean = if (own in across) { x -> x.section in across } else { x -> x.section == own && x !is ListItem.Heading }
        var start = from
        while (start > 0 && inRun(items[start - 1])) start--
        var end = from
        while (end < items.lastIndex && inRun(items[end + 1])) end++
        return start to end
    }

    /**
     * The order of [ids] after the row [id] moved [steps] places (down when positive), clamped
     * to the section; null when it does not move.
     */
    fun moved(ids: List<String>, id: String, steps: Int): List<String>? {
        val from = ids.indexOf(id)
        if (from < 0) return null
        val to = (from + steps).coerceIn(0, ids.size - 1)
        if (to == from) return null
        return ids.toMutableList().apply { removeAt(from); add(to, id) }
    }

    /** Keys stay unique, as the lazy list needs: a repeated card or row keeps its first place. */
    private fun dedupe(items: List<ListItem>): List<ListItem> {
        val seen = HashSet<String>()
        return items.filter { seen.add(it.key) }
    }

    /** Whether sending [intent] takes its rows out of the section they are in until the view agrees. */
    fun leaves(intent: ShellTaskIntent): Boolean = intent.action in LEAVING

    private val LEAVING = setOf("complete", "delete", "reschedule", "clear-date")
    const val BRIEFING = "briefing"
}

/**
 * The optimistic overlay (native-today-android D3): a row a person completed, deleted or moved
 * leaves its section at once, before the web app's view says so. The overlay drops an entry when
 * a view no longer lists the row in that section (confirmed), when the intent failed
 * (contradicted: the row comes back), or after [RESTORE_MS] (timed out: the view is the truth).
 */
class Overlay(private val now: () -> Long) {
    private class Entry(val section: String, val at: Long, var sent: String? = null)
    private val hidden = LinkedHashMap<String, Entry>()

    /** Rows hidden now, for the list. */
    fun hides(id: String, section: String): Boolean {
        val e = hidden[id] ?: return false
        return e.section == section && now() - e.at < RESTORE_MS
    }

    /** Takes [ids] out of [section] for intent [token] (an id the caller chooses per send). */
    fun hide(ids: List<String>, section: String, token: String) {
        val at = now()
        for (id in ids) hidden[id] = Entry(section, at, token)
    }

    /** The web app refused intent [token]: its rows come back. */
    fun failed(token: String) {
        hidden.entries.removeAll { it.value.sent == token }
    }

    /** A new view: rows it no longer lists in their section are confirmed; old entries time out. */
    fun viewed(view: ShellListView) {
        val t = now()
        val listed = HashMap<String, MutableSet<String>>()
        for (s in view.sections) for (r in s.rows) listed.getOrPut(r.id) { HashSet() } += s.id
        hidden.entries.removeAll { (id, e) -> t - e.at >= RESTORE_MS || listed[id]?.contains(e.section) != true }
    }

    /** Drops what timed out; true when a row came back (the list draws again). */
    fun expire(): Boolean {
        val t = now()
        return hidden.entries.removeAll { t - it.value.at >= RESTORE_MS }
    }

    val size: Int get() = hidden.size

    companion object {
        /** A row the view still lists after this long comes back (design, "the 10-second restore"). */
        const val RESTORE_MS = 10_000L
    }
}
