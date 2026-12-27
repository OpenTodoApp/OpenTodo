package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens

/**
 * Widget appearance settings sheet (android-widget-theme): lets the user choose System, Always
 * light, or Always dark for a specific widget instance (`EXTRA_APPWIDGET_ID`) without loading the
 * main web view. Used as the optional reconfiguration screen (`reconfigurable|configuration_optional`
 * on Android 12+) for widgets without their own picker, and reachable from widget menus.
 */
class WidgetThemeActivity : ComponentActivity() {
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
        val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
        setResult(RESULT_OK, result)

        val manager = AppWidgetManager.getInstance(this)
        val info = if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) manager.getAppWidgetInfo(widgetId) else null
        if (info == null || info.provider.packageName != packageName) {
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })
        val title = info.loadLabel(packageManager)?.takeIf { it.isNotBlank() }
            ?: getString(R.string.widget_theme_title)

        setContentView(
            androidx.compose.ui.platform.ComposeView(this).apply {
                setContent {
                    var selected by remember { mutableStateOf(prefs.widgetTheme(widgetId)) }
                    var opacity by remember { mutableStateOf(prefs.widgetOpacity(widgetId).let { o -> WIDGET_OPACITIES.minByOrNull { kotlin.math.abs(it - o) } ?: 100 }) }
                    var showDone by remember { mutableStateOf(prefs.calendarCompleted(widgetId)) }
                    val calendar = info.provider.className == CalendarWidget::class.java.name
                    ProvideKit(theme) {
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
                                        text = title,
                                        modifier = Modifier.weight(1f),
                                        style = kit.text(Tokens.Type.TITLE, "textStrong"),
                                    )
                                }
                            },
                        ) {
                            Column(
                                Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp)
                                    .padding(bottom = 18.dp),
                            ) {
                                WidgetThemeSelector(
                                    selected = selected,
                                    onSelect = { next ->
                                        selected = next
                                        changed = true
                                        prefs.setWidgetTheme(widgetId, next)
                                        WidgetStore.redraw(this@WidgetThemeActivity)
                                        setResult(RESULT_OK, result)
                                    },
                                )
                                Spacer(Modifier.height(12.dp))
                                // calendar-widget-titles D4: how solid the background is; the text stays opaque.
                                WidgetSegmented(
                                    label = stringResource(R.string.widget_background_label),
                                    options = WIDGET_OPACITIES.map { it to "$it%" },
                                    selected = opacity,
                                    onSelect = { next ->
                                        opacity = next
                                        changed = true
                                        prefs.setWidgetOpacity(widgetId, next)
                                        WidgetStore.redraw(this@WidgetThemeActivity)
                                        setResult(RESULT_OK, result)
                                    },
                                )
                                if (calendar) {
                                    Spacer(Modifier.height(12.dp))
                                    WidgetSegmented(
                                        label = stringResource(R.string.widget_completed_label),
                                        options = listOf(false to stringResource(R.string.widget_completed_hide), true to stringResource(R.string.widget_completed_show)),
                                        selected = showDone,
                                        onSelect = { next ->
                                            showDone = next
                                            changed = true
                                            prefs.setCalendarCompleted(widgetId, next)
                                            WidgetStore.redraw(this@WidgetThemeActivity)
                                            setResult(RESULT_OK, result)
                                        },
                                    )
                                }
                                Spacer(Modifier.height(16.dp))
                                Box(
                                    Modifier
                                        .align(Alignment.End)
                                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                                        .background(accent)
                                        .clickable(
                                            interactionSource = remember { MutableInteractionSource() },
                                            indication = kit.ripple,
                                            role = Role.Button,
                                            onClick = { finish() },
                                        )
                                        .padding(horizontal = 18.dp, vertical = 9.dp),
                                ) {
                                    BasicText(
                                        text = stringResource(android.R.string.ok),
                                        style = kit.text(Tokens.Type.H3, "onAccent"),
                                    )
                                }
                            }
                        }
                    }
                }
            },
        )
    }

    companion object {
        fun intent(context: Context, widgetId: Int): Intent =
            Intent(context, WidgetThemeActivity::class.java)
                .setAction(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .setData(Uri.parse("opentodo-widget-theme:$widgetId"))

        fun pending(context: Context, widgetId: Int): PendingIntent = PendingIntent.getActivity(
            context,
            5500 + widgetId,
            intent(context, widgetId),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
