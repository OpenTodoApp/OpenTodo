package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.Glyph
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens

/** The View widget's themed configuration sheet. Refreshes from the web app's widget publication. */
class ViewConfigActivity : ComponentActivity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, result())
        val manager = AppWidgetManager.getInstance(this)
        if (manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, ViewWidget::class.java)) {
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val initial = ViewWidgetConfig.parse(prefs.widgetView(widgetId))
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        val initialModel = WidgetModel.parse(prefs.widget)
        if ((initialModel == null || initialModel.workspaces == null || initialModel.projects == null) && prefs.server != null) {
            HiddenRun.enqueueOnce(this, "/")
        }

        val sp = getSharedPreferences("opentodo", Context.MODE_PRIVATE)
        setContentView(
            ComposeView(this).apply {
                setContent {
                    var rawWidget by remember { mutableStateOf(prefs.widget) }
                    DisposableEffect(sp) {
                        val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
                            if (key == "widget") rawWidget = prefs.widget
                        }
                        sp.registerOnSharedPreferenceChangeListener(listener)
                        rawWidget = prefs.widget
                        onDispose { sp.unregisterOnSharedPreferenceChangeListener(listener) }
                    }
                    val model = remember(rawWidget) { WidgetModel.parse(rawWidget) }
                    ProvideKit(theme) {
                        ViewConfigSheet(
                            initial = initial,
                            model = model,
                            onDismiss = { finish() },
                            onSave = { cfg ->
                                prefs.setWidgetView(widgetId, cfg.toJson())
                                ViewWidget.draw(this@ViewConfigActivity, manager, intArrayOf(widgetId))
                                setResult(RESULT_OK, result())
                                finish()
                            },
                        )
                    }
                }
            },
        )
    }

    private fun result(): Intent = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

    companion object {
        fun pending(context: Context, widgetId: Int): PendingIntent = PendingIntent.getActivity(
            context, 190,
            Intent(context, ViewConfigActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .setData(Uri.parse("opentodo-widget-view-pick:$widgetId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}

@Composable
internal fun ViewConfigSheet(
    initial: ViewWidgetConfig,
    model: WidgetModel?,
    onDismiss: () -> Unit,
    onSave: (ViewWidgetConfig) -> Unit,
) {
    val kit = Kit.current
    var workspaceIds by rememberSaveable { mutableStateOf(initial.scopes.values.distinct().singleOrNull()) }
    var views by rememberSaveable { mutableStateOf(initial.views.toSet()) }
    val workspaces = remember(model) { model?.pickableWorkspaces().orEmpty() }
    val choices = remember(model, workspaceIds) { ViewChoice.choices(model?.forWorkspaces(workspaceIds)) }
    // A refresh or a change of workspace can remove a list while the sheet is open.
    val selected = views.intersect(choices.map { it.path }.toSet())
    val scope = workspaceIds?.intersect(workspaces.map { it.id }.toSet())
    val canSave = scope?.isEmpty() != true && selected.isNotEmpty()

    // Keep chips under the finger when a workspace change shortens the list.
    val density = LocalDensity.current
    var bodyHeight by remember { mutableStateOf(0.dp) }

    Sheet(
        onDismiss = onDismiss,
        header = {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                BasicText(
                    text = stringResource(R.string.widget_view_choose),
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                )
                Box(
                    Modifier
                        .alpha(if (canSave) 1f else 0.4f)
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(kit.color("accent"))
                        .clickable(
                            remember { MutableInteractionSource() },
                            kit.ripple,
                            enabled = canSave,
                            role = Role.Button,
                            onClick = { onSave(ViewWidgetConfig(scope, selected)) },
                        )
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    BasicText(stringResource(R.string.widget_view_save), style = kit.text(Tokens.Type.H3, "onAccent"))
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(min = bodyHeight, max = 520.dp)
                .onSizeChanged { bodyHeight = with(density) { it.height.toDp().coerceAtMost(520.dp) } }
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
        ) {
            BasicText(
                text = stringResource(R.string.widget_view_workspace),
                style = kit.text(Tokens.Type.META, "muted"),
                modifier = Modifier.padding(bottom = 8.dp),
            )
            Row(
                Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                ChoiceChip(
                    label = stringResource(R.string.widget_view_all_workspaces),
                    selected = workspaceIds == null,
                    onClick = { workspaceIds = null },
                )
                for (ws in workspaces) {
                    ChoiceChip(
                        label = ws.name ?: ws.id,
                        selected = ws.id in workspaceIds.orEmpty(),
                        onClick = { workspaceIds = workspaceIds.orEmpty().toggle(ws.id) },
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            BasicText(
                text = stringResource(R.string.widget_project_views),
                style = kit.text(Tokens.Type.META, "muted"),
                modifier = Modifier.padding(bottom = 8.dp),
            )
            val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(kit.color("raised"))
                    .border(1.dp, kit.color("borderSoft"), cardShape),
            ) {
                choices.forEachIndexed { index, choice ->
                    if (index > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    val project = choice.project
                    val name = project?.name ?: stringResource(choice.label)
                    val workspace = if (project != null && choices.any { it != choice && it.project?.name == name })
                        model?.workspaceName(project.workspaceId) else null
                    ViewChoiceRow(
                        label = if (workspace == null) name else "$name · $workspace",
                        icon = project?.let { if (it.id.startsWith(WidgetModel.VIEW_PREFIX)) Glyph.SUBTASKS else Glyph.FOLDER },
                        selected = choice.path in views,
                        onClick = { views = views.toggle(choice.path) },
                    )
                }
            }
        }
    }
}

private fun Set<String>.toggle(id: String): Set<String> = if (id in this) this - id else this + id

@Composable
private fun ChoiceChip(label: String, selected: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    val shape = CircleShape
    Box(
        Modifier
            .clip(shape)
            .background(kit.color(if (selected) "accentSoft" else "raised"))
            .border(1.dp, kit.color(if (selected) "accent" else "borderSoft"), shape)
            .toggleable(selected, remember { MutableInteractionSource() }, kit.ripple, role = Role.Checkbox) { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp),
    ) {
        BasicText(
            text = label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = kit.text(Tokens.Type.H3, if (selected) "accentSoftText" else "text"),
        )
    }
}

@Composable
private fun ViewChoiceRow(label: String, icon: Glyph?, selected: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .background(kit.color(if (selected) "selectedRow" else "raised"))
            .toggleable(selected, remember { MutableInteractionSource() }, kit.ripple, role = Role.Checkbox) { onClick() }
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            GlyphIcon(icon, kit.color(if (selected) "accentText" else "muted"), Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
        }
        BasicText(
            text = label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.BODY, if (selected) "accentText" else "textStrong"),
        )
        Spacer(Modifier.width(8.dp))
        val shape = RoundedCornerShape(Tokens.Radius.CHIP.dp)
        val mark = kit.color("onAccent")
        Canvas(
            Modifier
                .size(20.dp)
                .background(kit.color(if (selected) "accent" else "sunken"), shape)
                .border(1.5.dp, kit.color(if (selected) "accent" else "border"), shape),
        ) {
            if (selected) {
                val path = Path().apply {
                    moveTo(size.width * 0.22f, size.height * 0.52f)
                    lineTo(size.width * 0.42f, size.height * 0.72f)
                    lineTo(size.width * 0.78f, size.height * 0.30f)
                }
                drawPath(path, mark, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
}
