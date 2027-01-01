package app.opentodo.frame

import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.View
import android.view.Window

/**
 * Pictures of the web view (native-chrome-android D1): a `PixelCopy` of its part of the
 * window at half scale, so eight of them stay small. A picture that came back black or empty
 * (a surface not drawn yet, a protected one) is no picture: the screen redraws on return.
 */
object Snapshot {
    const val SCALE = 0.5f

    fun capture(window: Window, view: View, scale: Float = SCALE, done: (Bitmap?) -> Unit) {
        val w = (view.width * scale).toInt()
        val h = (view.height * scale).toInt()
        if (w <= 0 || h <= 0 || !view.isAttachedToWindow) return done(null)
        val at = IntArray(2).also { view.getLocationInWindow(it) }
        val bitmap = try { Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888) } catch (e: OutOfMemoryError) { return done(null) }
        val rect = android.graphics.Rect(at[0], at[1], at[0] + view.width, at[1] + view.height)
        try {
            PixelCopy.request(window, rect, bitmap, { result ->
                if (result == PixelCopy.SUCCESS && !blank(bitmap)) done(bitmap) else { bitmap.recycle(); done(null) }
            }, Handler(Looper.getMainLooper()))
        } catch (e: IllegalArgumentException) {
            // The window has no surface yet.
            bitmap.recycle()
            done(null)
        }
    }

    /** Whether every sampled pixel is the same black or transparent: a capture that failed quietly. */
    fun blank(b: Bitmap): Boolean = blank(b.width, b.height) { x, y -> b.getPixel(x, y) }

    internal fun blank(width: Int, height: Int, pixel: (Int, Int) -> Int): Boolean {
        for (i in 1..7) for (j in 1..7) {
            val c = pixel(width * i / 8, height * j / 8)
            if (c ushr 24 != 0 && (c and 0xFFFFFF) != 0) return false
        }
        return true
    }
}
