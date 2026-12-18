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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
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
 * The single-Habit widget's picker (android-habit-widget D2): draws with OpenTodo's native kit
 * [Sheet] and synced [KitTheme]. Used both when placing the widget (`APPWIDGET_CONFIGURE`) and
 * when reconfiguring it afterwards from the launcher. Exported as a configuration activity must
 * be, it acts only for a widget id that belongs to [HabitWidget].
 */
class HabitPickActivity : ComponentActivity() {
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

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val chosen = prefs.widgetHabit(widgetId)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        val initialModel = HabitModel.parse(prefs.widget)
        if (initialModel == null && prefs.server != null) {
            // Ask the web engine for a fresh publication.
            HiddenRun.enqueueOnce(this, "/habits")
        }
        // If nothing is pickable yet, allow placing the widget so it fills once data arrives.
        if (initialModel?.pickable().orEmpty().isEmpty()) {
            setResult(RESULT_OK, result())
            HabitWidget.draw(this, manager, intArrayOf(widgetId))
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
                    val model = remember(rawWidget) { HabitModel.parse(rawWidget) }
                    val habits = remember(model) { model?.pickable().orEmpty() }
                    var showTiny by remember { mutableStateOf(prefs.widgetHabitTiny(widgetId)) }
                    val emptyMessage = when {
                        model?.locked == true -> getString(R.string.widget_habit_unlock)
                        model != null -> getString(R.string.widget_habit_none)
                        rawWidget != null -> getString(R.string.widget_habit_server_update)
                        else -> getString(R.string.widget_open_app)
                    }
                    ProvideKit(theme) {
                        HabitPickSheet(
                            habits = habits,
                            chosenId = chosen,
                            showTiny = showTiny,
                            onToggleTiny = { next ->
                                showTiny = next
                                if (chosen != null) {
                                    prefs.setWidgetHabitTiny(widgetId, next)
                                    HabitWidget.draw(this@HabitPickActivity, manager, intArrayOf(widgetId))
                                    setResult(RESULT_OK, result())
                                }
                            },
                            emptyMessage = emptyMessage,
                            onDismiss = { finish() },
                            onPick = { habit ->
                                prefs.setWidgetHabit(widgetId, habit.id)
                                prefs.setWidgetHabitTiny(widgetId, showTiny)
                                HabitWidget.draw(this@HabitPickActivity, manager, intArrayOf(widgetId))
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
            context, 180,
            Intent(context, HabitPickActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .setData(Uri.parse("opentodo-widget-habit-pick:$widgetId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}

@Composable
private fun HabitPickSheet(
    habits: List<HabitModel.Habit>,
    chosenId: String?,
    showTiny: Boolean,
    onToggleTiny: (Boolean) -> Unit,
    emptyMessage: String,
    onDismiss: () -> Unit,
    onPick: (HabitModel.Habit) -> Unit,
) {
    val kit = Kit.current
    val accent = kit.color("accent")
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
                    text = stringResource(R.string.widget_habit_pick),
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                )
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(max = 480.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
        ) {
            if (habits.isEmpty()) {
                val boxShape = RoundedCornerShape(Tokens.Radius.CARD.dp)
                Box(
                    Modifier
                        .fillMaxWidth()
                        .clip(boxShape)
                        .background(kit.color("sunken"))
                        .padding(14.dp),
                ) {
                    BasicText(emptyMessage, style = kit.text(Tokens.Type.PROSE, "muted"))
                }
                Spacer(Modifier.height(14.dp))
                Box(
                    Modifier
                        .align(Alignment.End)
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(accent)
                        .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onDismiss)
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
                    habits.forEachIndexed { idx, habit ->
                        if (idx > 0) {
                            Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                        }
                        val selected = habit.id == chosenId
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .heightIn(min = Tokens.Size.PHONE_ROW.dp)
                                .background(if (selected) kit.color("selectedRow") else Color.Transparent)
                                .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = { onPick(habit) })
                                .padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(Modifier.weight(1f)) {
                                BasicText(
                                    text = habit.title ?: "",
                                    style = kit.text(Tokens.Type.PROSE, "textStrong"),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                BasicText(
                                    text = stringResource(R.string.widget_habit_streak, habit.streak),
                                    style = kit.text(Tokens.Type.META, "muted"),
                                )
                            }
                            if (selected) {
                                Spacer(Modifier.width(12.dp))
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
                }
                Spacer(Modifier.height(14.dp))
                Row(
                    Modifier
                        .fillMaxWidth()
                        .clip(cardShape)
                        .background(kit.color("raised"))
                        .border(1.dp, kit.color("borderSoft"), cardShape)
                        .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Switch, onClick = { onToggleTiny(!showTiny) })
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        BasicText(
                            text = stringResource(R.string.widget_habit_show_tiny),
                            style = kit.text(Tokens.Type.PROSE, "textStrong"),
                        )
                        BasicText(
                            text = stringResource(R.string.widget_habit_show_tiny_desc),
                            style = kit.text(Tokens.Type.META, "muted"),
                        )
                    }
                    Spacer(Modifier.width(12.dp))
                    Box(
                        Modifier
                            .size(width = 44.dp, height = 26.dp)
                            .clip(CircleShape)
                            .background(if (showTiny) accent else kit.color("sunken"))
                            .border(1.dp, if (showTiny) accent else kit.color("border"), CircleShape)
                            .padding(3.dp),
                        contentAlignment = if (showTiny) Alignment.CenterEnd else Alignment.CenterStart,
                    ) {
                        Box(
                            Modifier
                                .size(20.dp)
                                .clip(CircleShape)
                                .background(if (showTiny) kit.color("onAccent") else kit.color("muted")),
                        )
                    }
                }
            }
        }
    }
}

/** Pure helper for unit tests. */
object HabitPick {
    fun checked(habits: List<HabitModel.Habit>, chosen: String?): Int = habits.indexOfFirst { it.id == chosen }
}
