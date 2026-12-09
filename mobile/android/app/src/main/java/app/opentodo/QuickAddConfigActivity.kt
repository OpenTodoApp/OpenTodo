package app.opentodo

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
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
 * Configures a Quick add home-screen widget (APPWIDGET_CONFIGURE) or creates a
 * launcher-bindable Add task shortcut (ACTION_CREATE_SHORTCUT, e.g. for swipe-up gestures)
 * using OpenTodo's native kit [Sheet] and synced [KitTheme] (android-quick-add-presets D2, D3).
 */
class QuickAddConfigActivity : ComponentActivity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private var shortcutMode = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shortcutMode = intent?.action == Intent.ACTION_CREATE_SHORTCUT
        widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, widgetResult())

        val manager = AppWidgetManager.getInstance(this)
        if (!shortcutMode && manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, QuickAddWidget::class.java)) {
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val model = WidgetModel.parse(prefs.widget)
        val existing = if (!shortcutMode) QuickAddPreset.parse(prefs.widgetQuickAdd(widgetId)) else null
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        QuickAddConfigSheet(
                            model = model,
                            initial = existing,
                            onDismiss = { finish() },
                            onSave = { preset ->
                                if (shortcutMode) {
                                    // A launcher starts this result under its own UID. Keep its explicit entry point exported.
                                    val launch = WidgetStore.openIntent(this@QuickAddConfigActivity, preset.path())
                                        .setClass(this@QuickAddConfigActivity, MainActivity::class.java)
                                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                                    val title = preset.displayTitle(model, getString(R.string.widget_quick_add_label))
                                    @Suppress("DEPRECATION")
                                    val out = Intent()
                                        .putExtra(Intent.EXTRA_SHORTCUT_INTENT, launch)
                                        .putExtra(Intent.EXTRA_SHORTCUT_NAME, title)
                                        .putExtra(
                                            Intent.EXTRA_SHORTCUT_ICON_RESOURCE,
                                            Intent.ShortcutIconResource.fromContext(this@QuickAddConfigActivity, R.drawable.ic_shortcut_add),
                                        )
                                    setResult(RESULT_OK, out)
                                } else {
                                    prefs.setWidgetQuickAdd(widgetId, if (preset.isEmpty()) null else preset.toJson())
                                    QuickAddWidget.draw(this@QuickAddConfigActivity, manager, intArrayOf(widgetId))
                                    setResult(RESULT_OK, widgetResult())
                                }
                                finish()
                            },
                        )
                    }
                }
            },
        )
    }

    private fun widgetResult(): Intent = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
}

private enum class ConfigSubPage { MAIN, WORKSPACE, PROJECT, LABELS }

