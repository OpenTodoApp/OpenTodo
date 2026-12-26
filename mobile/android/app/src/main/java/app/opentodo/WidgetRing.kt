package app.opentodo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.text.format.DateFormat
import android.view.View
import android.widget.RemoteViews

/**
 * The Today and View widgets' ring (widget-ring-dial D1): what is done today out of what is done plus
 * what is still open, drawn once per update as a bitmap, since a RemoteViews has no arc.
 */
object WidgetRing {
    /** Older publications can show a neutral track in View, or the original plain count in Today. */
    fun header(context: Context, v: RemoteViews, updatedAt: Long?, open: Int?, done: Int?, neutralTrack: Boolean = false) {
        val updated = updatedAt?.let { context.getString(R.string.widget_updated, DateFormat.getTimeFormat(context).format(it)) }.orEmpty()
        if (open == null || (done == null && !neutralTrack)) {
            v.setViewVisibility(R.id.ring_box, View.GONE)
            v.setTextViewText(R.id.count, open?.toString().orEmpty())
            v.setTextViewText(R.id.updated, updated)
            return
        }
        val progress = done?.let { context.getString(R.string.widget_ring_done, it, it + open) }
        v.setViewVisibility(R.id.ring_box, View.VISIBLE)
        v.setImageViewBitmap(R.id.ring_track, bitmap(context, 1f))
        v.setViewVisibility(R.id.ring, if (done == null) View.GONE else View.VISIBLE)
        if (done != null) v.setImageViewBitmap(R.id.ring, bitmap(context, fraction(done, open)))
        v.setTextViewText(R.id.ring_count, open.toString())
        v.setContentDescription(R.id.ring_box, progress ?: open.toString())
        v.setTextViewText(R.id.count, "")
        v.setTextViewText(R.id.updated, if (progress != null) "$progress · $updated" else updated)
    }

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

    /** The arc in white, from 12 o'clock; the layout tints it (the track and the accent), as colours set from code would bake in the theme of the moment (#966). */
    fun bitmap(context: Context, fraction: Float, sizeDp: Int = 44): Bitmap {
        val px = (sizeDp * context.resources.displayMetrics.density).toInt().coerceAtLeast(1)
        val stroke = px * 0.13f
        val box = RectF(stroke / 2, stroke / 2, px - stroke / 2, px - stroke / 2)
        val bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = stroke; strokeCap = Paint.Cap.ROUND; color = Color.WHITE }
        if (fraction > 0f) Canvas(bmp).drawArc(box, -90f, 360f * fraction.coerceAtMost(1f), false, paint)
        return bmp
    }
}
