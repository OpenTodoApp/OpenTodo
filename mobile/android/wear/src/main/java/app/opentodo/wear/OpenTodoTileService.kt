package app.opentodo.wear

import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.DimensionBuilders.wrap
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * Wear OS Tile (wear-companion D3): shows Today's remaining count, up to 3 top tasks, and a
 * bottom `+ Add` button that launches voice Quick Add directly.
 */
class OpenTodoTileService : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val snapshot = WearStore.snapshot(this)
        val pending = WearStore.pendingTasks(this)
        val tasks = snapshot?.visibleTasks(pending).orEmpty().take(3)
        val count = snapshot?.visibleCount(pending) ?: 0

        val openApp = launchAction(voiceAdd = false)
        val openVoiceAdd = launchAction(voiceAdd = true)

        val column = LayoutElementBuilders.Column.Builder()
            .setWidth(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)

        // Header: Today + expressive tonal count pill
        column.addContent(
            LayoutElementBuilders.Row.Builder()
                .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
                .setModifiers(
                    ModifiersBuilders.Modifiers.Builder()
                        .setClickable(clickable("open-header", openApp))
                        .setPadding(ModifiersBuilders.Padding.Builder().setBottom(dp(8f)).build())
                        .build(),
                )
                .addContent(text(getString(R.string.wear_today), 14f, 0xFFF1F4FA.toInt(), bold = true))
                .addContent(spacer(6f))
                .addContent(
                    LayoutElementBuilders.Box.Builder()
                        .setModifiers(
                            ModifiersBuilders.Modifiers.Builder()
                                .setBackground(
                                    ModifiersBuilders.Background.Builder()
                                        .setColor(argb(0xFF1D3F8A.toInt()))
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
                        .addContent(text(if (snapshot == null) "–" else count.toString(), 12f, 0xFFDCE6FF.toInt(), bold = true))
                        .build(),
                )
                .build(),
        )

        if (tasks.isEmpty()) {
            val empty = when {
                snapshot == null -> getString(R.string.wear_open_phone)
                snapshot.locked -> getString(R.string.wear_locked)
                else -> getString(R.string.wear_empty)
            }
            column.addContent(
                LayoutElementBuilders.Box.Builder()
                    .setWidth(expand())
                    .setModifiers(
                        ModifiersBuilders.Modifiers.Builder()
                            .setPadding(ModifiersBuilders.Padding.Builder().setTop(dp(8f)).setBottom(dp(12f)).build())
                            .build(),
                    )
                    .addContent(text(empty, 12f, 0xFF9AA3B2.toInt(), maxLines = 2))
                    .build(),
            )
        } else {
            for (task in tasks) {
                val dotColor = when (task.priority) {
                    1 -> 0xFFF87171.toInt()
                    2 -> 0xFFFB923C.toInt()
                    3 -> 0xFF60A5FA.toInt()
                    else -> 0xFF7B8494.toInt()
                }
                column.addContent(
                    LayoutElementBuilders.Row.Builder()
                        .setWidth(expand())
                        .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
                        .setModifiers(
                            ModifiersBuilders.Modifiers.Builder()
                                .setBackground(
                                    ModifiersBuilders.Background.Builder()
                                        .setColor(argb(0xFF16191F.toInt()))
                                        .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(14f)).build())
                                        .build(),
                                )
                                .setPadding(
                                    ModifiersBuilders.Padding.Builder()
                                        .setStart(dp(10f))
                                        .setEnd(dp(10f))
                                        .setTop(dp(6f))
                                        .setBottom(dp(6f))
                                        .build(),
                                )
                                .setClickable(clickable("task-${task.id}", openApp))
                                .build(),
                        )
                        .addContent(
                            LayoutElementBuilders.Box.Builder()
                                .setWidth(dp(8f))
                                .setHeight(dp(8f))
                                .setModifiers(
                                    ModifiersBuilders.Modifiers.Builder()
                                        .setBackground(
                                            ModifiersBuilders.Background.Builder()
                                                .setColor(argb(dotColor))
                                                .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(4f)).build())
                                                .build(),
                                        )
                                        .build(),
                                )
                                .build(),
                        )
                        .addContent(spacer(8f))
                        .addContent(
                            text(
                                task.title ?: getString(R.string.wear_untitled),
                                12f,
                                0xFFF0F2F5.toInt(),
                                maxLines = 1,
                            ),
                        )
                        .build(),
                )
                column.addContent(vSpacer(4f))
            }
        }

        // Bottom expressive primary "+ Add" pill button
        column.addContent(vSpacer(4f))
        column.addContent(
            LayoutElementBuilders.Box.Builder()
                .setWidth(wrap())
                .setModifiers(
                    ModifiersBuilders.Modifiers.Builder()
                        .setBackground(
                            ModifiersBuilders.Background.Builder()
                                .setColor(argb(0xFF93B8FF.toInt()))
                                .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(18f)).build())
                                .build(),
                        )
                        .setPadding(
                            ModifiersBuilders.Padding.Builder()
                                .setStart(dp(16f))
                                .setEnd(dp(16f))
                                .setTop(dp(7f))
                                .setBottom(dp(7f))
                                .build(),
                        )
                        .setClickable(clickable("voice-add", openVoiceAdd))
                        .build(),
                )
                .addContent(text("+ " + getString(R.string.wear_add_task), 12f, 0xFF072152.toInt(), bold = true))
                .build(),
        )

        val root = LayoutElementBuilders.Box.Builder()
            .setWidth(expand())
            .setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setBackground(ModifiersBuilders.Background.Builder().setColor(argb(0xFF000000.toInt())).build())
                    .setPadding(
                        ModifiersBuilders.Padding.Builder()
                            .setStart(dp(14f))
                            .setEnd(dp(14f))
                            .setTop(dp(14f))
                            .setBottom(dp(12f))
                            .build(),
                    )
                    .build(),
            )
            .addContent(column.build())
            .build()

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

        return Futures.immediateFuture(tile)
    }

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        Futures.immediateFuture(ResourceBuilders.Resources.Builder().setVersion(RESOURCES_VERSION).build())

    private fun launchAction(voiceAdd: Boolean): ActionBuilders.LaunchAction {
        val activity = ActionBuilders.AndroidActivity.Builder()
            .setPackageName(packageName)
            .setClassName(MainActivity::class.java.name)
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

    private fun clickable(id: String, action: ActionBuilders.Action): ModifiersBuilders.Clickable =
        ModifiersBuilders.Clickable.Builder().setId(id).setOnClick(action).build()

    private fun text(value: String, sizeSp: Float, color: Int, bold: Boolean = false, maxLines: Int = 1): LayoutElementBuilders.Text =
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

    companion object {
        private const val RESOURCES_VERSION = "1"
    }
}
