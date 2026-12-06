package app.opentodo.wear

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.RangedValueComplicationData
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.SmallImage
import androidx.wear.watchface.complications.data.SmallImageComplicationData
import androidx.wear.watchface.complications.data.SmallImageType
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService

/**
 * Watchface Complication (wear-companion D3): displays Today's remaining count and top task across
 * SHORT_TEXT, LONG_TEXT, RANGED_VALUE, and SMALL_IMAGE watchface slots.
 */
class OpenTodoComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = buildData(
        type = type,
        count = 3,
        nextTitle = "Buy groceries",
        tapAction = null,
    )

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val snapshot = WearStore.snapshot(this)
        val pending = WearStore.pendingTasks(this)
        val count = snapshot?.visibleCount(pending) ?: 0
        val next = snapshot?.visibleTasks(pending)?.firstOrNull()?.title
        val tap = PendingIntent.getActivity(
            this,
            request.complicationInstanceId,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return buildData(request.complicationType, count, next, tap)
    }

    private fun buildData(
        type: ComplicationType,
        count: Int,
        nextTitle: String?,
        tapAction: PendingIntent?,
    ): ComplicationData? {
        val desc = PlainComplicationText.Builder(getString(R.string.complication_content_desc)).build()
        val icon = MonochromaticImage.Builder(Icon.createWithResource(this, R.drawable.ic_wear_complication)).build()
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = PlainComplicationText.Builder(if (count == 0) getString(R.string.complication_done) else count.toString()).build(),
                contentDescription = desc,
            )
                .setTitle(PlainComplicationText.Builder(getString(R.string.wear_today)).build())
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = PlainComplicationText.Builder(
                    when {
                        count == 0 -> getString(R.string.wear_empty)
                        !nextTitle.isNullOrBlank() -> "$count · $nextTitle"
                        else -> "${getString(R.string.wear_today)}: $count"
                    },
                ).build(),
                contentDescription = desc,
            )
                .setTitle(PlainComplicationText.Builder(getString(R.string.wear_today)).build())
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = count.coerceAtMost(10).toFloat(),
                min = 0f,
                max = 10f,
                contentDescription = desc,
            )
                .setText(PlainComplicationText.Builder(count.toString()).build())
                .setTitle(PlainComplicationText.Builder(getString(R.string.wear_today)).build())
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.SMALL_IMAGE -> SmallImageComplicationData.Builder(
                smallImage = SmallImage.Builder(
                    Icon.createWithResource(this, R.drawable.ic_wear_complication),
                    SmallImageType.ICON,
                ).build(),
                contentDescription = desc,
            )
                .setTapAction(tapAction)
                .build()

            else -> null
        }
    }
}
