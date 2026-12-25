package app.opentodo.kit

import androidx.annotation.DrawableRes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.res.painterResource
import app.opentodo.R

/**
 * A web sidebar icon (a Lucide name, as the `sidebar` view gives it), drawn as the web draws it:
 * the rail's own drawing for Inbox, Today and Upcoming, else the Lucide paths of [SIDEBAR_ICONS]
 * with the web's 1.75 stroke. Decorative: the entry's title carries the meaning.
 */
object SidebarIcon {
    private val frames = mapOf(
        "inbox" to R.drawable.ic_frame_inbox,
        "calendar-check" to R.drawable.ic_frame_today,
        "calendar-days" to R.drawable.ic_frame_upcoming,
    )
    private val parsed = HashMap<String, List<Path>>()

    /** Whether [name] is drawn here; an icon from a newer web app shows nothing. */
    fun known(name: String?): Boolean = name != null && (name in frames || name in SIDEBAR_ICONS)

    @DrawableRes
    internal fun frame(name: String): Int? = frames[name]

    internal fun paths(name: String): List<Path>? = SIDEBAR_ICONS[name]?.let { data ->
        parsed.getOrPut(name) { data.map { PathParser().parsePathString(it).toPath() } }
    }
}

@Composable
fun SidebarIconImage(name: String, color: Color, modifier: Modifier) {
    val frame = SidebarIcon.frame(name)
    if (frame != null) {
        Image(painterResource(frame), null, modifier, colorFilter = ColorFilter.tint(color))
        return
    }
    val paths = SidebarIcon.paths(name) ?: return
    Canvas(modifier) {
        val k = size.minDimension / 24f
        scale(k, k, pivot = Offset.Zero) {
            for (p in paths) drawPath(p, color, style = Stroke(1.75f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}
