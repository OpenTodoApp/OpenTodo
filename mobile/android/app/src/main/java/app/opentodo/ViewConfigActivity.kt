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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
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
 * Configuration sheet for [ViewWidget] (android-view-widget D3): rendered with OpenTodo's Compose
 * Native Kit [Sheet] and synced [KitTheme]. Lets the user choose BOTH the Workspace ("All
 * workspaces" or a specific workspace) and the View (Today, Upcoming, Inbox, or a Project).
 * Live-refreshes via [HiddenRun] if workspace/project metadata is not cached yet.
 */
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
private fun ViewConfigSheet(
    initial: ViewWidgetConfig,
    model: WidgetModel?,
    onDismiss: () -> Unit,
    onSave: (ViewWidgetConfig) -> Unit,
) {
    val kit = Kit.current
    var workspaceId by remember { mutableStateOf(initial.workspaceId) }
    var view by remember { mutableStateOf(initial.view) }
    var projectId by remember { mutableStateOf(initial.projectId) }

    val workspaces = remember(model) { model?.pickableWorkspaces().orEmpty() }
    val projects = remember(model, workspaceId) { model?.pickableProjects(workspaceId).orEmpty() }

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
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(kit.color("accent"))
                        .clickable(
                            remember { MutableInteractionSource() },
                            kit.ripple,
                            role = Role.Button,
                            onClick = {
                                val resolvedView = if (view == ViewWidgetConfig.Kind.PROJECT && projectId == null) ViewWidgetConfig.Kind.TODAY else view
                                onSave(ViewWidgetConfig(workspaceId, resolvedView, if (resolvedView == ViewWidgetConfig.Kind.PROJECT) projectId else null))
                            },
                        )
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    BasicText(stringResource(android.R.string.ok), style = kit.text(Tokens.Type.H3, "onAccent"))
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(max = 520.dp)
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
                    label = stringResource(if (view == ViewWidgetConfig.Kind.INBOX) R.string.widget_view_current else R.string.widget_view_all_workspaces),
                    selected = workspaceId == null,
                    onClick = { workspaceId = null },
                )
                for (ws in workspaces) {
                    ChoiceChip(
                        label = ws.name ?: ws.id,
                        selected = workspaceId == ws.id,
                        onClick = {
                            workspaceId = ws.id
                            if (view == ViewWidgetConfig.Kind.PROJECT && projectId != null) {
                                val stillValid = model?.pickableProjects(ws.id)?.any { it.id == projectId } == true
                                if (!stillValid) {
                                    view = ViewWidgetConfig.Kind.TODAY
                                    projectId = null
                                }
                            }
                        },
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
            BasicText(
                text = stringResource(R.string.widget_view_section),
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
                val standard = listOf(
                    ViewWidgetConfig.Kind.TODAY to stringResource(R.string.widget_today),
                    ViewWidgetConfig.Kind.UPCOMING to stringResource(R.string.widget_upcoming),
                    ViewWidgetConfig.Kind.INBOX to stringResource(R.string.widget_inbox),
                )
                standard.forEachIndexed { idx, (kind, label) ->
                    ViewChoiceRow(
                        label = label,
                        selected = view == kind,
                        onClick = { view = kind; projectId = null },
                    )
                    if (idx < standard.lastIndex || projects.isNotEmpty()) {
                        Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    }
                }
                projects.forEachIndexed { idx, proj ->
                    ViewChoiceRow(
                        label = proj.name ?: "",
                        selected = view == ViewWidgetConfig.Kind.PROJECT && projectId == proj.id,
                        onClick = { view = ViewWidgetConfig.Kind.PROJECT; projectId = proj.id },
                    )
                    if (idx < projects.lastIndex) {
                        Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    }
                }
            }
        }
    }
}

@Composable
private fun ChoiceChip(label: String, selected: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    val shape = CircleShape
    Box(
        Modifier
            .clip(shape)
            .background(kit.color(if (selected) "accentSoft" else "raised"))
            .border(1.dp, kit.color(if (selected) "accent" else "borderSoft"), shape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.RadioButton, onClick = onClick)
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
private fun ViewChoiceRow(label: String, selected: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .background(kit.color(if (selected) "selectedRow" else "raised"))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.BODY, if (selected) "accentText" else "textStrong"),
        )
        Spacer(Modifier.width(8.dp))
        Box(
            Modifier
                .size(18.dp)
                .clip(CircleShape)
                .background(if (selected) kit.color("accent") else kit.color("sunken"))
                .border(1.5.dp, kit.color(if (selected) "accent" else "border"), CircleShape),
        )
    }
}
