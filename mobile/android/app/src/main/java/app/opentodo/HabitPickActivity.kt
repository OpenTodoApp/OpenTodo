package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

/**
 * The Habit widget's picker (android-habit-widget D2): the published habits as a
 * single-choice list over the home screen, the widget's current one checked. It is
 * the widget's configuration activity (adding the widget asks for a habit, and
 * Android 12+ can reconfigure it from the launcher). Exported as a configuration
 * activity must be, it acts only for a widget id that belongs to [HabitWidget].
 */
class HabitPickActivity : AppCompatActivity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, result())
        val manager = AppWidgetManager.getInstance(this)
        if (manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, HabitWidget::class.java)) {
            finish()
            return
        }
        val prefs = Prefs(this)
        val model = HabitModel.parse(prefs.widget)
        val habits = model?.pickable().orEmpty()
        if (habits.isEmpty()) {
            setResult(RESULT_OK, result())
            HabitWidget.draw(this, manager, intArrayOf(widgetId))
            val msg = when {
                model?.locked == true -> R.string.widget_habit_unlock
                model != null -> R.string.widget_habit_none
                else -> R.string.widget_open_app
            }
            AlertDialog.Builder(this)
                .setMessage(msg)
                .setPositiveButton(android.R.string.ok, null)
                .setOnDismissListener { finish() }
                .show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.widget_habit_pick)
            .setSingleChoiceItems(
                habits.map<HabitModel.Habit, CharSequence> { it.title ?: "" }.toTypedArray(),
                HabitPick.checked(habits, prefs.widgetHabit(widgetId)),
            ) { dialog, which ->
                prefs.setWidgetHabit(widgetId, habits[which].id)
                HabitWidget.draw(this, manager, intArrayOf(widgetId))
                setResult(RESULT_OK, result())
                dialog.dismiss()
            }
            .setOnDismissListener { finish() }
            .show()
    }

    private fun result(): Intent = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

    companion object {
        fun pending(context: Context, widgetId: Int): PendingIntent = PendingIntent.getActivity(
            context, 180,
            Intent(context, HabitPickActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .setData(Uri.parse("opentodo-widget-habit-pick:$widgetId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}

/** Pure helper for unit tests. */
object HabitPick {
    fun checked(habits: List<HabitModel.Habit>, chosen: String?): Int = habits.indexOfFirst { it.id == chosen }
}
