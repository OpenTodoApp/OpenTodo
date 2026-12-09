package app.opentodo.wear

import android.content.Context
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.protolayout.material3.ButtonColors
import androidx.wear.protolayout.material3.ButtonDefaults
import androidx.wear.protolayout.material3.ColorScheme
import androidx.wear.protolayout.material3.Typography
import androidx.wear.protolayout.material3.materialScope
import androidx.wear.protolayout.material3.primaryLayout
import androidx.wear.protolayout.material3.text as m3Text
import androidx.wear.protolayout.material3.textEdgeButton
import androidx.wear.protolayout.modifiers.clickable
import androidx.wear.protolayout.types.argb as m3Color
import androidx.wear.protolayout.types.layoutString
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import androidx.concurrent.futures.CallbackToFutureAdapter
import com.google.common.util.concurrent.ListenableFuture

/**
 * Shared Material 3 Expressive Wear OS Tile renderer (`protolayout-material3`):
 * uses `primaryLayout` with a bezel-hugging `textEdgeButton` along the bottom curve of the round
 * watch display, tonal task/habit cards, and interactive check-in on the Habits tile.
 */
internal object ExpressiveTiles {
    private const val RESOURCES_VERSION = "2"
    private const val ACTION_TOGGLE_HABIT_PREFIX = "toggle-habit:"

    private val WearM3Colors = ColorScheme(
        primary = 0xFF93B8FF.toInt().m3Color,
        primaryDim = 0xFF6A9BFF.toInt().m3Color,
        primaryContainer = 0xFF1D3F8A.toInt().m3Color,
        onPrimary = 0xFF072152.toInt().m3Color,
        onPrimaryContainer = 0xFFDCE6FF.toInt().m3Color,
        secondary = 0xFFB5C7EE.toInt().m3Color,
        secondaryDim = 0xFF97ACDA.toInt().m3Color,
        secondaryContainer = 0xFF242F45.toInt().m3Color,
        onSecondary = 0xFF1C2942.toInt().m3Color,
        onSecondaryContainer = 0xFFDCE5FA.toInt().m3Color,
        tertiary = 0xFF8BD8C5.toInt().m3Color,
        tertiaryDim = 0xFF6BC2AD.toInt().m3Color,
        tertiaryContainer = 0xFF15473C.toInt().m3Color,
        onTertiary = 0xFF05332A.toInt().m3Color,
        onTertiaryContainer = 0xFFC2F5E8.toInt().m3Color,
        surfaceContainerLow = 0xFF12151C.toInt().m3Color,
        surfaceContainer = 0xFF1A1F29.toInt().m3Color,
        surfaceContainerHigh = 0xFF242B38.toInt().m3Color,
        onSurface = 0xFFF1F4FA.toInt().m3Color,
        onSurfaceVariant = 0xFFA0AAC0.toInt().m3Color,
        outline = 0xFF566075.toInt().m3Color,
        outlineVariant = 0xFF2D3545.toInt().m3Color,
        background = 0xFF000000.toInt().m3Color,
        onBackground = 0xFFF1F4FA.toInt().m3Color,
        error = 0xFFFFB4AB.toInt().m3Color,
        errorDim = 0xFFFF897D.toInt().m3Color,
        errorContainer = 0xFF5B1B1D.toInt().m3Color,
        onError = 0xFF540008.toInt().m3Color,
        onErrorContainer = 0xFFFFDAD6.toInt().m3Color,
    )

    private fun <T> tileFuture(value: T): ListenableFuture<T> =
        CallbackToFutureAdapter.getFuture { completer ->
            completer.set(value)
            "OpenTodo tile"
        }

    fun resources(): ListenableFuture<ResourceBuilders.Resources> =
        tileFuture(ResourceBuilders.Resources.Builder().setVersion(RESOURCES_VERSION).build())

    fun handleInteraction(context: Context, requestParams: RequestBuilders.TileRequest) {
        val lastClick = requestParams.currentState.lastClickableId
        if (lastClick.startsWith(ACTION_TOGGLE_HABIT_PREFIX)) {
            val habitId = lastClick.removePrefix(ACTION_TOGGLE_HABIT_PREFIX)
            val snap = WearStore.snapshot(context) ?: return
            val habit = snap.effectiveHabits(WearStore.pendingHabits(context)).firstOrNull { it.id == habitId } ?: return
            if (snap.canCheckHabits) {
                WatchMessenger.sendHabitToggle(context, habit.id, !habit.checked)
            }
        }
    }

