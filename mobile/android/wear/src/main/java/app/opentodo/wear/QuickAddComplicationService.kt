package app.opentodo.wear

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.MonochromaticImageComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.SmallImage
import androidx.wear.watchface.complications.data.SmallImageComplicationData
import androidx.wear.watchface.complications.data.SmallImageType
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService

/**
 * Watchface Quick Add Complication (wear-companion): a one-tap `+` shortcut on any watchface slot
 * that launches voice/keyboard Quick Add directly.
 */
class QuickAddComplicationService : SuspendingComplicationDataSourceService() {
    override fun getPreviewData(type: ComplicationType): ComplicationData? = buildData(type, tapAction = null)

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val intent = Intent(this, MainActivity::class.java)
            .putExtra(MainActivity.EXTRA_START_VOICE_ADD, true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val tap = PendingIntent.getActivity(
            this,
            20_000 + request.complicationInstanceId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return buildData(request.complicationType, tap)
    }

    private fun buildData(type: ComplicationType, tapAction: PendingIntent?): ComplicationData? {
        val desc = PlainComplicationText.Builder(getString(R.string.complication_quick_add_desc)).build()
        val mono = MonochromaticImage.Builder(Icon.createWithResource(this, R.drawable.ic_wear_quick_add)).build()
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = PlainComplicationText.Builder(getString(R.string.wear_add_task)).build(),
                contentDescription = desc,
            )
                .setMonochromaticImage(mono)
                .setTapAction(tapAction)
                .build()

            ComplicationType.MONOCHROMATIC_IMAGE -> MonochromaticImageComplicationData.Builder(
                monochromaticImage = mono,
                contentDescription = desc,
            )
                .setTapAction(tapAction)
                .build()

            ComplicationType.SMALL_IMAGE -> SmallImageComplicationData.Builder(
                smallImage = SmallImage.Builder(
                    Icon.createWithResource(this, R.drawable.ic_wear_quick_add),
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
