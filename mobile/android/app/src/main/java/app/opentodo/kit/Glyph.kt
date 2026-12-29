package app.opentodo.kit

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale

/**
 * The few line icons the native screens draw beside the web app's words, on the web icons'
 * 24-unit grid with their 2-unit stroke: repeat, list-checks (subtasks), sun and moon, and the
 * quick-add sheet's calendar, bell, folder, tag, flag, arrow-up, x and more (three dots), and the lists' plus
 * (a section's add) and inbox (Process). Decorative: the words beside
 * them, or the button's own label, carry the meaning.
 */
enum class Glyph { REPEAT, SUBTASKS, SUN, MOON, CALENDAR, BELL, FOLDER, TAG, FLAG, ARROW_UP, X, MORE, PLUS, INBOX, ALERT, HOURGLASS }

@Composable
fun GlyphIcon(glyph: Glyph, color: Color, modifier: Modifier) {
    Canvas(modifier) {
        val k = size.minDimension / 24f
        scale(k, k, pivot = Offset.Zero) {
            drawPath(path(glyph), color, style = Stroke(2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

private fun path(glyph: Glyph): Path = when (glyph) {
    Glyph.REPEAT -> Path().apply {
        moveTo(17f, 2f); lineTo(21f, 6f); lineTo(17f, 10f)
        moveTo(3f, 11f); lineTo(3f, 10f); arcTo(Rect(3f, 6f, 11f, 14f), 180f, 90f, false); lineTo(21f, 6f)
        moveTo(7f, 22f); lineTo(3f, 18f); lineTo(7f, 14f)
        moveTo(21f, 13f); lineTo(21f, 14f); arcTo(Rect(13f, 10f, 21f, 18f), 0f, 90f, false); lineTo(3f, 18f)
    }
    Glyph.SUBTASKS -> Path().apply {
        moveTo(3f, 7f); lineTo(5f, 9f); lineTo(9f, 5f)
        moveTo(3f, 17f); lineTo(5f, 19f); lineTo(9f, 15f)
        moveTo(13f, 6f); lineTo(21f, 6f)
        moveTo(13f, 12f); lineTo(21f, 12f)
        moveTo(13f, 18f); lineTo(21f, 18f)
    }
    Glyph.SUN -> Path().apply {
        addOval(Rect(8f, 8f, 16f, 16f))
        val rays = listOf(12f to 2f, 12f to 20f, 2f to 12f, 20f to 12f)
        for ((x, y) in rays) { moveTo(x, y); if (x == 12f) lineTo(x, y + 2f) else lineTo(x + 2f, y) }
        moveTo(4.93f, 4.93f); lineTo(6.34f, 6.34f)
        moveTo(17.66f, 17.66f); lineTo(19.07f, 19.07f)
        moveTo(6.34f, 17.66f); lineTo(4.93f, 19.07f)
        moveTo(19.07f, 4.93f); lineTo(17.66f, 6.34f)
    }
    Glyph.MOON -> Path().apply {
        val disc = Path().apply { addOval(Rect(3f, 3f, 21f, 21f)) }
        val bite = Path().apply { addOval(Rect(11f, -3f, 25f, 11f)) }
        op(disc, bite, PathOperation.Difference)
    }
    Glyph.CALENDAR -> Path().apply {
        addRoundRect(androidx.compose.ui.geometry.RoundRect(3f, 4f, 21f, 22f, 2f, 2f))
        moveTo(16f, 2f); lineTo(16f, 6f)
        moveTo(8f, 2f); lineTo(8f, 6f)
        moveTo(3f, 10f); lineTo(21f, 10f)
    }
    Glyph.BELL -> Path().apply {
        moveTo(6f, 8f); arcTo(Rect(6f, 2f, 18f, 14f), 180f, 180f, false)
        cubicTo(18f, 12.5f, 19.41f, 13.96f, 20.74f, 15.33f); quadraticTo(21.3f, 17f, 20f, 17f); lineTo(4f, 17f)
        quadraticTo(2.7f, 17f, 3.26f, 15.33f); cubicTo(4.59f, 13.96f, 6f, 12.5f, 6f, 8f); close()
        moveTo(10.27f, 21f); quadraticTo(12f, 22.5f, 13.73f, 21f)
    }
    Glyph.FOLDER -> Path().apply {
        moveTo(4f, 20f); lineTo(20f, 20f); quadraticTo(22f, 20f, 22f, 18f); lineTo(22f, 8f); quadraticTo(22f, 6f, 20f, 6f)
        lineTo(12.1f, 6f); lineTo(9.6f, 3.9f); quadraticTo(9f, 3f, 7.9f, 3f); lineTo(4f, 3f); quadraticTo(2f, 3f, 2f, 5f)
        lineTo(2f, 18f); quadraticTo(2f, 20f, 4f, 20f); close()
    }
    Glyph.TAG -> Path().apply {
        moveTo(12.6f, 2.6f); lineTo(21.4f, 11.4f); quadraticTo(22.4f, 12.5f, 21.4f, 13.6f); lineTo(14.6f, 20.4f)
        quadraticTo(13.5f, 21.4f, 12.4f, 20.4f); lineTo(2.6f, 10.6f); lineTo(2f, 4f); quadraticTo(2f, 2f, 4f, 2f); lineTo(11.2f, 2f); close()
        addOval(Rect(7f, 7f, 8f, 8f))
    }
    Glyph.FLAG -> Path().apply {
        moveTo(4f, 22f); lineTo(4f, 4f)
        cubicTo(7f, 1.5f, 10f, 2.5f, 12f, 3.5f); cubicTo(14f, 4.5f, 17f, 5.5f, 20f, 4f); lineTo(20f, 14f)
        cubicTo(17f, 15.5f, 14f, 14.5f, 12f, 13.5f); cubicTo(10f, 12.5f, 7f, 11.5f, 4f, 14f)
    }
    Glyph.ARROW_UP -> Path().apply {
        moveTo(5f, 12f); lineTo(12f, 5f); lineTo(19f, 12f)
        moveTo(12f, 19f); lineTo(12f, 5f)
    }
    Glyph.X -> Path().apply {
        moveTo(18f, 6f); lineTo(6f, 18f)
        moveTo(6f, 6f); lineTo(18f, 18f)
    }
    Glyph.MORE -> Path().apply {
        addOval(Rect(4f, 11f, 6f, 13f)); addOval(Rect(11f, 11f, 13f, 13f)); addOval(Rect(18f, 11f, 20f, 13f))
    }
    Glyph.PLUS -> Path().apply {
        moveTo(5f, 12f); lineTo(19f, 12f)
        moveTo(12f, 5f); lineTo(12f, 19f)
    }
    Glyph.INBOX -> Path().apply {
        moveTo(22f, 12f); lineTo(16f, 12f); lineTo(14f, 15f); lineTo(10f, 15f); lineTo(8f, 12f); lineTo(2f, 12f)
        moveTo(5.45f, 5.11f); lineTo(2f, 12f); lineTo(2f, 18f); quadraticTo(2f, 20f, 4f, 20f); lineTo(20f, 20f); quadraticTo(22f, 20f, 22f, 18f)
        lineTo(22f, 12f); lineTo(18.55f, 5.11f); quadraticTo(18f, 4f, 16.76f, 4f); lineTo(7.24f, 4f); quadraticTo(6f, 4f, 5.45f, 5.11f); close()
    }
    // Lucide's circle-alert and hourglass: the sidebar's sync line (native-sidebar-sync).
    Glyph.ALERT -> Path().apply {
        addOval(Rect(2f, 2f, 22f, 22f))
        moveTo(12f, 8f); lineTo(12f, 12f)
        moveTo(12f, 16f); lineTo(12.01f, 16f)
    }
    Glyph.HOURGLASS -> Path().apply {
        moveTo(5f, 22f); lineTo(19f, 22f)
        moveTo(5f, 2f); lineTo(19f, 2f)
        moveTo(17f, 22f); lineTo(17f, 17.83f); lineTo(12f, 12f); lineTo(7f, 17.83f); lineTo(7f, 22f)
        moveTo(7f, 2f); lineTo(7f, 6.17f); lineTo(12f, 12f); lineTo(17f, 6.17f); lineTo(17f, 2f)
    }
}
