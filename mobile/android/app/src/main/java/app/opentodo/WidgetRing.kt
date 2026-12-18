package app.opentodo

import android.content.Context
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF

/**
 * The Today widget's ring (widget-ring-dial D1): what is done today out of what is done plus
 * what is still open, drawn once per update as a bitmap, since a RemoteViews has no arc.
 */
object WidgetRing {
    /** The share done; a day with nothing done and nothing open is a closed ring. */
    fun fraction(done: Int, open: Int): Float {
        val d = done.coerceAtLeast(0)
        val o = open.coerceAtLeast(0)
        return if (d + o == 0) 1f else d.toFloat() / (d + o)
    }

    /** Done today: the published count plus the rows ticked on the widget and not yet confirmed. */
    fun done(published: Int, model: WidgetModel?, pending: Set<String>): Int {
        val ids = WidgetPending.ids(pending)
        val ticked = model?.rows?.count { it.id in ids } ?: 0
        return published + ticked
    }

    fun bitmap(context: Context, theme: WidgetTheme, fraction: Float, sizeDp: Int = 44): Bitmap {
        val px = (sizeDp * context.resources.displayMetrics.density).toInt().coerceAtLeast(1)
        val palette = theme.palette() ?: if (night(context)) WidgetTheme.DARK_PALETTE else WidgetTheme.LIGHT_PALETTE
        val stroke = px * 0.13f
        val box = RectF(stroke / 2, stroke / 2, px - stroke / 2, px - stroke / 2)
        val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = stroke; strokeCap = Paint.Cap.ROUND }
        paint.color = palette.track
        c.drawOval(box, paint)
        paint.color = palette.accent
        if (fraction > 0f) c.drawArc(box, -90f, 360f * fraction.coerceAtMost(1f), false, paint)
        return bmp
    }

    private fun night(context: Context): Boolean =
        (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
}
