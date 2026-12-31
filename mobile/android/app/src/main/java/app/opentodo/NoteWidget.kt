package app.opentodo

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import java.net.URLEncoder

/**
 * The New note widget (android-note-widget D1): the Quick add widget's button with the note
 * icon. A tap opens the web app on the Notes page creating a note, from the template chosen
 * in its settings when one is set; the templates are what the web app published.
 */
class NoteWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = draw(context, manager, ids)

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, appWidgetId: Int, newOptions: Bundle) {
        draw(context, manager, intArrayOf(appWidgetId))
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        val prefs = Prefs(context)
        for (id in ids) prefs.setWidgetNoteTemplate(id, null)
        for (id in ids) prefs.setWidgetTheme(id, WidgetTheme.SYSTEM)
    }

    companion object {
        const val BUILTIN_PREFIX = "builtin:"
        const val MAX_TEMPLATE_ID = 200

        /** `builtin:<slug>` names a library note template; anything else a user template's note id. */
        fun isBuiltin(id: String): Boolean = id.startsWith(BUILTIN_PREFIX)

        /** The address the widget opens: the Notes page creating a note, from [templateId] when one is set. Pure for JVM tests. */
        fun path(templateId: String?): String {
            val id = templateId?.trim().orEmpty().take(MAX_TEMPLATE_ID)
            if (id.isEmpty()) return "/notes?new=1"
            return "/notes?new=1&template=" + URLEncoder.encode(id, "UTF-8").replace("+", "%20")
        }

        fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
            val prefs = Prefs(context)
            val model = WidgetModel.parse(prefs.widget)
            val title = context.getString(R.string.widget_note_label)
            for (id in ids) {
                val templateId = prefs.widgetNoteTemplate(id)
                val options = manager.getAppWidgetOptions(id)
                val minW = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 110)
                val compact = minW in 1 until 100
                val v = RemoteViews(context.packageName, if (compact) R.layout.widget_quick_add_compact else R.layout.widget_quick_add)
                v.setImageViewResource(R.id.quick_add_icon, R.drawable.ic_note)
                v.setTextViewText(R.id.quick_add_title, title)
                WidgetTheme.applyQuickAdd(v, R.id.quick_add, R.id.quick_add_icon, R.id.quick_add_title, if (compact) null else R.id.quick_add_summary, prefs.widgetLook(id))
                v.setContentDescription(R.id.quick_add, title)
                if (!compact) {
                    val summary = model?.noteTemplate(templateId)?.title
                    v.setTextViewText(R.id.quick_add_summary, summary ?: "")
                    v.setViewVisibility(R.id.quick_add_summary, if (summary == null) View.GONE else View.VISIBLE)
                }
                v.setOnClickPendingIntent(R.id.quick_add, WidgetStore.open(context, path(templateId), 3000 + id))
                manager.updateAppWidget(id, v)
            }
        }
    }
}