@Composable
private fun QuickAddConfigSheet(
    model: WidgetModel?,
    initial: QuickAddPreset?,
    onDismiss: () -> Unit,
    onSave: (QuickAddPreset) -> Unit,
) {
    val kit = Kit.current
    var subPage by remember { mutableStateOf(ConfigSubPage.MAIN) }
    var workspaceId by remember { mutableStateOf(initial?.workspaceId) }
    var projectId by remember { mutableStateOf(initial?.projectId) }
    val labelIds = remember { mutableStateListOf<String>().apply { initial?.labelIds?.let(::addAll) } }
    var priority by remember { mutableStateOf(initial?.priority) }
    var due by remember { mutableStateOf(initial?.due) }
    var text by remember { mutableStateOf(initial?.text ?: "") }
    var label by remember { mutableStateOf(initial?.label ?: "") }

    val workspaces = remember(model) { model?.pickableWorkspaces().orEmpty() }
    val projects = remember(model, workspaceId) { model?.pickableProjects(workspaceId).orEmpty() }
    val labels = remember(model, workspaceId) { model?.pickableLabels(workspaceId).orEmpty() }

    val currentWs = workspaces.firstOrNull { it.id == workspaceId }
    val currentProj = projects.firstOrNull { it.id == projectId }
    val selectedLabels = labels.filter { it.id in labelIds }

    val noticeText = when {
        model == null -> stringResource(R.string.widget_open_app)
        model.locked -> stringResource(R.string.quick_add_preset_unlock)
        else -> null
    }

    Sheet(
        onDismiss = onDismiss,
        header = {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (subPage != ConfigSubPage.MAIN) {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                role = Role.Button,
                                onClick = { subPage = ConfigSubPage.MAIN },
                            )
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                    ) {
                        BasicText(
                            text = "←",
                            style = kit.text(Tokens.Type.TITLE, "accentText"),
                        )
                    }
                    Spacer(Modifier.width(4.dp))
                }
                BasicText(
                    text = when (subPage) {
                        ConfigSubPage.MAIN -> stringResource(R.string.quick_add_preset_title)
                        ConfigSubPage.WORKSPACE -> stringResource(R.string.quick_add_preset_workspace)
                        ConfigSubPage.PROJECT -> stringResource(R.string.quick_add_preset_project)
                        ConfigSubPage.LABELS -> stringResource(R.string.quick_add_preset_labels)
                    },
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subPage == ConfigSubPage.MAIN) {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .background(kit.color("accent"))
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                role = Role.Button,
                                onClick = {
                                    onSave(
                                        QuickAddPreset(
                                            workspaceId = workspaceId,
                                            projectId = projectId,
                                            labelIds = labelIds.toList(),
                                            priority = priority,
                                            due = due,
                                            text = text.trim(),
                                            label = label.trim(),
                                        ),
                                    )
                                },
                            )
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        BasicText(
                            text = stringResource(R.string.quick_add_preset_save),
                            style = kit.text(Tokens.Type.H3, "onAccent"),
                        )
                    }
                } else {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                role = Role.Button,
                                onClick = { subPage = ConfigSubPage.MAIN },
                            )
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                    ) {
                        BasicText(
                            text = stringResource(android.R.string.ok),
                            style = kit.text(Tokens.Type.H3, "accentText"),
                        )
                    }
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
            when (subPage) {
                ConfigSubPage.MAIN -> {
                    if (noticeText != null) {
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .padding(bottom = 12.dp)
                                .clip(RoundedCornerShape(Tokens.Radius.CARD.dp))
                                .background(kit.color("sunken"))
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                        ) {
                            BasicText(noticeText, style = kit.text(Tokens.Type.META, "muted"))
                        }
                    }

                    // Always show Workspace, Project and Labels right at the top.
                    val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .clip(cardShape)
                            .background(kit.color("raised"))
                            .border(1.dp, kit.color("borderSoft"), cardShape),
                    ) {
                        PickerRow(
                            title = stringResource(R.string.quick_add_preset_workspace),
                            value = currentWs?.name ?: stringResource(R.string.quick_add_preset_current),
                            mutedValue = currentWs == null,
                            onClick = { subPage = ConfigSubPage.WORKSPACE },
                        )
                        Hairline()
                        PickerRow(
                            title = stringResource(R.string.quick_add_preset_project),
                            value = currentProj?.name?.let { "#$it" } ?: stringResource(R.string.quick_add_preset_none),
                            mutedValue = currentProj == null,
                            onClick = { subPage = ConfigSubPage.PROJECT },
                        )
                        Hairline()
                        PickerRow(
                            title = stringResource(R.string.quick_add_preset_labels),
                            value = if (selectedLabels.isEmpty()) stringResource(R.string.quick_add_preset_none)
                            else selectedLabels.joinToString(", ") { "@${it.name}" },
                            mutedValue = selectedLabels.isEmpty(),
                            onClick = { subPage = ConfigSubPage.LABELS },
                        )
                    }

                    Spacer(Modifier.height(14.dp))
                    SectionLabel(stringResource(R.string.quick_add_preset_priority))
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ChoiceChip(
                            label = stringResource(R.string.quick_add_preset_default),
                            selected = priority == null,
                            onClick = { priority = null },
                        )
                        for (p in 1..4) {
                            ChoiceChip(
                                label = "P$p",
                                selected = priority == p,
                                activeBg = kit.color("p${p}Soft"),
                                activeFg = kit.color("p$p"),
                                onClick = { priority = if (priority == p) null else p },
                            )
                        }
                    }

                    Spacer(Modifier.height(14.dp))
                    SectionLabel(stringResource(R.string.quick_add_preset_due))
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        ChoiceChip(
                            label = stringResource(R.string.quick_add_preset_none),
                            selected = due == null,
                            onClick = { due = null },
                        )
                        ChoiceChip(
                            label = stringResource(R.string.widget_today),
                            selected = due == QuickAddPreset.DUE_TODAY,
                            onClick = { due = if (due == QuickAddPreset.DUE_TODAY) null else QuickAddPreset.DUE_TODAY },
                        )
                        ChoiceChip(
                            label = stringResource(R.string.widget_tomorrow),
                            selected = due == QuickAddPreset.DUE_TOMORROW,
                            onClick = { due = if (due == QuickAddPreset.DUE_TOMORROW) null else QuickAddPreset.DUE_TOMORROW },
                        )
                    }

                    Spacer(Modifier.height(14.dp))
                    SectionLabel(stringResource(R.string.quick_add_preset_text))
                    KitInput(
                        value = text,
                        onValueChange = { text = it },
                        placeholder = stringResource(R.string.quick_add_preset_text),
                    )

                    Spacer(Modifier.height(12.dp))
                    SectionLabel(stringResource(R.string.quick_add_preset_label))
                    KitInput(
                        value = label,
                        onValueChange = { label = it },
                        placeholder = stringResource(R.string.widget_quick_add_label),
                    )
                }

                ConfigSubPage.WORKSPACE -> {
                    OptionCard {
                        SelectOptionRow(
                            label = stringResource(R.string.quick_add_preset_current),
                            selected = workspaceId == null,
                            onClick = {
                                workspaceId = null
                                subPage = ConfigSubPage.MAIN
                            },
                        )
                        for (ws in workspaces) {
                            Hairline()
                            SelectOptionRow(
                                label = ws.name ?: "",
                                selected = workspaceId == ws.id,
                                onClick = {
                                    if (workspaceId != ws.id) {
                                        workspaceId = ws.id
                                        val nextProjects = model?.pickableProjects(ws.id).orEmpty().map { it.id }.toSet()
                                        if (projectId != null && projectId !in nextProjects) projectId = null
                                        val nextLabels = model?.pickableLabels(ws.id).orEmpty().map { it.id }.toSet()
                                        labelIds.retainAll { it in nextLabels }
                                    }
                                    subPage = ConfigSubPage.MAIN
                                },
                            )
                        }
                    }
                    if (workspaces.isEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        BasicText(
                            text = noticeText ?: stringResource(R.string.widget_open_app),
                            style = kit.text(Tokens.Type.META, "muted"),
                        )
                    }
                }

                ConfigSubPage.PROJECT -> {
                    OptionCard {
                        SelectOptionRow(
                            label = stringResource(R.string.quick_add_preset_none),
                            selected = projectId == null,
                            onClick = {
                                projectId = null
                                subPage = ConfigSubPage.MAIN
                            },
                        )
                        for (p in projects) {
                            Hairline()
                            SelectOptionRow(
                                label = p.name ?: "",
                                selected = projectId == p.id,
                                onClick = {
                                    projectId = p.id
                                    subPage = ConfigSubPage.MAIN
                                },
                            )
                        }
                    }
                    if (projects.isEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        BasicText(
                            text = noticeText ?: stringResource(R.string.widget_open_app),
                            style = kit.text(Tokens.Type.META, "muted"),
                        )
                    }
                }

                ConfigSubPage.LABELS -> {
                    if (labels.isEmpty()) {
                        BasicText(
                            text = noticeText ?: stringResource(R.string.widget_open_app),
                            style = kit.text(Tokens.Type.META, "muted"),
                        )
                    } else {
                        OptionCard {
                            labels.forEachIndexed { idx, lbl ->
                                if (idx > 0) Hairline()
                                val checked = lbl.id in labelIds
                                SelectOptionRow(
                                    label = "@${lbl.name ?: ""}",
                                    selected = checked,
                                    onClick = {
                                        if (checked) labelIds.remove(lbl.id) else labelIds.add(lbl.id)
                                    },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SectionLabel(text: String) {
    val kit = Kit.current
    BasicText(
        text = text,
        modifier = Modifier.padding(bottom = 6.dp),
        style = kit.text(Tokens.Type.HINT, "muted"),
    )
}

@Composable
private fun Hairline() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Kit.current.color("borderSoft")),
    )
}

@Composable
private fun OptionCard(content: @Composable () -> Unit) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(kit.color("raised"))
            .border(1.dp, kit.color("borderSoft"), shape),
    ) {
        content()
    }
}

