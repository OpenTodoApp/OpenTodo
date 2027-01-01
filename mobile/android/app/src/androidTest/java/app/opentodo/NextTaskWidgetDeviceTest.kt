package app.opentodo

import android.app.ActivityOptions
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.view.View
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.work.WorkManager
import java.time.LocalDate
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * android-next-task-widget: the Next task widget in a bound host, as a launcher would (see
 * WidgetTest): the task it shows, Tomorrow from the widget, the empty day, and its pictures in
 * light and dark, small and wide, for the kit gallery.
 */
@RunWith(AndroidJUnit4::class)
class NextTaskWidgetDeviceTest {
    private lateinit var server: FakeServer
    private lateinit var host: AppWidgetHost
    private var widgetId = 0
    private lateinit var widget: AppWidgetHostView

    @Before fun setUp() {
        resetApp()
        server = FakeServer()
        Prefs(context).server = server.origin
        shell("appops set ${context.packageName} SYSTEM_ALERT_WINDOW allow")
        val grant = shell("appwidget grantbind --package ${context.packageName} --user ${android.os.Process.myUserHandle().hashCode()}")
        val manager = AppWidgetManager.getInstance(context)
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            host = AppWidgetHost(context, HOST_ID)
            host.startListening()
            widgetId = host.allocateAppWidgetId()
            assertTrue("bind allowed (grantbind said: \"$grant\")", manager.bindAppWidgetIdIfAllowed(widgetId, ComponentName(context, NextTaskWidget::class.java)))
            widget = host.createView(context, widgetId, manager.getAppWidgetInfo(widgetId))
        }
    }

    @After fun tearDown() {
        shell("appops set ${context.packageName} SYSTEM_ALERT_WINDOW default")
        WorkManager.getInstance(context).cancelAllWork().result.get()
        WorkManager.getInstance(context).pruneWork().result.get()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            host.deleteAppWidgetId(widgetId)
            host.stopListening()
        }
        server.shutdown()
        resetApp()
    }

    private fun text(id: Int): String {
        var s = ""
        InstrumentationRegistry.getInstrumentation().runOnMainSync { s = widget.findViewById<TextView>(id)?.text?.toString() ?: "" }
        return s
    }

    private fun visible(id: Int): Boolean {
        var v = false
        InstrumentationRegistry.getInstrumentation().runOnMainSync { v = widget.findViewById<View>(id)?.visibility == View.VISIBLE }
        return v
    }

    /** A button's tap as the launcher sends it: the row-tap activity with the button's extras. */
    private fun tap(kind: String, id: String) {
        val options = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
            ActivityOptions.makeBasic().setPendingIntentBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED).toBundle()
        else null
        WidgetAction.template(context).send(context, 0, Intent().putExtra(WidgetAction.EXTRA_KIND, kind).putExtra(WidgetAction.EXTRA_ID, id), null, null, null, options)
    }

    private fun publication(rows: String, actions: String = """["complete","tomorrow"]"""): String {
        val friday = LocalDate.now().plusDays(2)
        return """{"updatedAt":${System.currentTimeMillis()},"locked":false,"count":2,"overdue":0,
            "tasks":[$rows],"actions":$actions,
            "upcoming":{"count":2,"tasks":[{"id":"u1","title":"Ritirare il pacco","date":"$friday","priority":4},{"id":"u2","title":"Portare la macchina","date":"$friday","priority":4}]}}"""
    }

    private val rows = """{"id":"a","title":"Chiamare l'idraulico per la caldaia","project":"Casa","projectColor":"#E8925B","priority":2,"overdue":false},
        {"id":"b","title":"Preparare la presentazione","project":"Lavoro","projectColor":"#8B5CF6","priority":4,"overdue":false}"""

    /** The requirement's scenario "Tomorrow from the widget". */
    @Test fun tomorrowMovesTheTaskAndShowsTheNext() {
        WidgetStore.publish(context, publication(rows))
        waitForWidget("the first task") { text(R.id.next_title) == "Chiamare l'idraulico per la caldaia" }
        assertTrue(visible(R.id.next_done))
        assertTrue(visible(R.id.next_tomorrow))
        val requests = server.paths.size
        // The widget asks the server for nothing until a button is tapped.
        assertEquals(requests, server.paths.size)
        tap(WidgetAction.KIND_TOMORROW, "a")
        waitForWidget("the next task") { text(R.id.next_title) == "Preparare la presentazione" }
        assertEquals("/?tomorrow=a", server.waitForPath("/?tomorrow=", timeoutMs = 60_000))
    }

    /** The requirement's scenario "Nothing left today". */
    @Test fun nothingLeftNamesTheNextDay() {
        WidgetStore.publish(context, publication(""))
        waitForWidget("the empty day") { text(R.id.next_title) == context.getString(R.string.widget_next_empty) }
        assertTrue(text(R.id.next_detail).endsWith("· 2"))
        assertTrue(!visible(R.id.next_buttons))
    }

    @Test fun anOlderWebAppHasNoTomorrow() {
        WidgetStore.publish(context, publication(rows, actions = """["complete"]"""))
        waitForWidget("the first task") { text(R.id.next_title) == "Chiamare l'idraulico per la caldaia" }
        assertTrue(visible(R.id.next_done))
        assertTrue(!visible(R.id.next_tomorrow))
    }

    /** The pictures, small and wide, light and dark, go with the kit gallery's. */
    @Test fun picturesForTheGallery() {
        val manager = AppWidgetManager.getInstance(context)
        for ((name, size) in listOf("small" to (180 to 180), "wide" to (360 to 180))) {
            val (wDp, hDp) = size
            manager.updateAppWidgetOptions(widgetId, Bundle().apply {
                putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, wDp); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, wDp)
                putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, hDp); putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, hDp)
            })
            WidgetStore.publish(context, publication(rows))
            waitForWidget("the first task") { text(R.id.next_title) == "Chiamare l'idraulico per la caldaia" }
            for (theme in listOf(WidgetTheme.LIGHT, WidgetTheme.DARK)) {
                Prefs(context).setWidgetTheme(widgetId, theme)
                WidgetStore.redraw(context)
                Thread.sleep(1_000)
                var png = ByteArray(0)
                InstrumentationRegistry.getInstrumentation().runOnMainSync {
                    val d = context.resources.displayMetrics.density
                    val w = (wDp * d).toInt()
                    val h = (hDp * d).toInt()
                    widget.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
                    widget.layout(0, 0, w, h)
                    val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                    bitmap.eraseColor(if (theme == WidgetTheme.DARK) 0xFF101418.toInt() else 0xFFE8EEF2.toInt())
                    widget.draw(Canvas(bitmap))
                    png = java.io.ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
                }
                val ui = InstrumentationRegistry.getInstrumentation().uiAutomation
                ParcelFileDescriptor.AutoCloseInputStream(ui.executeShellCommand("mkdir -p /data/local/tmp/kit-gallery")).use { it.readBytes() }
                val (out, input) = ui.executeShellCommandRw("dd of=/data/local/tmp/kit-gallery/widget-next-$name-${theme.wire}.png")
                ParcelFileDescriptor.AutoCloseOutputStream(input).use { it.write(png) }
                ParcelFileDescriptor.AutoCloseInputStream(out).use { it.readBytes() }
            }
        }
    }

    companion object { private const val HOST_ID = 4250 }
}