    fun buildTargetTile(
        context: Context,
        requestParams: RequestBuilders.TileRequest,
        target: WearSnapshot.ViewTarget,
    ): ListenableFuture<TileBuilders.Tile> {
        handleInteraction(context, requestParams)
        val snapshot = WearStore.snapshot(context)
        val pendingTasks = WearStore.pendingTasks(context)
        val pendingHabits = WearStore.pendingHabits(context)
        val resolved = snapshot?.resolveTarget(target, pendingTasks, pendingHabits)

        val headerTitle = when (target.kind) {
            WearSnapshot.ViewTarget.KIND_TODAY -> context.getString(R.string.wear_today)
            WearSnapshot.ViewTarget.KIND_HABITS -> context.getString(R.string.wear_habits)
            WearSnapshot.ViewTarget.KIND_INBOX -> context.getString(R.string.wear_inbox)
            WearSnapshot.ViewTarget.KIND_UPCOMING -> context.getString(R.string.wear_upcoming)
            else -> resolved?.title ?: target.name.ifEmpty { context.getString(R.string.wear_views) }
        }
        val countBadge = when {
            snapshot == null -> "–"
            resolved?.isHabits == true -> "${resolved.count}/${resolved.habits.size}"
            else -> (resolved?.count ?: 0).toString()
        }
        val isHabits = target.kind == WearSnapshot.ViewTarget.KIND_HABITS
        val badgeBg = if (isHabits) 0xFF15473C.toInt() else 0xFF1D3F8A.toInt()
        val badgeFg = if (isHabits) 0xFFC2F5E8.toInt() else 0xFFDCE6FF.toInt()

        val openApp = launchAction(context, voiceAdd = false, targetKey = target.key)
        val openAdd = launchAction(context, voiceAdd = true, targetKey = target.key)

        val root = materialScope(
            context = context,
            deviceConfiguration = requestParams.deviceConfiguration,
            defaultColorScheme = WearM3Colors,
        ) {
            primaryLayout(
                titleSlot = {
                    LayoutElementBuilders.Row.Builder()
                        .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
                        .setModifiers(
                            ModifiersBuilders.Modifiers.Builder()
                                .setClickable(legacyClickable("open-header", openApp))
                                .build(),
                        )
                        .addContent(rawText(headerTitle, 14f, 0xFFF1F4FA.toInt(), bold = true))
                        .addContent(spacer(6f))
                        .addContent(
                            LayoutElementBuilders.Box.Builder()
                                .setModifiers(
                                    ModifiersBuilders.Modifiers.Builder()
                                        .setBackground(
                                            ModifiersBuilders.Background.Builder()
                                                .setColor(argb(badgeBg))
                                                .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(10f)).build())
                                                .build(),
                                        )
                                        .setPadding(
                                            ModifiersBuilders.Padding.Builder()
                                                .setStart(dp(7f))
                                                .setEnd(dp(7f))
                                                .setTop(dp(1f))
                                                .setBottom(dp(1f))
                                                .build(),
                                        )
                                        .build(),
                                )
                                .addContent(rawText(countBadge, 11f, badgeFg, bold = true))
                                .build(),
                        )
                        .build()
                },
                mainSlot = {
                    val col = LayoutElementBuilders.Column.Builder()
                        .setWidth(expand())
                        .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)

                    if (isHabits) {
                        val habits = resolved?.habits.orEmpty().take(3)
                        if (habits.isEmpty()) {
                            col.addContent(emptyBox(context, snapshot, isHabits = true))
                        } else {
                            for ((idx, h) in habits.withIndex()) {
                                val cardBg = if (h.checked) 0xFF15473C.toInt() else 0xFF1A1F29.toInt()
                                val dotColor = if (h.checked) 0xFF8BD8C5.toInt() else 0xFF566075.toInt()
                                val textColor = if (h.checked) 0xFFC2F5E8.toInt() else 0xFFF1F4FA.toInt()
                                val clickAction = if (snapshot?.canCheckHabits == true) {
                                    ActionBuilders.LoadAction.Builder().build()
                                } else {
                                    openApp
                                }
                                col.addContent(
                                    LayoutElementBuilders.Row.Builder()
                                        .setWidth(expand())
                                        .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
                                        .setModifiers(
                                            ModifiersBuilders.Modifiers.Builder()
                                                .setBackground(
                                                    ModifiersBuilders.Background.Builder()
                                                        .setColor(argb(cardBg))
                                                        .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(14f)).build())
                                                        .build(),
                                                )
                                                .setPadding(
                                                    ModifiersBuilders.Padding.Builder()
                                                        .setStart(dp(10f))
                                                        .setEnd(dp(10f))
                                                        .setTop(dp(5f))
                                                        .setBottom(dp(5f))
                                                        .build(),
                                                )
                                                .setClickable(legacyClickable("$ACTION_TOGGLE_HABIT_PREFIX${h.id}", clickAction))
                                                .build(),
                                        )
                                        .addContent(dot(dotColor))
                                        .addContent(spacer(8f))
                                        .addContent(
                                            rawText(
                                                h.title ?: context.getString(R.string.wear_untitled),
                                                12f,
                                                textColor,
                                                bold = h.checked,
                                            ),
                                        )
                                        .build(),
                                )
                                if (idx < habits.lastIndex) col.addContent(vSpacer(4f))
                            }
                        }
                    } else {
                        val tasks = resolved?.tasks.orEmpty().take(3)
                        if (tasks.isEmpty()) {
                            col.addContent(emptyBox(context, snapshot, isHabits = false))
                        } else {
                            for ((idx, task) in tasks.withIndex()) {
                                val dotColor = when (task.priority) {
                                    1 -> 0xFFFF7B7B.toInt()
                                    2 -> 0xFFFFA552.toInt()
                                    3 -> 0xFF79AEFF.toInt()
                                    else -> 0xFF8792A8.toInt()
                                }
                                val cardBg = if (task.overdue) 0xFF28171B.toInt() else 0xFF1A1F29.toInt()
                                col.addContent(
                                    LayoutElementBuilders.Row.Builder()
                                        .setWidth(expand())
                                        .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
                                        .setModifiers(
                                            ModifiersBuilders.Modifiers.Builder()
                                                .setBackground(
                                                    ModifiersBuilders.Background.Builder()
                                                        .setColor(argb(cardBg))
                                                        .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(14f)).build())
                                                        .build(),
                                                )
                                                .setPadding(
                                                    ModifiersBuilders.Padding.Builder()
                                                        .setStart(dp(10f))
                                                        .setEnd(dp(10f))
                                                        .setTop(dp(5f))
                                                        .setBottom(dp(5f))
                                                        .build(),
                                                )
                                                .setClickable(legacyClickable("task-${task.id}", openApp))
                                                .build(),
                                        )
                                        .addContent(dot(dotColor))
                                        .addContent(spacer(8f))
                                        .addContent(rawText(task.title ?: context.getString(R.string.wear_untitled), 12f, 0xFFF1F4FA.toInt()))
                                        .build(),
                                )
                                if (idx < tasks.lastIndex) col.addContent(vSpacer(4f))
                            }
                        }
                    }
                    col.build()
                },
                bottomSlot = {
                    val edgeLabel = if (isHabits) context.getString(R.string.wear_open) else "+ " + context.getString(R.string.wear_add_task)
                    val edgeAction = if (isHabits) openApp else openAdd
                    val edgeColors = if (isHabits) {
                        ButtonColors(
                            containerColor = WearM3Colors.tertiary,
                            labelColor = WearM3Colors.onTertiary,
                        )
                    } else {
                        ButtonColors(
                            containerColor = WearM3Colors.primary,
                            labelColor = WearM3Colors.onPrimary,
                        )
                    }
                    textEdgeButton(
                        onClick = clickable(action = edgeAction, id = "edge-cta"),
                        colors = edgeColors,
                        labelContent = {
                            m3Text(
                                text = edgeLabel.layoutString,
                                typography = Typography.LABEL_MEDIUM,
                                color = if (isHabits) WearM3Colors.onTertiary else WearM3Colors.onPrimary,
                            )
                        },
                    )
                },
            )
        }

        val tile = TileBuilders.Tile.Builder()
            .setResourcesVersion(RESOURCES_VERSION)
            .setFreshnessIntervalMillis(30 * 60_000L)
            .setTileTimeline(
                TimelineBuilders.Timeline.Builder()
                    .addTimelineEntry(
                        TimelineBuilders.TimelineEntry.Builder()
                            .setLayout(LayoutElementBuilders.Layout.Builder().setRoot(root).build())
                            .build(),
                    )
                    .build(),
            )
            .build()

        return tileFuture(tile)
    }

    private fun emptyBox(context: Context, snapshot: WearSnapshot?, isHabits: Boolean): LayoutElementBuilders.Box {
        val msg = when {
            snapshot == null -> context.getString(R.string.wear_open_phone)
            snapshot.locked -> context.getString(R.string.wear_locked)
            isHabits -> context.getString(R.string.wear_habits_empty)
            else -> context.getString(R.string.wear_empty)
        }
        return LayoutElementBuilders.Box.Builder()
            .setWidth(expand())
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setPadding(ModifiersBuilders.Padding.Builder().setTop(dp(8f)).setBottom(dp(8f)).build())
                    .build(),
            )
            .addContent(rawText(msg, 12f, 0xFFA0AAC0.toInt(), maxLines = 2))
            .build()
    }

    private fun dot(color: Int): LayoutElementBuilders.Box =
        LayoutElementBuilders.Box.Builder()
            .setWidth(dp(8f))
            .setHeight(dp(8f))
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setBackground(
                        ModifiersBuilders.Background.Builder()
                            .setColor(argb(color))
                            .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(4f)).build())
                            .build(),
                    )
                    .build(),
            )
            .build()

    private fun launchAction(context: Context, voiceAdd: Boolean, targetKey: String): ActionBuilders.LaunchAction {
        val activity = ActionBuilders.AndroidActivity.Builder()
            .setPackageName(context.packageName)
            .setClassName(MainActivity::class.java.name)
            .addKeyToExtraMapping(
                MainActivity.EXTRA_TARGET_KEY,
                ActionBuilders.AndroidStringExtra.Builder().setValue(targetKey).build(),
            )
            .apply {
                if (voiceAdd) {
                    addKeyToExtraMapping(
                        MainActivity.EXTRA_START_VOICE_ADD,
                        ActionBuilders.AndroidBooleanExtra.Builder().setValue(true).build(),
                    )
                }
            }
            .build()
        return ActionBuilders.LaunchAction.Builder().setAndroidActivity(activity).build()
    }

    private fun legacyClickable(id: String, action: ActionBuilders.Action): ModifiersBuilders.Clickable =
        ModifiersBuilders.Clickable.Builder().setId(id).setOnClick(action).build()

    private fun rawText(value: String, sizeSp: Float, color: Int, bold: Boolean = false, maxLines: Int = 1): LayoutElementBuilders.Text =
        LayoutElementBuilders.Text.Builder()
            .setText(value)
            .setMaxLines(maxLines)
            .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
            .setFontStyle(
                LayoutElementBuilders.FontStyle.Builder()
                    .setSize(sp(sizeSp))
                    .setColor(argb(color))
                    .setWeight(if (bold) LayoutElementBuilders.FONT_WEIGHT_BOLD else LayoutElementBuilders.FONT_WEIGHT_NORMAL)
                    .build(),
            )
            .build()

    private fun spacer(widthDp: Float) = LayoutElementBuilders.Spacer.Builder().setWidth(dp(widthDp)).build()
    private fun vSpacer(heightDp: Float) = LayoutElementBuilders.Spacer.Builder().setHeight(dp(heightDp)).build()
}