@Composable
private fun PickerRow(title: String, value: String, mutedValue: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = title,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.PROSE, "textStrong"),
        )
        Spacer(Modifier.width(12.dp))
        BasicText(
            text = value,
            style = kit.text(Tokens.Type.BODY, if (mutedValue) "muted" else "accentText"),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.width(6.dp))
        BasicText("›", style = kit.text(Tokens.Type.PROSE, "faint"))
    }
}

@Composable
private fun SelectOptionRow(label: String, selected: Boolean, onClick: () -> Unit) {
    val kit = Kit.current
    val accent = kit.color("accent")
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .background(if (selected) kit.color("selectedRow") else Color.Transparent)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = label,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.PROSE, if (selected) "textStrong" else "text"),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        if (selected) {
            Canvas(Modifier.size(18.dp)) {
                val p = androidx.compose.ui.graphics.Path().apply {
                    moveTo(size.width * 0.18f, size.height * 0.52f)
                    lineTo(size.width * 0.42f, size.height * 0.76f)
                    lineTo(size.width * 0.84f, size.height * 0.26f)
                }
                drawPath(p, accent, style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
}

@Composable
private fun ChoiceChip(
    label: String,
    selected: Boolean,
    activeBg: Color = Kit.current.color("accentSoft"),
    activeFg: Color = Kit.current.color("accentSoftText"),
    onClick: () -> Unit,
) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.CHIP.dp)
    val bg = if (selected) activeBg else kit.color("sunken")
    val border = if (selected) activeFg.copy(alpha = 0.35f) else kit.color("borderSoft")
    val textStyle = kit.text(Tokens.Type.BODY, "text").copy(color = if (selected) activeFg else kit.color("muted"))
    Box(
        Modifier
            .clip(shape)
            .background(bg)
            .border(1.dp, border, shape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        BasicText(label, style = textStyle)
    }
}

@Composable
private fun KitInput(value: String, onValueChange: (String) -> Unit, placeholder: String) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.CONTROL.dp)
    Box(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .clip(shape)
            .background(kit.color("sunken"))
            .border(1.dp, kit.color("borderSoft"), shape)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        contentAlignment = Alignment.CenterStart,
    ) {
        if (value.isEmpty()) {
            BasicText(placeholder, style = kit.text(Tokens.Type.PROSE, "faint"))
        }
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            textStyle = kit.text(Tokens.Type.PROSE, "textStrong"),
            cursorBrush = SolidColor(kit.color("accent")),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
