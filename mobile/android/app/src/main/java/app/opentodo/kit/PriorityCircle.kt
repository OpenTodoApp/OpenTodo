package app.opentodo.kit

import android.os.Build
import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.keyframes
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import app.opentodo.Haptic

private val SPRING = Tokens.Ease.SPRING.let { CubicBezierEasing(it.x1, it.y1, it.x2, it.y2) }

/** Whether the person turned animations off (Settings, Accessibility, Remove animations). */
@Composable
fun rememberReducedMotion(): Boolean {
    val resolver = LocalContext.current.contentResolver
    return remember(resolver) { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

/**
 * The completion check of a task row (native-kit D4): a 24 dp ring in the priority's colour,
 * filled faint with the on-accent mark when done, popping as it fills, with the `success`
 * haptic. The target is 48 dp wide and the row's height; the press shows in a 32 dp circle.
 * [label] is the web app's name for the action ("Complete task", "Reopen task"); [onAsk]
 * sends the intent. Reduced motion fills without the pop.
 */
@Composable
fun PriorityCircle(
    priority: Int,
    state: CheckState,
    label: String,
    onAsk: (Check.Ask) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    wontDo: Boolean = false,
) {
    val kit = Kit.current
    val view = LocalView.current
    val reduced = rememberReducedMotion()
    var shown by remember(state) { mutableStateOf(state) }
    var before by remember { mutableStateOf(shown) }
    val scale = remember { Animatable(1f) }
    LaunchedEffect(shown) {
        if (Check.pops(before, shown) && !reduced) {
            scale.snapTo(Check.POP_FROM)
            scale.animateTo(1f, keyframes {
                durationMillis = Tokens.Duration.EMPHASIS
                Check.POP_FROM at 0 using SPRING
                Check.POP_PEAK at (Tokens.Duration.EMPHASIS * Check.POP_PEAK_AT).toInt() using SPRING
            })
        }
        before = shown
    }
    val ring = kit.color(Check.ring(priority))
    val fill = kit.color(Check.FILL)
    val mark = kit.color(Check.MARK)
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier
            .width(Check.TARGET_WIDTH.dp)
            .fillMaxHeight()
            .clickable(interaction, indication = null, enabled = enabled && Check.tap(shown) != null, onClickLabel = label, role = Role.Button) {
                val tap = Check.tap(shown, enabled) ?: return@clickable
                shown = tap.next
                tap.haptic?.let { view.performHapticFeedback(Haptic.constant(it, Build.VERSION.SDK_INT)) }
                onAsk(tap.ask)
            },
        contentAlignment = Alignment.Center,
    ) {
        // The pressed colour keeps to a 32 dp circle around the glyph (touch-pressed-states).
        Box(Modifier.size(Check.PRESSED.dp).clip(CircleShape).indication(interaction, kit.ripple), contentAlignment = Alignment.Center) {
            Canvas(Modifier.size(Check.CIRCLE.dp).scale(scale.value)) {
                val r = size.minDimension / 2
                if (Check.filled(shown)) {
                    drawCircle(fill, r)
                    val s = size.minDimension
                    // Won't do (wont-do D4): a dash, as on the web row, not the tick (#4069).
                    val path = if (wontDo && shown == CheckState.DONE) Path().apply {
                        moveTo(s * 0.32f, s * 0.5f)
                        lineTo(s * 0.68f, s * 0.5f)
                    } else Path().apply {
                        moveTo(s * 0.3f, s * 0.52f)
                        lineTo(s * 0.44f, s * 0.66f)
                        lineTo(s * 0.71f, s * 0.38f)
                    }
                    drawPath(path, mark, style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
                } else {
                    val w = Check.RING_WIDTH.dp.toPx()
                    if (kit.priorityFilled) Check.ringFill(priority)?.let { a -> drawCircle(ring.copy(alpha = a), r) }
                    drawCircle(ring, r - w / 2, Offset(r, r), style = Stroke(width = w))
                }
            }
        }
    }
}

/**
 * A row's mark while its list selects (native-list-select), in the check's place: an empty ring,
 * or the accent filled with the on-accent mark when the row is ticked. The row's tap ticks it, so
 * the mark itself is not a control.
 */
@Composable
fun SelectMark(ticked: Boolean, modifier: Modifier = Modifier) {
    val kit = Kit.current
    val accent = kit.color("accent")
    val mark = kit.color(Check.MARK)
    val ring = kit.color("borderInput")
    Box(modifier.width(Check.TARGET_WIDTH.dp).fillMaxHeight(), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(Check.CIRCLE.dp)) {
            val r = size.minDimension / 2
            if (ticked) {
                drawCircle(accent, r)
                val s = size.minDimension
                val path = Path().apply {
                    moveTo(s * 0.3f, s * 0.52f)
                    lineTo(s * 0.44f, s * 0.66f)
                    lineTo(s * 0.71f, s * 0.38f)
                }
                drawPath(path, mark, style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            } else {
                val w = Check.RING_WIDTH.dp.toPx()
                drawCircle(ring, r - w / 2, Offset(r, r), style = Stroke(width = w))
            }
        }
    }
}
