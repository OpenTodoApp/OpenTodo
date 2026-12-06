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
 * Configurable Watchface Complication (wear-companion D3): each watchface slot independently picks
 * Today, Habits, Inbox, Upcoming, any Custom View, or any Project via [ComplicationConfigActivity].
 * Omits long `title` text on compact SHORT_TEXT / RANGED_VALUE slots so watchfaces render crisp,
 * well-proportioned counts without squeezing the number behind a large label.
 */
class OpenTodoComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = buildData(
        type = type,
        label = getString(R.string.wear_today),
        shortValue = "4",
        rangedValue = 4f,
        rangedMax = 10f,
        longValue = "4 · Buy groceries",
        tapAction = null,
    )

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val target = WearStore.complicationTarget(this, request.complicationInstanceId)
        val snapshot = WearStore.snapshot(this)
        val pendingTasks = WearStore.pendingTasks(this)
        val pendingHabits = WearStore.pendingHabits(this)
        val resolved = snapshot?.resolveTarget(target, pendingTasks, pendingHabits)

        val label = when (target.kind) {
            WearSnapshot.ViewTarget.KIND_TODAY -> getString(R.string.wear_today)
            WearSnapshot.ViewTarget.KIND_HABITS -> getString(R.string.wear_habits)
            WearSnapshot.ViewTarget.KIND_INBOX -> getString(R.string.wear_inbox)
            WearSnapshot.ViewTarget.KIND_UPCOMING -> getString(R.string.wear_upcoming)
            else -> resolved?.title ?: target.name.ifEmpty { getString(R.string.wear_today) }
        }

        val count = resolved?.count ?: 0
        val isHabits = resolved?.isHabits == true
        val habitsTotal = resolved?.habits?.size ?: 0
        val nextTitle = if (isHabits) {
            resolved?.habits?.firstOrNull { !it.checked }?.title
        } else {
            resolved?.tasks?.firstOrNull()?.title
        }

        val shortValue = when {
            snapshot == null -> "–"
            isHabits -> "$count/$habitsTotal"
            count == 0 -> getString(R.string.complication_done)
            else -> count.toString()
        }
        val longValue = when {
            snapshot == null -> getString(R.string.wear_open_phone)
            isHabits -> if (!nextTitle.isNullOrBlank()) "$count/$habitsTotal · $nextTitle" else "$count/$habitsTotal"
            count == 0 -> getString(R.string.wear_empty)
            !nextTitle.isNullOrBlank() -> "$count · $nextTitle"
            else -> "$label: $count"
        }

        val tap = PendingIntent.getActivity(
            this,
            10_000 + request.complicationInstanceId,
            Intent(this, MainActivity::class.java)
                .putExtra(MainActivity.EXTRA_TARGET_KEY, target.key)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        return buildData(
            type = request.complicationType,
            label = label,
            shortValue = shortValue,
            rangedValue = count.coerceAtMost(resolved?.maxForRange ?: 10).toFloat(),
            rangedMax = (resolved?.maxForRange ?: 10).coerceAtLeast(1).toFloat(),
            longValue = longValue,
            tapAction = tap,
        )
    }

    private fun buildData(
        type: ComplicationType,
        label: String,
        shortValue: String,
        rangedValue: Float,
        rangedMax: Float,
        longValue: String,
        tapAction: PendingIntent?,
    ): ComplicationData? {
        val desc = PlainComplicationText.Builder("$label: $longValue").build()
        val icon = MonochromaticImage.Builder(Icon.createWithResource(this, R.drawable.ic_wear_complication)).build()
        return when (type) {
            // Omit `title` on SHORT_TEXT so watchfaces display the icon + number cleanly without a cramped label.
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = PlainComplicationText.Builder(shortValue).build(),
                contentDescription = desc,
            )
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = PlainComplicationText.Builder(longValue).build(),
                contentDescription = desc,
            )
                .setTitle(PlainComplicationText.Builder(label).build())
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            // Omit `title` on RANGED_VALUE so the progress arc, icon, and count stay cleanly spaced.
            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = rangedValue,
                min = 0f,
                max = rangedMax,
                contentDescription = desc,
            )
                .setText(PlainComplicationText.Builder(shortValue).build())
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
