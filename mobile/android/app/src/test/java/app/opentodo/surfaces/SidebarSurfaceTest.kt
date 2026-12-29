package app.opentodo.surfaces

import app.opentodo.SurfaceChannel
import app.opentodo.surfaces.sidebar.FULL_DP
import app.opentodo.surfaces.sidebar.RAIL_DP
import app.opentodo.surfaces.sidebar.SidebarSurface
import app.opentodo.surfaces.sidebar.sidebarWidthDp
import app.opentodo.surfaces.sidebar.visibleEntries
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The tablet's native sidebar on the JVM (native-tablet-android 2.2): it follows the `sidebar`
 * view, folds a group or a parent project at once and sends the fold to the web app, hides a
 * folded parent's children, opens an entry's route, and takes its rail when the list would be narrow.
 */
class SidebarSurfaceTest {
    private var n = 0
    private val sent = mutableListOf<JSONObject>()
    private val ch = SurfaceChannel { "m${++n}" }.also { it.connect { json -> sent += JSONObject(json) } }
    private val s = SidebarSurface().apply { attach(ch) }

    private val view = """{
      "destinations":[{"id":"inbox","route":"/","title":"Inbox","icon":"inbox","count":3,"a11y":"Inbox, 3 open tasks"}],
      "groups":[{"id":"projects","title":"Projects","folded":false,"entries":[
        {"id":"project:home","route":"/project/home","title":"Home","hue":"#2563eb","depth":0,"folded":false,"a11y":"Home"},
        {"id":"project:garden","route":"/project/garden","title":"Garden","depth":1,"a11y":"Garden"},
        {"id":"project:work","route":"/project/work","title":"Work","depth":0,"a11y":"Work"}]}],
      "selected":"/","menu":[{"id":"settings","route":"/settings","title":"Settings","a11y":"Settings"}]}"""

    private fun subscribed(): String {
        s.start()
        val sub = sent.last { it.getString("kind") == "subscribe" }
        assertEquals("sidebar", sub.getString("name"))
        return sub.getString("id")
    }
    private fun push(id: String, seq: Int, json: String) = ch.receive("""{"v":2,"id":"$id","kind":"${if (seq == 0) "answer" else "push"}","name":"sidebar","seq":$seq,"data":$json}""")

    @Test fun followsTheViewAndOpensAnEntry() {
        push(subscribed(), 0, view)
        assertEquals(listOf("Inbox"), s.view!!.destinations.map { it.title })
        s.open("/project/work")
        val nav = sent.last()
        assertEquals("navigate", nav.getString("name"))
        assertEquals("/project/work", nav.getJSONObject("args").getString("route"))
    }

    /** native-sidebar-sync: the sync line comes with the view while the sync needs attention; a tap syncs now. */
    @Test fun showsTheSyncLineAndATapSyncs() {
        val id = subscribed()
        push(id, 0, view)
        assertEquals(null, s.view!!.status)
        push(id, 1, view.trimEnd('}') + ""","status":{"severity":"warning","text":"Offline","a11y":"Offline. Last synced 09:41"}}""")
        assertEquals("Offline", s.view!!.status!!.text)
        s.syncNow()
        assertEquals("sync", sent.last().getString("name"))
    }

    @Test fun aFoldShowsAtOnceAndGoesToTheWebApp() {
        val id = subscribed()
        push(id, 0, view)
        val entries = s.view!!.groups[0].entries
        assertEquals(listOf("Home", "Garden", "Work"), visibleEntries(entries, s).map { it.title })
        s.toggle("project:home", false)
        assertTrue(s.folded("project:home", false))
        assertEquals(listOf("Home", "Work"), visibleEntries(entries, s).map { it.title })
        val fold = sent.last().getJSONObject("args")
        assertEquals(listOf("fold", "project:home", false, "sidebar"), listOf(fold.getString("action"), fold.getString("section"), fold.getBoolean("open"), fold.getString("route")))
        // The next view says so: the local stand-in goes, the view's fold stays.
        push(id, 1, view.replace("\"depth\":0,\"folded\":false", "\"depth\":0,\"folded\":true"))
        assertTrue(s.folded("project:home", true))
        s.toggle("projects", false)
        assertTrue(s.folded("projects", false))
    }

    @Test fun anOlderWebAppLeavesTheSidebarUnavailable() {
        val id = subscribed()
        ch.receive("""{"v":2,"id":"$id","kind":"answer","error":{"code":"not-found","message":"no view sidebar"}}""")
        assertTrue(s.unavailable)
        assertFalse(s.view != null)
    }

    @Test fun theRailWhenTheListWouldBeNarrow() {
        assertEquals(RAIL_DP, sidebarWidthDp(600))
        assertEquals(RAIL_DP, sidebarWidthDp(673))
        assertEquals(FULL_DP, sidebarWidthDp(680))
        assertEquals(FULL_DP, sidebarWidthDp(1280))
    }
}
