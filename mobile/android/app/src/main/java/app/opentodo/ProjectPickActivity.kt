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
 * The Project widget's picker (android-project-widget D3): the published projects as a
 * single-choice list over the home screen, the widget's current one checked. It is the widget's
 * configuration activity (adding the widget asks for a project) and what the project's name at
 * the top of the widget opens. Picking stores the choice for that widget only (D2) and redraws it;
 * the app does not open. Exported, as a configuration activity must be, it acts only for a widget
 * id that belongs to this app's [ProjectWidget].
 */
class ProjectPickActivity : AppCompatActivity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        // A configuration left without a pick places no widget.
        setResult(RESULT_CANCELED, result())
        val manager = AppWidgetManager.getInstance(this)
        if (manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, ProjectWidget::class.java)) {
            finish()
            return
        }
        val prefs = Prefs(this)
        val model = WidgetModel.parse(prefs.widget)
        val projects = model?.pickable().orEmpty()
        if (projects.isEmpty()) {
            // Nothing to choose from yet (never opened, an older server, locked): the widget is
            // placed anyway and asks for a project once there is a list.
            setResult(RESULT_OK, result())
            ProjectWidget.draw(this, manager, intArrayOf(widgetId))
            AlertDialog.Builder(this)
                .setMessage(if (model?.locked == true) R.string.widget_project_unlock else R.string.widget_open_app)
                .setPositiveButton(android.R.string.ok, null)
                .setOnDismissListener { finish() }
                .show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.widget_project_pick)
            .setSingleChoiceItems(projects.map<WidgetModel.Project, CharSequence> { it.name ?: "" }.toTypedArray(), ProjectPick.checked(projects, prefs.widgetProject(widgetId))) { dialog, which ->
                prefs.setWidgetProject(widgetId, projects[which].id)
                ProjectWidget.draw(this, manager, intArrayOf(widgetId))
                setResult(RESULT_OK, result())
                dialog.dismiss()
            }
            .setOnDismissListener { finish() }
            .show()
    }

    private fun result(): Intent = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

    companion object {
        /** What the widget's title opens: the picker for that widget, one pending intent per widget (the data URI keeps them apart). */
        fun pending(context: Context, widgetId: Int): PendingIntent = PendingIntent.getActivity(
            context, 170,
            Intent(context, ProjectPickActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .setData(Uri.parse("opentodo-widget-project-pick:$widgetId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}

/** The picker's pure part, for tests. */
object ProjectPick {
    /** The position of the widget's [chosen] project among [projects], -1 when none is checked. */
    fun checked(projects: List<WidgetModel.Project>, chosen: String?): Int = projects.indexOfFirst { it.id == chosen }
}
