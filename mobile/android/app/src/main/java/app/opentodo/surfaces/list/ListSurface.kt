package app.opentodo.surfaces.list

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.opentodo.SurfaceChannel
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellIntentResult
import app.opentodo.contract.ShellListView
import app.opentodo.contract.ShellNavigate
import app.opentodo.contract.ShellRowAction
import app.opentodo.contract.ShellTaskIntent
import app.opentodo.kit.Undo
import org.json.JSONObject

/** The sheet open over the screen: a row's hold menu, a section's, or the header's. */
sealed interface ListMenu {
    data class Row(val row: app.opentodo.contract.ShellRowView, val section: String) : ListMenu
    data class Section(val section: app.opentodo.contract.ShellListSection) : ListMenu
    data object Header : ListMenu
}

/** A toast: the web app's words for a change, and the token that undoes it. */
data class ListToast(val message: String, val undo: String?, val serial: Long)

/**
 * A native list's state and its way to the web app (native-today-android D2, D3; native-lists-android
 * D6): it subscribes to its view while shown (`today`, or `list` for [route]), sends each action's
 * `task` intent as the view prepared it, keeps the optimistic overlay and shows the answer's toast.
 * It decides nothing about tasks: every word and every intent comes from the view.
 */
class ListSurface(
    /** The list's route for the `list` view; null for Today's own `today` view. */
    val route: String? = null,
    private val now: () -> Long = { android.os.SystemClock.uptimeMillis() },
) {
    /** The view this surface follows. */
    val name: String get() = if (route == null) VIEW else LIST
    var view by mutableStateOf<ShellListView?>(null)
        private set
    /** Bumped when the overlay changes what is drawn. */
    var revision by mutableIntStateOf(0)
        private set
    var toast by mutableStateOf<ListToast?>(null)
        private set
    var syncing by mutableStateOf(false)
        private set
    /** Folded sections the person opened, and open ones they folded, on this device while shown. */
    var opened by mutableStateOf(emptySet<String>())
        private set
    var closed by mutableStateOf(emptySet<String>())
        private set

    /** The web app has no `today` view (an older server): the frame keeps the web Today. */
    var unavailable by mutableStateOf(false)
        private set
    /** Called when the view arrives or the web app refuses it, so the frame can show or hide the screen. */
    var changed: () -> Unit = {}
    /** Called before a page opens over the screen: the frame keeps a picture of it to slide over. */
    var leaving: () -> Unit = {}

    /** The sheet open now; while one is, the frame hides its tab bar and Back closes it. */
    var menu by mutableStateOf<ListMenu?>(null)
        private set
    /** Called when a sheet opens or closes. */
    var menuChanged: () -> Unit = {}

    fun openMenu(m: ListMenu) { menu = m; menuChanged() }

    /** Closes the open sheet, or else ends the selection; false when neither was open (Back goes on as usual). */
    fun closeMenu(): Boolean {
        if (menu == null) {
            if (ticked == null) return false
            select(false)
            return true
        }
        menu = null
        menuChanged()
        return true
    }

    /** Parents folded (false) or opened (true) here, until a view shows them so (native-lists-polish D2). */
    var rowFolds by mutableStateOf(emptyMap<String, Boolean>())
        private set

    /** A section's add: the frame opens the quick-add sheet over this list for [section] (native-lists-polish D4). */
    var addWanted: (section: String) -> Unit = {}

    /** Sections a drag reordered, in their new order, until a view after the web app's answer. */
    var order by mutableStateOf(emptyMap<String, List<String>>())
        private set
    private var orderAnswered = false

    /** The ticked rows while the list selects on the native screen (native-list-select); null: it does not. */
    var ticked by mutableStateOf<Set<String>?>(null)
        private set

    val overlay = Overlay(now)
    private var channel: SurfaceChannel? = null
    private var sub: String? = null
    private var serial = 0L

    /** A new channel (a new web view): the view is asked again once shown. */
    fun attach(ch: SurfaceChannel?) {
        if (ch === channel) return
        stop()
        // The first channel finds the launch's kept view on screen, and replaces it once the web app sends its own.
        if (channel != null) view = null
        channel = ch
        unavailable = false
    }

    /** Views received since the screen was attached: the frame keeps every tenth (2.4). */
    var received = 0
        private set

    /** Shown: the view follows the web app's data. */
    fun start() {
        val ch = channel ?: return
        if (sub != null) return
        startedAt = android.os.SystemClock.uptimeMillis()
        sub = ch.subscribe(name, route?.let { JSONObject().put("route", it) }, onFailed = {
            sub = null
            unavailable = true
            changed()
        }) { d -> received(d) }
    }

    /** Hidden: no view is sent while nothing draws it. */
    fun stop() {
        sub?.let { channel?.unsubscribe(it) }
        sub = null
        // A sheet does not outlive the screen: it is not there again the next time Today shows.
        closeMenu()
    }

    /** A lock or a sign-out: the last view goes, and the web page shows until a new one comes. */
    fun forget() {
        view = null
        toast = null
        closeMenu()
    }

    /** The view kept at the last stop, drawn at launch before the web app answers (2.4). */
    fun restore(d: JSONObject) {
        val v = try { ShellListView.fromJson(d) } catch (e: ContractException) { return }
        if (!v.locked) view = v
    }

    /** A value of the view; one this build cannot read keeps the last one. */
    fun received(d: JSONObject) {
        val v = try { ShellListView.fromJson(d) } catch (e: ContractException) { return }
        received++
        overlay.viewed(v)
        // A fold the view now shows needs no local stand-in any more (design D3).
        val folded = v.sections.associate { it.id to (it.folded == true) }
        opened = opened.filterTo(HashSet()) { folded[it] == true }
        closed = closed.filterTo(HashSet()) { folded[it] == false }
        if (rowFolds.isNotEmpty()) {
            val shown = HashMap<String, Boolean>()
            for (s in v.sections) for (r in s.rows) r.fold?.let { shown[r.id] = it.open }
            rowFolds = rowFolds.filter { (id, open) -> shown[id]?.let { it != open } == true }
        }
        if (orderAnswered) {
            order = emptyMap()
            orderAnswered = false
        }
        // The selection keeps the rows still listed; a view without it (a web app before it) ends it.
        ticked?.let { t ->
            ticked = if (v.select == null || v.locked) null else {
                val listed = HashSet<String>()
                for (s in v.sections) for (r in s.rows) listed += r.id
                t.filterTo(HashSet()) { it in listed }
            }
        }
        view = v
        revision++
        changed()
    }

    private var startedAt = 0L

    /**
     * Shown and asked for its first view, for at most [WAIT_MS]: the frame draws the screen's
     * canvas meanwhile rather than the web page it stands in for (3.2: the web project flashed
     * between the drawer and the native project). A view that says the page shows ends it.
     */
    val waiting: Boolean
        get() = view == null && !unavailable && sub != null && android.os.SystemClock.uptimeMillis() - startedAt < WAIT_MS

    /** Whether the screen can stand in for the web list: a view came, the account is not locked, and the web app draws this route natively. */
    val drawable: Boolean get() = !unavailable && view?.locked == false && view?.native != false

    fun hides(id: String, section: String): Boolean = overlay.hides(id, section)

    /**
     * Sends [action]'s intent; [section] is where its row stands, for the overlay. The menu's Select
     * selects on the native screen when the view carries the selection (native-list-select).
     */
    fun act(action: ShellRowAction, section: String? = null) {
        if (action.id == SELECT && section == null && view?.select != null) return select(true)
        send(action.task, section)
    }

    fun send(task: ShellTaskIntent, section: String? = null): Unit = send(task, section?.let { s -> task.ids.map { it to s } }.orEmpty())

    /** Sends [task]; [places] are its rows and the sections they stand in, which they leave at once when the intent takes them out. */
    private fun send(task: ShellTaskIntent, places: List<Pair<String, String>>) {
        val ch = channel ?: return
        val token = "i${++serial}"
        if (places.isNotEmpty() && ListModel.leaves(task)) {
            for ((id, section) in places) overlay.hide(listOf(id), section, token)
            revision++
        }
        ch.intent(TASK, task.toJson()) { a -> answered(token, a) }
    }

    /** Whether the list selects now (native-list-select). */
    val selecting: Boolean get() = ticked != null

    /** Starts ([on]) or ends the selection, with nothing ticked. */
    fun select(on: Boolean) {
        ticked = if (on) emptySet() else null
        revision++
    }

    /** Ticks the row [id], or unticks it. */
    fun tick(id: String) {
        val t = ticked ?: return
        ticked = if (id in t) t - id else t + id
    }

    /** The ticked rows in the order [items] shows them. */
    fun tickedIds(items: List<ListItem>): List<String> = ListModel.tickedInOrder(items, ticked.orEmpty(), view)

    /** The header's words for the ticked rows ("3 selected"). */
    val selectTitle: String get() = view?.select?.title.orEmpty().replace("{count}", (ticked?.size ?: 0).toString())

    /**
     * A button of the selection's bar: its intent with the ticked rows of [items]. Complete and Delete
     * take the rows out at once, and the selection ends after any of them.
     */
    fun actOnTicked(action: ShellRowAction, items: List<ListItem>) {
        val ids = tickedIds(items)
        if (ids.isEmpty()) return
        val at = HashMap<String, String>()
        for (x in items) if (x is ListItem.Row && x.row.id !in at) at[x.row.id] = x.section
        send(action.task.copy(ids = ids), ids.mapNotNull { id -> at[id]?.let { id to it } })
        select(false)
    }

    /**
     * Ticked rows dragged together landed (native-list-select): they show there at once, and the
     * `reorder` intent names them all, their section and the unticked rows around them.
     */
    fun gather(g: Gathered, ids: List<String>) {
        val ch = channel ?: return
        order = order + (g.section to g.ids)
        orderAnswered = false
        revision++
        val task = ShellTaskIntent(action = "reorder", ids = ids, section = g.section, route = route, before = g.above, after = g.below)
        ch.intent(TASK, task.toJson()) { a ->
            if (a is SurfaceChannel.Answer.Failed) {
                order = order - g.section
                revision++
            } else {
                orderAnswered = true
                answered("g", a)
            }
        }
    }

    private fun answered(token: String, a: SurfaceChannel.Answer) {
        when (a) {
            is SurfaceChannel.Answer.Failed -> {
                overlay.failed(token)
                revision++
            }
            is SurfaceChannel.Answer.Data -> {
                val r = a.data?.let { try { ShellIntentResult.fromJson(it) } catch (e: ContractException) { null } }
                val message = r?.message
                if (!message.isNullOrEmpty()) toast = ListToast(message, r.undo, ++serial)
            }
        }
    }

    /**
     * A drag left row [id] at its place in [ids] (its section's rows, in the new order): the
     * `reorder` intent with the rows now above and below it, as the web list's drop writes it.
     * [across]: the row came from another section (native-list-move), which may hold nothing else.
     */
    fun reorder(section: String, ids: List<String>, id: String, across: Boolean = false) {
        val ch = channel ?: return
        val i = ids.indexOf(id)
        val above = ids.getOrNull(i - 1)
        val below = ids.getOrNull(i + 1)
        if (i < 0 || (above == null && below == null && !across)) return
        order = order + (section to ids)
        orderAnswered = false
        revision++
        val task = ShellTaskIntent(action = "reorder", ids = listOf(id), section = section, route = route, before = above, after = below)
        ch.intent(TASK, task.toJson()) { a ->
            if (a is SurfaceChannel.Answer.Failed) {
                order = order - section
                revision++
            } else orderAnswered = true
        }
    }

    /** The toast's Undo: the answer's token back to the web app. */
    fun undo(t: ListToast) {
        val ch = channel ?: return
        t.undo?.let { Undo.send(ch, it) }
        if (toast?.serial == t.serial) toast = null
    }

    fun toastGone(t: ListToast) {
        if (toast?.serial == t.serial) toast = null
    }

    /** The list's own page is wanted over this screen (its note, its completed tasks in full): the frame shows the page. */
    var pageWanted: () -> Unit = {}

    /** The route the tablet's detail pane shows beside this list, whose row is marked (native-tablet-android D3). */
    var openRoute by mutableStateOf<String?>(null)
    /** Whether a route opened now takes the place of the one in the detail pane (no new history entry). */
    var replacing: () -> Boolean = { false }

    /** Opens a route in the web app (a row, a tile, a card): the frame pushes its page; this list's own route shows its page. */
    fun open(route: String) {
        if (route == this.route) return pageWanted()
        if (route == openRoute) return
        val replace = replacing()
        if (!replace) leaving()
        channel?.intent(NAVIGATE, ShellNavigate(route = route, replace = if (replace) true else null).toJson()) {}
    }

    /** The header's ☰: the web app opens its menu of places, as the frame's edge swipe does. */
    fun drawer() {
        channel?.intent(DRAWER) {}
    }

    /** A sideways drag to the right that no row uses pulls the drawer in; the frame follows the finger from here. */
    var pulled: () -> Unit = {}

    /** The pull: the web app syncs, and the view follows. */
    fun sync() {
        val ch = channel ?: return
        if (syncing) return
        syncing = true
        ch.intent(SYNC) { syncing = false }
    }

    /**
     * Folds the open section [section], or opens the folded one ([open]: whether it shows open
     * now; [folded]: whether the view folds it). The fold shows at once and goes to the web app,
     * which keeps it where the web list keeps it (native-lists-android D3).
     */
    fun toggle(section: String, folded: Boolean, open: Boolean) {
        if (folded) opened = if (open) opened - section else opened + section
        else closed = if (open) closed + section else closed - section
        channel?.intent(TASK, ShellTaskIntent(action = "fold", ids = emptyList(), section = section, open = !open, route = route).toJson()) {}
    }

    /** A parent's chevron: its subtasks fold or show at once, and the web app keeps the fold where its lists keep it. */
    fun foldRow(row: app.opentodo.contract.ShellRowView) {
        val f = row.fold ?: return
        val open = !(rowFolds[row.id] ?: f.open)
        rowFolds = rowFolds + (row.id to open)
        channel?.intent(TASK, ShellTaskIntent(action = "fold-row", ids = listOf(row.id), open = open).toJson()) {}
    }

    /** Drops overlay entries that timed out; called on a timer while shown. */
    fun tick() {
        if (overlay.expire()) revision++
    }

    companion object {
        /**
         * How long a list waits for its first view on the canvas before the page shows. 400 ms was
         * too short for a slow phone: the web list showed, then the native one over it (#4141).
         */
        const val WAIT_MS = 1_000L
        const val VIEW = "today"
        const val LIST = "list"
        const val TASK = "task"
        const val NAVIGATE = "navigate"
        const val SYNC = "sync"
        const val DRAWER = "open-drawer"
        /** The id of the menu's Select (native-list-select). */
        const val SELECT = "select"
    }
}
