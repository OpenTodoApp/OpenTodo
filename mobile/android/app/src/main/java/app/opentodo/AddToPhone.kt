package app.opentodo

import android.annotation.SuppressLint
import android.app.Activity
import android.app.StatusBarManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.drawable.Icon
import android.os.Build
import android.os.Handler
import android.os.Looper

/**
 * fastest-capture D3: asks the system to add the Add task tile (Android 13) or the Quick add
 * widget. The system shows its own question and the person answers there; the app asks only
 * when a button in Settings is pressed.
 */
object AddToPhone {
    enum class Place { TILE, WIDGET }

    const val ADDED = "added"
    const val NOT_ADDED = "not-added"

    /** The place the page names, or null for anything else. */
    fun place(name: String?): Place? = when (name) {
        "tile" -> Place.TILE
        "widget" -> Place.WIDGET
        else -> null
    }

    fun answer(added: Boolean): String = if (added) ADDED else NOT_ADDED

    fun canAskForTile(sdkInt: Int): Boolean = sdkInt >= Build.VERSION_CODES.TIRAMISU

    /** A launcher may not support it, and some answer with an error. */
    fun canPinWidget(context: Context): Boolean =
        try { AppWidgetManager.getInstance(context)?.isRequestPinAppWidgetSupported == true } catch (e: RuntimeException) { false }

    /** The tile is there after the question, whether it was added now or before. */
    @SuppressLint("InlinedApi")
    fun tileAdded(result: Int): Boolean =
        result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED || result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED

    fun ask(activity: Activity, place: Place, done: (Boolean) -> Unit) = when (place) {
        Place.TILE -> askTile(activity, done)
        Place.WIDGET -> askWidget(activity, done)
    }

    private fun askTile(activity: Activity, done: (Boolean) -> Unit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return done(false)
        val bar = activity.getSystemService(StatusBarManager::class.java) ?: return done(false)
        bar.requestAddTileService(
            ComponentName(activity, AddTaskTileService::class.java),
            activity.getString(R.string.widget_quick_add_label),
            Icon.createWithResource(activity, R.drawable.ic_add),
            activity.mainExecutor,
        ) { result -> done(tileAdded(result)) }
    }

    private fun askWidget(activity: Activity, done: (Boolean) -> Unit) {
        val manager = AppWidgetManager.getInstance(activity) ?: return done(false)
        val widget = ComponentName(activity, QuickAddWidget::class.java)
        val count = { manager.getAppWidgetIds(widget).size }
        val before = count()
        val asked = try { manager.requestPinAppWidget(widget, null, null) } catch (e: RuntimeException) { false }
        if (!asked) return done(false)
        // The system reports no refusal: look again once its question has gone.
        val main = Handler(Looper.getMainLooper())
        var asking = false
        fun look(waited: Long) {
            val focused = activity.hasWindowFocus()
            if (!focused) asking = true
            when (next(count() > before, focused && (asking || waited >= OPEN_MS), activity.isDestroyed, waited)) {
                Next.ADDED -> done(true)
                Next.NOT_ADDED -> done(false)
                Next.WAIT -> main.postDelayed({ look(waited + STEP_MS) }, STEP_MS)
            }
        }
        look(0)
    }

    enum class Next { ADDED, NOT_ADDED, WAIT }

    /** What the widget's wait does [waited] ms after the question: the question gone ([answered]) without a new widget is a refusal. */
    fun next(added: Boolean, answered: Boolean, gone: Boolean, waited: Long): Next = when {
        added -> Next.ADDED
        answered || gone || waited >= LIMIT_MS -> Next.NOT_ADDED
        else -> Next.WAIT
    }

    /** A question that has not taken the focus by now is not coming; a slow phone needs seconds to show it. */
    const val OPEN_MS = 8_000L
    const val STEP_MS = 500L
    const val LIMIT_MS = 120_000L
}
