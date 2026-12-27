package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens

/**
 * The Project widget's picker (android-project-widget D3, android-widget-theme): lets the user
 * pick the widget's project and appearance theme (System / Light / Dark) using OpenTodo's native
 * kit [Sheet] over the home screen. Exported, as a configuration activity must be; acts only for a
 * widget id that belongs to this app's [ProjectWidget].
 */
class ProjectPickActivity : ComponentActivity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private var changed = false

    override fun onDestroy() {
        super.onDestroy()
        if (changed) WidgetStore.redrawAfterSheet(this)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, result())
        val manager = AppWidgetManager.getInstance(this)
        if (manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, ProjectWidget::class.java)) {
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val model = WidgetModel.parse(prefs.widget)
        val projects = model?.pickable().orEmpty()
        val chosen = prefs.widgetProject(widgetId)
        val kitTheme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        if (projects.isEmpty()) {
            setResult(RESULT_OK, result())
            ProjectWidget.draw(this, manager, intArrayOf(widgetId))
        }

        setContentView(
            ComposeView(this).apply {
                setContent {
                    var selectedTheme by remember { mutableStateOf(prefs.widgetTheme(widgetId)) }
                    ProvideKit(kitTheme) {
                        val kit = Kit.current
                        val accent = kit.color("accent")
                        Sheet(
                            onDismiss = { finish() },
                            header = {
                                Row(
                                    Modifier
                                        .fillMaxWidth()
                                        .padding(top = 6.dp, bottom = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    BasicText(
                                        text = stringResource(R.string.widget_project_pick),
                                        modifier = Modifier.weight(1f),
                                        style = kit.text(Tokens.Type.TITLE, "textStrong"),
                                    )
                                }
                            },
                        ) {
                            Column(
                                Modifier
                                    .fillMaxWidth()
                                    .heightIn(max = 500.dp)
                                    .verticalScroll(rememberScrollState())
                                    .padding(horizontal = 16.dp)
                                    .padding(bottom = 18.dp),
                            ) {
                                WidgetThemeSelector(
                                    selected = selectedTheme,
                                    onSelect = { next ->
                                        selectedTheme = next
                                        changed = true
                                        prefs.setWidgetTheme(widgetId, next)
                                        if (chosen != null || projects.isEmpty()) {
                                            ProjectWidget.draw(this@ProjectPickActivity, manager, intArrayOf(widgetId))
                                            setResult(RESULT_OK, result())
                                        }
                                    },
                                )
                                Spacer(Modifier.height(14.dp))
                                if (projects.isEmpty()) {
                                    val boxShape = RoundedCornerShape(Tokens.Radius.CARD.dp)
                                    Box(
                                        Modifier
                                            .fillMaxWidth()
                                            .clip(boxShape)
                                            .background(kit.color("sunken"))
                                            .padding(14.dp),
                                    ) {
                                        BasicText(
                                            text = stringResource(if (model?.locked == true) R.string.widget_project_unlock else R.string.widget_open_app),
                                            style = kit.text(Tokens.Type.PROSE, "muted"),
                                        )
                                    }
                                    Spacer(Modifier.height(14.dp))
                                    Box(
                                        Modifier
                                            .align(Alignment.End)
                                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                                            .background(accent)
                                            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = { finish() })
                                            .padding(horizontal = 16.dp, vertical = 9.dp),
                                    ) {
                                        BasicText(stringResource(android.R.string.ok), style = kit.text(Tokens.Type.H3, "onAccent"))
                                    }
                                } else {
                                    val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
                                    Column(
                                        Modifier
                                            .fillMaxWidth()
                                            .clip(cardShape)
                                            .background(kit.color("raised"))
                                            .border(1.dp, kit.color("borderSoft"), cardShape),
                                    ) {
                                        projects.forEachIndexed { idx, project ->
                                            // Saved views follow the projects under their own heading (widget-saved-view).
                                            val view = project.id.startsWith(WidgetModel.VIEW_PREFIX)
                                            if (view && (idx == 0 || !projects[idx - 1].id.startsWith(WidgetModel.VIEW_PREFIX))) {
                                                if (idx > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                                                BasicText(
                                                    text = stringResource(R.string.widget_project_views),
                                                    modifier = Modifier.padding(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 4.dp).semantics { heading() },
                                                    style = kit.text(Tokens.Type.META, "muted"),
                                                )
                                            } else if (idx > 0) {
                                                Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                                            }
                                            val selected = project.id == chosen
                                            Row(
                                                Modifier
                                                    .fillMaxWidth()
                                                    .heightIn(min = Tokens.Size.PHONE_ROW.dp)
                                                    .background(if (selected) kit.color("selectedRow") else Color.Transparent)
                                                    .clickable(
                                                        remember { MutableInteractionSource() },
                                                        kit.ripple,
                                                        role = Role.Button,
                                                        onClick = {
                                                            changed = true
                                                            prefs.setWidgetProject(widgetId, project.id)
                                                            prefs.setWidgetTheme(widgetId, selectedTheme)
                                                            ProjectWidget.draw(this@ProjectPickActivity, manager, intArrayOf(widgetId))
                                                            setResult(RESULT_OK, result())
                                                            finish()
                                                        },
                                                    )
                                                    .padding(horizontal = 14.dp, vertical = 12.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                BasicText(
                                                    text = project.name ?: "",
                                                    modifier = Modifier.weight(1f),
                                                    style = kit.text(Tokens.Type.PROSE, "textStrong"),
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                                if (selected) {
                                                    Spacer(Modifier.width(12.dp))
                                                    Canvas(Modifier.size(18.dp)) {
                                                        val p = Path().apply {
                                                            moveTo(size.width * 0.18f, size.height * 0.52f)
                                                            lineTo(size.width * 0.42f, size.height * 0.76f)
                                                            lineTo(size.width * 0.84f, size.height * 0.26f)
                                                        }
                                                        drawPath(p, accent, style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            },
        )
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
