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
 * 24-unit grid with their 2-unit stroke: repeat, list-checks (subtasks), sun and moon. Decorative:
 * the words beside them carry the meaning.
 */
enum class Glyph { REPEAT, SUBTASKS, SUN, MOON }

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
}