/** Primary Wear OS Tile: Today's remaining count, top 3 tasks, and a curved M3 Expressive `+ Add` EdgeButton. */
class OpenTodoTileService : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> =
        ExpressiveTiles.buildTargetTile(this, requestParams, WearSnapshot.ViewTarget.TODAY)

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        ExpressiveTiles.resources()
}

/** Habits Wear OS Tile: daily progress pill, top 3 habits with tap-to-check, and curved teal EdgeButton. */
class OpenTodoHabitsTileService : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> =
        ExpressiveTiles.buildTargetTile(this, requestParams, WearSnapshot.ViewTarget.HABITS)

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        ExpressiveTiles.resources()
}

/** Configurable Custom View / Project Tile slot 1 (configured from the watch app's Views & Tiles page). */
class OpenTodoViewTileService : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> =
        ExpressiveTiles.buildTargetTile(this, requestParams, WearStore.tileTarget(this, slot = 1))

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        ExpressiveTiles.resources()
}

/** Configurable Custom View / Project Tile slot 2 so multiple custom views can live in the Tile carousel. */
class OpenTodoViewTile2Service : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> =
        ExpressiveTiles.buildTargetTile(this, requestParams, WearStore.tileTarget(this, slot = 2))

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        ExpressiveTiles.resources()
}
