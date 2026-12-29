package app.opentodo.surfaces.sidebar

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.opentodo.SurfaceChannel
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellNavigate
import app.opentodo.contract.ShellSidebarView
import app.opentodo.contract.ShellTaskIntent
import org.json.JSONObject

/**
 * The tablet's native sidebar (native-tablet-android D2): it follows the web app's `sidebar` view
 * while shown, opens an entry's route, and folds a group or a parent project through the `task`
 * intent with route `sidebar`, shown at once until the next view says so. It decides nothing:
 * every entry, word and count comes from the view.
 */
class SidebarSurface {
    var view by mutableStateOf<ShellSidebarView?>(null)
        private set
    /** The web app has no `sidebar` view (an older server): the frame keeps the phone layout's rules. */
    var unavailable by mutableStateOf(false)
        private set
    /** Folds made here, by group id or `project:<id>`, until a view shows them (true: folded). */
    var folds by mutableStateOf(emptyMap<String, Boolean>())
        private set
    /** Called when the view arrives or the web app refuses it. */
    var changed: () -> Unit = {}
    /** Called before an entry's route opens, so the frame can settle what it shows. */
    var opening: (String) -> Unit = {}

    private var channel: SurfaceChannel? = null
    private var sub: String? = null

    fun attach(ch: SurfaceChannel?) {
        if (ch === channel) return
        stop()
        channel = ch
        view = null
        unavailable = false
    }

    fun start() {
        val ch = channel ?: return
        if (sub != null) return
        sub = ch.subscribe(VIEW, null, onFailed = {
            sub = null
            unavailable = true
            changed()
        }) { d -> received(d) }
    }

    fun stop() {
        sub?.let { channel?.unsubscribe(it) }
        sub = null
    }

    fun received(d: JSONObject) {
        val v = try { ShellSidebarView.fromJson(d) } catch (e: ContractException) { return }
        val shown = buildMap {
            for (g in v.groups) {
                g.folded?.let { put(g.id, it) }
                for (e in g.entries) e.folded?.let { put(e.id, it) }
            }
        }
        folds = folds.filterKeys { k -> shown[k] != folds[k] }
        view = v
        changed()
    }

    /** Whether the group or project [id] shows folded now: the local fold first, then the view's. */
    fun folded(id: String, viewFolded: Boolean?): Boolean = folds[id] ?: (viewFolded == true)

    /** Folds or opens the group or parent project [id] (`project:<id>` for a project). */
    fun toggle(id: String, viewFolded: Boolean?) {
        val fold = !folded(id, viewFolded)
        folds = folds + (id to fold)
        channel?.intent(TASK, ShellTaskIntent(action = "fold", ids = emptyList(), section = id, open = !fold, route = ROUTE).toJson()) {}
    }

    /** A tap on the sync line: the page syncs now, as the web footer's Retry (native-sidebar-sync). */
    fun syncNow() {
        channel?.intent(SYNC) {}
    }

    fun open(route: String) {
        opening(route)
        channel?.intent(NAVIGATE, ShellNavigate(route = route).toJson()) {}
    }

    companion object {
        const val VIEW = "sidebar"
        const val ROUTE = "sidebar"
        const val TASK = "task"
        const val NAVIGATE = "navigate"
        const val SYNC = "sync"
    }
}
