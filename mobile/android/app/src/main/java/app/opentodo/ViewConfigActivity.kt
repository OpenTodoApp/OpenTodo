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
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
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
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.DIALOG_DP
import app.opentodo.kit.DIALOG_FROM_DP
import app.opentodo.kit.Glyph
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens
import app.opentodo.surfaces.list.Chevron

/** The View widget's themed configuration sheet. Refreshes from the web app's widget publication. */
class ViewConfigActivity : ComponentActivity() {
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
                                changed = true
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
    var scopes by rememberSaveable { mutableStateOf(initial.scopes) }
    var expanded by rememberSaveable { mutableStateOf<String?>(null) }
    val draft = ViewWidgetConfig(scopes)
    val workspaces = remember(model) { model?.pickableWorkspaces().orEmpty() }
    val choices = remember(model) { ViewChoice.choices(model) }
    val groups = remember(choices) { choices.groupBy { it.project?.workspaceId } }
    val save = draft.forSave(choices, model)

    val wide = LocalConfiguration.current.screenWidthDp >= DIALOG_FROM_DP
    Sheet(
        onDismiss = onDismiss,
        dialogWidth = if (wide) DIALOG_DP else null,
        modifier = if (wide) Modifier.navigationBarsPadding().padding(bottom = 24.dp) else Modifier.statusBarsPadding().padding(top = 12.dp),
        header = {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                BasicText(
                    text = stringResource(R.string.widget_view_choose),
                    modifier = Modifier.weight(1f).semantics { heading() },
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                )
                Box(
                    Modifier
                        .alpha(if (save != null) 1f else 0.4f)
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(kit.color("accent"))
                        .clickable(
                            remember { MutableInteractionSource() },
                            kit.ripple,
                            enabled = save != null,
                            role = Role.Button,
                            onClick = { save?.let(onSave) },
                        )
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    BasicText(stringResource(R.string.widget_view_save), style = kit.text(Tokens.Type.H3, "onAccent"))
                }
            }
        },
    ) {
        LazyColumn(Modifier.fillMaxWidth().padding(horizontal = 16.dp)) {
            for ((owner, group) in groups) item(key = owner.orEmpty()) {
                val heading = model?.workspaceName(owner)
                if (heading != null) BasicText(
                    heading,
                    modifier = Modifier.padding(top = 18.dp, bottom = 8.dp).semantics { heading() },
                    style = kit.text(Tokens.Type.META, "muted"),
                )
                val shape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
                Column(Modifier.fillMaxWidth().clip(shape).background(kit.color("raised")).border(1.dp, kit.color("borderSoft"), shape)) {
                    group.forEachIndexed { index, choice ->
                        if (index > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                        val selected = choice.selected(draft, model)
                        val path = choice.path
                        val canScope = choice.project == null && workspaces.isNotEmpty()
                        val open = selected && canScope && expanded == path
                        val label = choice.project?.name ?: stringResource(choice.label)
                        val icon = when (path) {
                            "/today" -> Glyph.SUN
                            "/upcoming" -> Glyph.CALENDAR
                            "/inbox" -> Glyph.INBOX
                            else -> if (path.startsWith("/views/")) Glyph.SUBTASKS else Glyph.FOLDER
                        }
                        val ids = scopes[path]
                        ViewChoiceRow(label, icon, selected, onClick = {
                            scopes = draft.withView(choice, !selected).scopes
                            if (canScope) expanded = if (selected) null else path
                        }) {
                            if (selected && canScope) {
                                WorkspaceSummary(label, workspaces, ids, open) { expanded = if (open) null else path }
                            }
                        }
                        if (open) {
                            ViewChoiceRow(stringResource(R.string.widget_view_all_workspaces), null, ids == null, onClick = {
                                scopes = draft.toggleWorkspace(path, null).scopes
                            })
                            for (ws in workspaces) {
                                ViewChoiceRow(ws.name ?: continue, null, ws.id in ids.orEmpty(), onClick = {
                                    scopes = draft.toggleWorkspace(path, ws.id).scopes
                                })
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(18.dp)) }
        }
    }
}

@Composable
private fun RowScope.WorkspaceSummary(
    label: String,
    workspaces: List<WidgetModel.Workspace>,
    ids: Set<String>?,
    open: Boolean,
    onClick: () -> Unit,
) {
    val kit = Kit.current
    val names = workspaces.filter { it.id in ids.orEmpty() }.mapNotNull { it.name }
    val summary = when {
        ids == null -> stringResource(R.string.widget_view_all_workspaces)
        names.isEmpty() -> stringResource(R.string.widget_view_workspace)
        names.size > 2 -> "${names.first()} +${names.size - 1}"
        else -> names.joinToString(", ")
    }
    val description = stringResource(R.string.widget_view_workspace) + " · " + label + " · " + names.joinToString(", ").ifEmpty { summary }
    val color = if (ids != null && names.isEmpty()) "danger" else "accentText"
    Row(
        Modifier.weight(1.6f).heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description }
            .padding(start = 4.dp),
        horizontalArrangement = Arrangement.End,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            summary, Modifier.weight(1f, fill = false), style = kit.text(Tokens.Type.META, color).copy(textAlign = TextAlign.End),
            maxLines = 2, overflow = TextOverflow.Ellipsis,
        )
        Chevron(kit.color(color), Modifier.size(18.dp).rotate(if (open) -90f else 90f))
    }
}

@Composable
private fun ViewChoiceRow(
    label: String,
    icon: Glyph?,
    selected: Boolean,
    onClick: () -> Unit,
    trailing: @Composable RowScope.() -> Unit = {},
) {
    val kit = Kit.current
    Row(
        Modifier.fillMaxWidth()
            .background(kit.color(if (icon == null) "surface" else "raised"))
            .toggleable(selected, remember { MutableInteractionSource() }, kit.ripple, role = Role.Checkbox) { onClick() }
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .padding(start = if (icon == null) 44.dp else 14.dp, end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            GlyphIcon(icon, kit.color(if (selected) "accentText" else "muted"), Modifier.size(20.dp))
            Spacer(Modifier.width(10.dp))
        }
        BasicText(
            label,
            modifier = Modifier.weight(1f).padding(vertical = 10.dp),
            style = kit.text(Tokens.Type.BODY, "textStrong"),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        trailing()
        Spacer(Modifier.width(14.dp))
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
