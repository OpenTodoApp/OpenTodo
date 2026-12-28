package app.opentodo

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.widget.FrameLayout
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * android-project-widget: two Project widgets, each drawing its own project from the web app's
 * publication (D2), the list drawn by the widget's own factory. The test is the widget host, as a
 * launcher would be; it binds without the configuration activity, so a widget starts with no project.
 */
@RunWith(AndroidJUnit4::class)
class ProjectWidgetTest {
    private lateinit var host: AppWidgetHost
    private val ids = IntArray(2)
    private val views = arrayOfNulls<AppWidgetHostView>(2)

    private val publication = """{"updatedAt":${System.currentTimeMillis()},"locked":false,"count":0,"overdue":0,"tasks":[],"actions":["complete"],
        "projects":[{"id":"garden","name":"Garden","count":3,"tasks":[{"id":"seeds","title":"Buy seeds","priority":2},{"id":"plan","title":"Plan the beds","due":"2026-10-25","priority":4}]},
                    {"id":"work","name":"Work","count":1,"tasks":[{"id":"report","title":"Send the report","priority":4}]}]}"""

    @Before fun setUp() {
        resetApp()
        val grant = shell("appwidget grantbind --package ${context.packageName} --user ${android.os.Process.myUserHandle().hashCode()}")
        val manager = AppWidgetManager.getInstance(context)
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            host = AppWidgetHost(context, HOST_ID)
            host.startListening()
            for (i in ids.indices) {
                ids[i] = host.allocateAppWidgetId()
                assertTrue("bind allowed (grantbind said: \"$grant\")", manager.bindAppWidgetIdIfAllowed(ids[i], ComponentName(context, ProjectWidget::class.java)))
                views[i] = host.createView(context, ids[i], manager.getAppWidgetInfo(ids[i]))
            }
        }
    }

    @After fun tearDown() {
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            for (id in ids) host.deleteAppWidgetId(id)
            host.stopListening()
        }
        resetApp()
    }

    private fun text(widget: Int, id: Int): String {
        var s = ""
        InstrumentationRegistry.getInstrumentation().runOnMainSync { s = views[widget]?.findViewById<TextView>(id)?.text?.toString() ?: "" }
        return s
    }

    /** The titles (or headings) a widget's list draws. */
    private fun lines(widget: Int): List<String> {
        val factory = ProjectListFactory(context, ids[widget])
        factory.onDataSetChanged()
        val out = ArrayList<String>()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            for (i in 0 until factory.count) {
                val v = factory.getViewAt(i).apply(context, FrameLayout(context))
                out += (v.findViewById<TextView>(R.id.heading) ?: v.findViewById(R.id.title)).text.toString()
            }
        }
        return out
    }

    private fun choose(widget: Int, project: String) {
        Prefs(context).setWidgetProject(ids[widget], project)
        WidgetStore.redraw(context)
    }

    @Test fun beforeAnyPublicationItAsksToOpenTheApp() {
        WidgetStore.redraw(context)
        waitForWidget("the empty widget") { text(0, R.id.message) == context.getString(R.string.widget_open_app) }
        assertTrue(lines(0).isEmpty())
    }

    @Test fun withoutAChoiceItAsksForAProject() {
        WidgetStore.publish(context, publication)
        waitForWidget("the choice asked") { text(0, R.id.message) == context.getString(R.string.widget_project_choose) }
        assertEquals(context.getString(R.string.widget_project), text(0, R.id.pick))
        assertTrue(lines(0).isEmpty())
    }

    @Test fun eachWidgetDrawsItsOwnProject() {
        WidgetStore.publish(context, publication)
        choose(0, "garden")
        choose(1, "work")
        // A redraw can still be landing once the titles show: wait for the count too.
        waitForWidget("both titles and the count") { text(0, R.id.pick) == "Garden" && text(1, R.id.pick) == "Work" && text(0, R.id.count) == "3" }
        assertEquals(listOf("Buy seeds", "Plan the beds", context.getString(R.string.widget_more, 1)), lines(0))
        assertEquals(listOf("Send the report"), lines(1))
        // Switching one leaves the other as it was.
        choose(1, "garden")
        waitForWidget("the switched title") { text(1, R.id.pick) == "Garden" }
        assertEquals(listOf("Buy seeds", "Plan the beds", context.getString(R.string.widget_more, 1)), lines(1))
        assertEquals("Garden", text(0, R.id.pick))
    }

    @Test fun aProjectNoLongerPublishedAsksAgain() {
        WidgetStore.publish(context, publication)
        choose(0, "archived")
        waitForWidget("the choice asked") { text(0, R.id.message) == context.getString(R.string.widget_project_choose) }
        assertTrue(lines(0).isEmpty())
    }

    @Test fun whileLockedOnlyTheCount() {
        WidgetStore.publish(context, """{"updatedAt":1,"locked":true,"count":0,"overdue":0,"tasks":[],"projects":[{"id":"garden","count":3,"tasks":[]}]}""")
        choose(0, "garden")
        waitForWidget("the locked widget") { text(0, R.id.message) == context.getString(R.string.widget_project_locked, 3) }
        assertEquals(context.getString(R.string.widget_project), text(0, R.id.pick))
        assertTrue(lines(0).isEmpty())
    }

    @Test fun aReattachedWorkspaceListSeesTicksAndLocksFromWhileItWasAway() {
        val prefs = Prefs(context)
        val home = """{"count":1,"tasks":[{"id":"call","title":"Call"}]}"""
        val work = """{"count":1,"tasks":[{"id":"send","title":"Send"}]}"""
        val data = publication.dropLast(1) + ""","workspaceLists":[
            {"id":"h","name":"Home","today":$home,"inbox":$home},
            {"id":"w","name":"Work","today":$work,"inbox":$work}]}"""
        prefs.setWidgetProject(ids[0], WidgetModel.TODAY, setOf("h", "w"))
        prefs.setWidgetProject(ids[1], WidgetModel.INBOX, setOf("w"))
        WidgetStore.publish(context, data)
        waitForWidget("different scopes") { text(0, R.id.count) == "2" && text(1, R.id.count) == "1" }
        val cached = ProjectListFactory(context, ids[0])
        cached.onDataSetChanged()
        assertEquals(2, cached.count)
        // Android can reuse a factory without delivering onDataSetChanged while it is off screen.
        prefs.widgetPending = WidgetPending.toJson(mapOf("send" to System.currentTimeMillis()))
        WidgetStore.redraw(context)
        waitForWidget("both counts") { text(0, R.id.count) == "1" && text(1, R.id.count) == "0" }
        assertEquals(1, cached.count)
        assertEquals(listOf("Call"), lines(0))
        assertTrue(lines(1).isEmpty())
        WidgetStore.publish(context, data.replace("false", "true"))
        assertEquals(0, cached.count)
        WidgetStore.clear(context)
        assertNull(prefs.widgetWorkspaces(ids[0]))
        assertNull(prefs.widgetWorkspaces(ids[1]))
    }

    @Test fun signingOutForgetsTheChoices() {
        WidgetStore.publish(context, publication)
        choose(0, "garden")
        WidgetStore.clear(context)
        assertNull(Prefs(context).widgetProject(ids[0]))
        waitForWidget("the empty widget") { text(0, R.id.message) == context.getString(R.string.widget_open_app) }
    }

    companion object { private const val HOST_ID = 4244 }
}
