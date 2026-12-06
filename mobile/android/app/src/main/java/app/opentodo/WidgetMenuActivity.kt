package app.opentodo

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.text.format.DateFormat
import android.widget.Toast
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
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

/** Pure helpers for [WidgetMenuActivity], unit-tested on the JVM. */
object WidgetMenu {
    /** Validates a view/refresh path so only relative in-app paths are accepted. */
    fun safePath(path: String?, fallback: String = "/"): String =
        if (path != null && path.startsWith("/") && !path.startsWith("//")) path else fallback

    enum class Action { REFRESH, CONFIGURE, OPEN }

    /** Ordered list of actions shown in a list widget's overflow menu. */
    fun actions(hasConfigure: Boolean): List<Action> = buildList {
        add(Action.REFRESH)
        if (hasConfigure) add(Action.CONFIGURE)
        add(Action.OPEN)
    }
}

/**
 * Floating overflow menu for Android list widgets (android-widget-menu): opened by tapping the
 * upper-right `...` button on a list widget without launching [MainActivity] behind it. Offers
 * Refresh, Widget settings (when the widget has an `APPWIDGET_CONFIGURE` activity), and Open in
 * OpenTodo. Non-exported: only reachable via this app's own widget [PendingIntent].
 */
class WidgetMenuActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val widgetId = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        val title = intent?.getStringExtra(EXTRA_TITLE)?.takeIf { it.isNotBlank() }
            ?: getString(R.string.app_name)
        val openPath = WidgetMenu.safePath(intent?.getStringExtra(EXTRA_OPEN_PATH), "/today")
        val refreshPath = WidgetMenu.safePath(intent?.getStringExtra(EXTRA_REFRESH_PATH), "/")

        val manager = AppWidgetManager.getInstance(this)
        val info = if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) manager.getAppWidgetInfo(widgetId) else null
        val configureComponent: ComponentName? = info?.configure?.takeIf { it.packageName == packageName }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val model = WidgetModel.parse(prefs.widget)
        val updatedText = model?.let {
            getString(R.string.widget_updated, DateFormat.getTimeFormat(this).format(it.updatedAt))
        }
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        WidgetMenuSheet(
                            title = title,
                            subtitle = updatedText,
                            actions = WidgetMenu.actions(configureComponent != null),
                            onDismiss = { finish() },
                            onAction = { action ->
                                when (action) {
                                    WidgetMenu.Action.REFRESH -> {
                                        if (prefs.server != null) {
                                            HiddenRun.enqueueOnce(applicationContext, refreshPath)
                                            Toast.makeText(applicationContext, R.string.widget_menu_refreshing, Toast.LENGTH_SHORT).show()
                                        } else {
                                            startActivity(WidgetStore.openIntent(this@WidgetMenuActivity, openPath).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                        }
                                        finish()
                                    }
                                    WidgetMenu.Action.CONFIGURE -> {
                                        configureComponent?.let { cmp ->
                                            startActivity(
                                                Intent(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE)
                                                    .setComponent(cmp)
                                                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                                                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                            )
                                        }
                                        finish()
                                    }
                                    WidgetMenu.Action.OPEN -> {
                                        startActivity(
                                            WidgetStore.openIntent(this@WidgetMenuActivity, openPath)
                                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                                        )
                                        finish()
                                    }
                                }
                            },
                        )
                    }
                }
            },
        )
    }

    companion object {
        const val EXTRA_TITLE = "title"
        const val EXTRA_OPEN_PATH = "openPath"
        const val EXTRA_REFRESH_PATH = "refreshPath"

        fun pending(
            context: Context,
            widgetId: Int,
            title: String,
            openPath: String,
            refreshPath: String = "/",
        ): PendingIntent = PendingIntent.getActivity(
            context,
            5000 + widgetId,
            Intent(context, WidgetMenuActivity::class.java)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_OPEN_PATH, openPath)
                .putExtra(EXTRA_REFRESH_PATH, refreshPath)
                .setData(Uri.parse("opentodo-widget-menu:$widgetId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}

@Composable
private fun WidgetMenuSheet(
    title: String,
    subtitle: String?,
    actions: List<WidgetMenu.Action>,
    onDismiss: () -> Unit,
    onAction: (WidgetMenu.Action) -> Unit,
) {
    val kit = Kit.current
    val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    val iconColor = kit.color("text")
    Sheet(
        onDismiss = onDismiss,
        header = {
            Column(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 12.dp),
            ) {
                BasicText(
                    text = title,
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!subtitle.isNullOrEmpty()) {
                    Spacer(Modifier.height(2.dp))
                    BasicText(
                        text = subtitle,
                        style = kit.text(Tokens.Type.META, "muted"),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
        ) {
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(kit.color("raised"))
                    .border(1.dp, kit.color("borderSoft"), cardShape),
            ) {
                actions.forEachIndexed { idx, action ->
                    if (idx > 0) {
                        Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    }
                    val label = when (action) {
                        WidgetMenu.Action.REFRESH -> stringResource(R.string.widget_menu_refresh)
                        WidgetMenu.Action.CONFIGURE -> stringResource(R.string.widget_menu_configure)
                        WidgetMenu.Action.OPEN -> stringResource(R.string.widget_menu_open)
                    }
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
                            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = { onAction(action) })
                            .padding(horizontal = 14.dp, vertical = 13.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        MenuActionIcon(action, iconColor)
                        Spacer(Modifier.width(12.dp))
                        BasicText(
                            text = label,
                            style = kit.text(Tokens.Type.PROSE, "textStrong"),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun MenuActionIcon(action: WidgetMenu.Action, tint: Color) {
    Canvas(Modifier.size(18.dp)) {
        val stroke = Stroke(width = 1.8.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        val w = size.width
        val h = size.height
        when (action) {
            WidgetMenu.Action.REFRESH -> {
                val pad = w * 0.16f
                drawArc(
                    color = tint,
                    startAngle = -55f,
                    sweepAngle = 295f,
                    useCenter = false,
                    topLeft = Offset(pad, pad),
                    size = Size(w - pad * 2, h - pad * 2),
                    style = stroke,
                )
                val arrow = Path().apply {
                    moveTo(w * 0.72f, h * 0.12f)
                    lineTo(w * 0.84f, h * 0.30f)
                    lineTo(w * 0.62f, h * 0.32f)
                }
                drawPath(arrow, tint, style = stroke)
            }
            WidgetMenu.Action.CONFIGURE -> {
                // Two horizontal slider lines with knobs.
                val y1 = h * 0.32f
                val y2 = h * 0.68f
                drawLine(tint, Offset(w * 0.14f, y1), Offset(w * 0.46f, y1), stroke.width, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.72f, y1), Offset(w * 0.86f, y1), stroke.width, StrokeCap.Round)
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.59f, y1), style = stroke)
                drawLine(tint, Offset(w * 0.14f, y2), Offset(w * 0.28f, y2), stroke.width, StrokeCap.Round)
                drawLine(tint, Offset(w * 0.54f, y2), Offset(w * 0.86f, y2), stroke.width, StrokeCap.Round)
                drawCircle(tint, radius = w * 0.11f, center = Offset(w * 0.41f, y2), style = stroke)
            }
            WidgetMenu.Action.OPEN -> {
                val box = Path().apply {
                    moveTo(w * 0.48f, h * 0.20f)
                    lineTo(w * 0.20f, h * 0.20f)
                    lineTo(w * 0.20f, h * 0.80f)
                    lineTo(w * 0.80f, h * 0.80f)
                    lineTo(w * 0.80f, h * 0.52f)
                }
                drawPath(box, tint, style = stroke)
                drawLine(tint, Offset(w * 0.48f, h * 0.52f), Offset(w * 0.82f, h * 0.18f), stroke.width, StrokeCap.Round)
                val tip = Path().apply {
                    moveTo(w * 0.60f, h * 0.18f)
                    lineTo(w * 0.82f, h * 0.18f)
                    lineTo(w * 0.82f, h * 0.40f)
                }
                drawPath(tip, tint, style = stroke)
            }
        }
    }
}
