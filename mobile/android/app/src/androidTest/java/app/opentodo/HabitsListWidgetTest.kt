package app.opentodo

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.view.View
import android.widget.FrameLayout
import android.widget.ListView
import android.widget.RemoteViews
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SdkSuppress
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class HabitsListWidgetTest {
    @SdkSuppress(minSdkVersion = Build.VERSION_CODES.S)
    @Test fun headerAndReusedRowsReturnToSystemColours() {
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val normal = context.getColor(R.color.widget_text)
            val opposite = if (normal == WidgetTheme.LIGHT_PALETTE.text) WidgetTheme.DARK else WidgetTheme.LIGHT
            val forced = WidgetLook(opposite, opacity = 25)
            fun header(look: WidgetLook) = RemoteViews(context.packageName, R.layout.widget_today).apply {
                WidgetTheme.applyListContainer(this, look, R.id.widget_title, moreId = R.id.more, ring = true)
            }
            fun row(look: WidgetLook) = RemoteViews(context.packageName, R.layout.widget_habit_list_row).apply {
                WidgetTheme.applyHabitRow(this, look)
            }
            val parent = FrameLayout(context)
            val root = header(forced).apply(context, parent)
            val item = row(forced).apply(context, parent)
            header(WidgetLook.DEFAULT).reapply(context, root)
            row(WidgetLook.DEFAULT).reapply(context, item)
            assertEquals(normal, root.findViewById<TextView>(R.id.widget_title).currentTextColor)
            assertEquals(normal, root.findViewById<TextView>(R.id.ring_count).currentTextColor)
            assertEquals(255, root.backgroundTintList!!.defaultColor ushr 24)
            assertEquals(normal, item.findViewById<TextView>(R.id.title).currentTextColor)
            assertEquals(context.getColor(R.color.widget_muted), item.findViewById<TextView>(R.id.subtitle).currentTextColor)
        }
    }

    @SdkSuppress(minSdkVersion = Build.VERSION_CODES.S)
    @Test fun restoredRowsAndCountFollowTheSameCheckAndLock() {
        resetApp()
        val manager = AppWidgetManager.getInstance(context)
        shell("appwidget grantbind --package ${context.packageName} --user ${android.os.Process.myUserHandle().hashCode()}")
        ActivityScenario.launch(ComponentActivity::class.java).use { home ->
            val hostId = 4267
            lateinit var host: AppWidgetHost
            lateinit var view: AppWidgetHostView
            var id = 0
            home.onActivity {
                host = AppWidgetHost(context, hostId)
                host.startListening()
                id = host.allocateAppWidgetId()
                assertTrue(manager.bindAppWidgetIdIfAllowed(id, ComponentName(context, HabitsListWidget::class.java)))
                view = host.createView(context, id, manager.getAppWidgetInfo(id))
                it.setContentView(view)
            }
            fun rows() = view.findViewById<ListView>(R.id.list)
            fun progress(done: Int, total: Int): Boolean {
                var correct = false
                home.onActivity {
                    val ring = view.findViewById<View>(R.id.ring_box)
                    val expected = context.getString(R.string.widget_ring_done, done, total)
                    correct = ring?.isShown == true && ring.contentDescription == expected &&
                        view.findViewById<TextView>(R.id.ring_count)?.text.toString() == (total - done).toString() &&
                        view.findViewById<TextView>(R.id.widget_title)?.text == context.getString(R.string.widget_habits) &&
                        view.findViewById<View>(R.id.more)?.hasOnClickListeners() == true &&
                        view.findViewById<View>(R.id.add)?.contentDescription == context.getString(R.string.widget_habit_new)
                }
                return correct
            }
            fun shows(check: Boolean, title: String): Boolean {
                var found = false
                home.onActivity {
                    val list = rows() ?: return@onActivity
                    val label = context.getString(if (check) R.string.widget_habit_uncheck else R.string.widget_habit_check, title)
                    found = (0 until list.childCount).any { i ->
                        list.getChildAt(i).findViewById<View>(R.id.check)?.contentDescription == label
                    }
                }
                return found
            }
            fun publish(at: Long, checked: Boolean, locked: Boolean = false) {
                val habits = (1..40).joinToString(",") {
                    """{"id":"h$it","title":"Walk $it","checked":${it == 1 && checked}}"""
                }
                WidgetStore.publish(context, """{"updatedAt":$at,"today":"${java.time.LocalDate.now()}","count":0,
                    "tasks":[],"locked":$locked,"actions":["habit-check"],"habits":[$habits]}""")
            }
            try {
                val prefs = Prefs(context)
                prefs.setWidgetTheme(id, WidgetTheme.DARK)
                prefs.setWidgetOpacity(id, 80)
                publish(1, false)
                waitUntil("first row") { shows(false, "Walk 1") }
                waitUntil("ring, title, menu and add") { progress(0, 40) }
                home.onActivity {
                    val first = rows().getChildAt(0)
                    assertEquals(WidgetTheme.DARK_PALETTE.text, first.findViewById<TextView>(R.id.title).currentTextColor)
                    assertEquals(WidgetTheme.DARK_PALETTE.muted, first.findViewById<TextView>(R.id.subtitle).currentTextColor)
                }
                home.onActivity { rows().setSelection(39) }
                waitUntil("last row") { shows(false, "Walk 40") }
                home.onActivity { rows().setSelection(0) }
                waitUntil("back to top") { shows(false, "Walk 1") }
                home.onActivity {
                    it.setContentView(FrameLayout(it))
                    host.stopListening()
                    host = object : AppWidgetHost(context, hostId) {
                        override fun onCreateView(context: Context, appWidgetId: Int, appWidget: AppWidgetProviderInfo) = view
                    }
                    host.startListening()
                }
                publish(2, true)
                InstrumentationRegistry.getInstrumentation().waitForIdleSync()
                home.onActivity { it.setContentView(host.createView(context, id, view.appWidgetInfo)) }
                waitUntil("new count") { progress(1, 40) }
                waitUntil("checked row after restoring") { shows(true, "Walk 1") }
                // A new day must update the header and the actual launcher rows together,
                // without logging anything or fetching a replacement handover.
                val today = java.time.LocalDate.now()
                val yesterday = today.minusDays(1)
                Prefs(context).widget = """{"updatedAt":2,"today":"$yesterday","dayStart":0,"count":0,"tasks":[],"actions":["habit-check"],
                    "habits":[{"id":"h1","title":"Walk 1","checked":true},
                    {"id":"h2","title":"Walk 2","checked":true,"checkedOn":"$yesterday","cycleEnd":"$today"}]}"""
                home.onActivity { BootReceiver().onReceive(context, android.content.Intent(android.content.Intent.ACTION_TIMEZONE_CHANGED)) }
                waitUntil("only the weekly row stays checked") {
                    progress(1, 2) && shows(false, "Walk 1") && shows(true, "Walk 2")
                }
                publish(3, false, locked = true)
                waitUntil("no habit rows when locked") {
                    var empty = false
                    home.onActivity {
                        empty = rows()?.count == 0 && view.findViewById<View>(R.id.message)?.isShown == true &&
                            view.findViewById<View>(R.id.ring_box)?.visibility == View.GONE &&
                            view.findViewById<TextView>(R.id.ring_count)?.text.isNullOrEmpty() &&
                            view.findViewById<View>(R.id.ring_box)?.contentDescription.isNullOrEmpty() &&
                            view.findViewById<View>(R.id.add)?.visibility == View.GONE
                    }
                    empty
                }
                publish(4, false)
                waitUntil("unlocked list") { progress(0, 40) && shows(false, "Walk 1") }
                fun resize(width: Int) {
                    manager.updateAppWidgetOptions(id, android.os.Bundle().apply {
                        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, width)
                    })
                }
                resize(110)
                waitUntil("ring fits the narrow widget") {
                    var compact = false
                    home.onActivity {
                        compact = view.findViewById<View>(R.id.header).visibility == View.GONE &&
                            view.findViewById<View>(R.id.ring_box).isShown && view.findViewById<View>(R.id.more).isShown
                    }
                    compact
                }
                resize(310)
                waitUntil("header returns") { progress(0, 40) }
                HabitsListWidget().onDeleted(context, intArrayOf(id))
                assertEquals(WidgetTheme.SYSTEM, prefs.widgetTheme(id))
                assertEquals(100, prefs.widgetOpacity(id))
            } finally {
                home.onActivity { host.deleteAppWidgetId(id); host.stopListening() }
                resetApp()
            }
        }
    }
}
