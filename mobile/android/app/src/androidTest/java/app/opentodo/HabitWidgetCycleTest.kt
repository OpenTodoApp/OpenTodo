package app.opentodo

import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.view.View
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/** A launcher can still hold yesterday's RemoteViews with no WebView or server running. */
@RunWith(AndroidJUnit4::class)
class HabitWidgetCycleTest {
    @Test fun redrawAndTapUseTheClockAndTheDisplayedCheck() {
        resetApp()
        val manager = AppWidgetManager.getInstance(context)
        val prefs = Prefs(context)
        val main = InstrumentationRegistry.getInstrumentation()
        shell("appwidget grantbind --package ${context.packageName} --user ${android.os.Process.myUserHandle().hashCode()}")
        val host = AppWidgetHost(context, 4351)
        val id = host.allocateAppWidgetId()
        lateinit var view: AppWidgetHostView
        fun label(): String {
            var text = ""
            main.runOnMainSync { text = view.findViewById<View>(R.id.habit_check)?.contentDescription?.toString().orEmpty() }
            return text
        }
        val today = LocalDate.now()
        val yesterday = today.minusDays(1)
        fun checked(day: LocalDate, cycle: String = "") = """{"today":"$day","dayStart":0,"count":0,"tasks":[],"actions":["habit-check"],
            "habits":[{"id":"read","title":"Read","checked":true,$cycle"days":[{"day":"$day","state":"done"}]}]}"""
        val undo = context.getString(R.string.widget_habit_uncheck, "Read")
        val check = context.getString(R.string.widget_habit_check, "Read")
        try {
            main.runOnMainSync {
                host.startListening()
                assertTrue(manager.bindAppWidgetIdIfAllowed(id, ComponentName(context, HabitWidget::class.java)))
                view = host.createView(context, id, manager.getAppWidgetInfo(id))
                prefs.setWidgetHabit(id, "read")
                WidgetStore.publish(context, checked(today))
            }
            waitForWidget("today checked") { label() == undo }
            // Advance the clock relative to the stored handover, without a new publication.
            prefs.widget = checked(yesterday)
            main.runOnMainSync { BootReceiver().onReceive(context, Intent(Intent.ACTION_TIME_CHANGED)) }
            waitUntil("daily check cleared") { label() == check }
            assertEquals(checked(yesterday), prefs.widget)
            prefs.widget = checked(yesterday, """"checkedOn":"$yesterday","cycleEnd":"$today",""")
            main.runOnMainSync { CalendarWidget().onReceive(context, Intent(CalendarWidget.ACTION_DAY)) }
            waitUntil("check held until the end of the period") { label() == undo }
            WidgetStore.toggleHabit(context, "read")
            waitUntil("carried check undone") { label() == check }
            val pending = HabitPending.parse(prefs.habitPending)
            assertEquals(setOf("read@$yesterday"), pending.keys)
            assertEquals(HabitPending.OP_UNCHECK, pending.values.single().op)
            // A delayed alarm must not turn a tap on a stale daily check into yesterday's Undo.
            prefs.widget = checked(yesterday)
            WidgetStore.toggleHabit(context, "read")
            assertEquals(HabitPending.OP_CHECK, HabitPending.parse(prefs.habitPending)["read@$today"]?.op)
        } finally {
            main.runOnMainSync {
                host.deleteAppWidgetId(id)
                host.stopListening()
            }
            resetApp()
        }
    }
}
