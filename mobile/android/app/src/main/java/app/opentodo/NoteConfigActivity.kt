package app.opentodo

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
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
 * Configures a New note home-screen widget (android-note-widget D1) in the Quick add widget's
 * settings format: the template the note starts from — Blank note, one of the user's templates
 * or a built-in one, as the web app published them — and the widget's own theme.
 */
class NoteConfigActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, widgetResult(widgetId))

        val manager = AppWidgetManager.getInstance(this)
        if (manager.getAppWidgetInfo(widgetId)?.provider != ComponentName(this, NoteWidget::class.java)) {
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val model = WidgetModel.parse(prefs.widget)
        val existingTemplate = prefs.widgetNoteTemplate(widgetId)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        var selectedTheme by remember { mutableStateOf(prefs.widgetTheme(widgetId)) }
                        NoteConfigSheet(
                            model = model,
                            initialTemplate = existingTemplate,
                            widgetTheme = selectedTheme,
                            onTheme = { selectedTheme = it },
                            onDismiss = { finish() },
                            onSave = { templateId ->
                                prefs.setWidgetTheme(widgetId, selectedTheme)
                                prefs.setWidgetNoteTemplate(widgetId, templateId)
                                NoteWidget.draw(this@NoteConfigActivity, manager, intArrayOf(widgetId))
                                setResult(RESULT_OK, widgetResult(widgetId))
                                finish()
                            },
                        )
                    }
                }
            },
        )
    }

    private fun widgetResult(widgetId: Int): Intent = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
}

private enum class NoteConfigSubPage { MAIN, TEMPLATE }

@Composable
private fun NoteConfigSheet(
    model: WidgetModel?,
    initialTemplate: String?,
    widgetTheme: WidgetTheme,
    onTheme: (WidgetTheme) -> Unit,
    onDismiss: () -> Unit,
    onSave: (String?) -> Unit,
) {
    val kit = Kit.current
    var subPage by remember { mutableStateOf(NoteConfigSubPage.MAIN) }
    var templateId by remember { mutableStateOf(initialTemplate) }
    val templates = remember(model) { model?.pickableNoteTemplates().orEmpty() }
    val currentTitle = model?.noteTemplate(templateId)?.title
    val noticeText = when {
        model == null -> stringResource(R.string.widget_open_app)
        model.locked -> stringResource(R.string.note_widget_unlock)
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
                if (subPage != NoteConfigSubPage.MAIN) {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                role = Role.Button,
                                onClick = { subPage = NoteConfigSubPage.MAIN },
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
                        NoteConfigSubPage.MAIN -> stringResource(R.string.widget_note_label)
                        NoteConfigSubPage.TEMPLATE -> stringResource(R.string.note_widget_template)
                    },
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subPage == NoteConfigSubPage.MAIN) {
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .background(kit.color("accent"))
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                role = Role.Button,
                                onClick = { onSave(templateId) },
                            )
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        BasicText(
                            text = stringResource(R.string.note_widget_save),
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
                                onClick = { subPage = NoteConfigSubPage.MAIN },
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
                NoteConfigSubPage.MAIN -> {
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
                    OptionCard {
                        PickerRow(
                            title = stringResource(R.string.note_widget_template),
                            value = currentTitle ?: stringResource(R.string.note_widget_blank),
                            mutedValue = currentTitle == null,
                            onClick = { subPage = NoteConfigSubPage.TEMPLATE },
                        )
                    }
                    Spacer(Modifier.height(14.dp))
                    WidgetThemeSelector(selected = widgetTheme, onSelect = onTheme)
                }

                NoteConfigSubPage.TEMPLATE -> {
                    OptionCard {
                        SelectOptionRow(
                            label = stringResource(R.string.note_widget_blank),
                            selected = templateId == null,
                            onClick = {
                                templateId = null
                                subPage = NoteConfigSubPage.MAIN
                            },
                        )
                        for (t in templates) {
                            Hairline()
                            SelectOptionRow(
                                label = t.title ?: "",
                                selected = templateId == t.id,
                                onClick = {
                                    templateId = t.id
                                    subPage = NoteConfigSubPage.MAIN
                                },
                            )
                        }
                    }
                    if (templates.isEmpty()) {
                        Spacer(Modifier.height(10.dp))
                        BasicText(
                            text = noticeText ?: stringResource(R.string.widget_open_app),
                            style = kit.text(Tokens.Type.META, "muted"),
                        )
                    }
                }
            }
        }
    }
}
