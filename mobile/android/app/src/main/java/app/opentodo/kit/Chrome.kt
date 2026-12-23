package app.opentodo.kit

import android.os.Build
import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.animateFloat
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Velocity
import androidx.compose.ui.unit.dp
import app.opentodo.Haptic
import kotlinx.coroutines.launch

private val SPRING = Tokens.Ease.SPRING.let { CubicBezierEasing(it.x1, it.y1, it.x2, it.y2) }
private val CALM = Tokens.Ease.CALM.let { CubicBezierEasing(it.x1, it.y1, it.x2, it.y2) }

/** Plays one of the haptic kinds (`tick`, `success`, `warning`, `error`, `selection`) as the shell already maps them. */
@Composable
fun rememberHaptics(): (String) -> Unit {
    val view = LocalView.current
    return remember(view) { { kind: String -> view.performHapticFeedback(Haptic.constant(kind, Build.VERSION.SDK_INT)) } }
}

/**
 * The light at the top of a phone list (phone-modern-look D3, glow-and-widget-colours D1): two soft
 * washes behind the title, the accent at the start and info at the end. It rises from the canvas
 * under the status bar ([Gestures.Header.GLOW_MASK]) and fades out before the rows.
 */
@Composable
fun PageGlow(modifier: Modifier = Modifier, hue: Color? = null) {
    val kit = Kit.current
    // A project's or a label's colour takes the accent's place (`.phone-glow[data-hue]`).
    val accent = hue ?: kit.color("accent")
    val info = kit.color("info")
    Box(
        modifier.fillMaxWidth().height(Gestures.Header.GLOW_HEIGHT.dp)
            // The mask needs its own layer: DstIn keeps the washes only where the mask is opaque.
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawBehind {
                fun wash(color: Color, alpha: Float, cx: Float, cy: Float, rx: Float, ry: Float) {
                    val radius = size.width * rx
                    // An ellipse: a circle of the horizontal radius, scaled down vertically to the vertical one.
                    scale(1f, (size.height * ry) / radius, Offset(size.width * cx, size.height * cy)) {
                        drawCircle(Brush.radialGradient(0f to color.copy(alpha = alpha), 0.7f to color.copy(alpha = 0f), center = Offset(size.width * cx, size.height * cy), radius = radius), radius, Offset(size.width * cx, size.height * cy))
                    }
                }
                wash(accent, Gestures.Header.GLOW_ACCENT, 0.14f, 0.39f, 0.75f, 0.41f)
                wash(info, Gestures.Header.GLOW_INFO, 0.92f, 0.43f, 0.6f, 0.36f)
                val (from, full, hold, gone) = Gestures.Header.GLOW_MASK.toList()
                drawRect(
                    Brush.verticalGradient(0f to Color.Transparent, from to Color.Transparent, full to Color.Black, hold to Color.Black, gone to Color.Transparent),
                    blendMode = BlendMode.DstIn,
                )
            },
    )
}

/**
 * A page's large title with its lead line (`PhonePageHeader`): the display size, 4 dp inside the
 * 16 dp gutter. A screen frosts [PageHeader] once it has scrolled past it (`Gestures.Header.barShown`).
 */
@Composable
fun PageTitle(title: String, modifier: Modifier = Modifier, lead: String? = null, mark: Color? = null) {
    val kit = Kit.current
    Column(modifier.fillMaxWidth().padding(start = (Tokens.Space.PAGE_GUTTER + 4).dp, end = Tokens.Space.PAGE_GUTTER.dp, top = 4.dp, bottom = 16.dp)) {
        if (mark == null) BasicText(title, Modifier.semantics { heading() }, style = kit.text(Tokens.Type.DISPLAY, "textStrong"))
        // A project's dot before its name, as the phone's header leads with its mark (native-lists-polish D3).
        else Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.size(12.dp).background(mark, CircleShape))
            BasicText(title, Modifier.semantics { heading() }, style = kit.text(Tokens.Type.DISPLAY, "textStrong"))
        }
        if (lead != null) BasicText(lead, Modifier.padding(top = 2.dp), style = kit.text(Tokens.Type.PROSE, "muted"))
    }
}

/**
 * The phone's page bar (`PhoneHeader`): clear over the accent light at the top; once the large
 * title has scrolled away ([shown]), frosted with a hairline and the title in the middle, fading in
 * over the ui duration. The web bar is the canvas at 85 % over a 24 px blur; a view cannot blur what
 * lies behind it here, so the canvas is at [PAGE_BAR_FROST] instead, where rows passing under read as a shade.
 */
/** The frosted bar's canvas opacity without a backdrop blur (the web's 85 % reads as see-through without one). */
const val PAGE_BAR_FROST = 0.94f

@Composable
fun PageHeader(title: String, shown: Boolean, modifier: Modifier = Modifier, leading: @Composable () -> Unit = {}, trailing: @Composable () -> Unit = {}) {
    val kit = Kit.current
    val reduced = rememberReducedMotion()
    val t by animateFloatAsState(if (shown) 1f else 0f, tween(if (reduced) 0 else Tokens.Duration.UI, easing = CALM), label = "bar")
    val canvas = kit.color("canvas")
    val hairline = kit.color("borderSoft")
    Row(
        modifier
            .fillMaxWidth()
            .drawBehind {
                drawRect(canvas.copy(alpha = PAGE_BAR_FROST * t))
                drawLine(hairline.copy(alpha = hairline.alpha * t), Offset(0f, size.height - 0.5f), Offset(size.width, size.height - 0.5f), 1f)
            }
            .statusBarsPadding()
            .heightIn(min = 48.dp)
            .padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box { leading() }
        BasicText(
            title,
            Modifier.weight(1f).graphicsLayer { alpha = t }.semantics { if (!shown) contentDescription = "" },
            style = kit.text(Tokens.Type.TITLE, "textStrong").copy(textAlign = androidx.compose.ui.text.style.TextAlign.Center),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Row(verticalAlignment = Alignment.CenterVertically) { trailing() }
    }
}

/**
 * A bottom sheet (`sheet-drag-dismiss`): the surface with the popover radius on top of a scrim, a
 * handle, and the content above the keyboard. Dragged down from the handle or the header it
 * follows the finger and closes past 80 dp or on a flick, else springs back; under reduced motion
 * it does not follow and closes on the same release. A sheet that is not [dismissible] has no
 * handle and does not move. [onDismiss] is the same close as a tap on the scrim.
 *
 * With [dialogWidth] (a tablet, native-tablet-android D6) it is a centred dialog that wide instead,
 * rounded on all corners and anchored to the top third of the window: no handle and no drag.
 */
@Composable
fun Sheet(onDismiss: () -> Unit, modifier: Modifier = Modifier, dismissible: Boolean = true, dialogWidth: Int? = null, header: @Composable () -> Unit = {}, content: @Composable () -> Unit) {
    if (dialogWidth != null) return SheetDialog(onDismiss, modifier, dismissible, dialogWidth, header, content)
    val kit = Kit.current
    val reduced = rememberReducedMotion()
    val density = LocalDensity.current
    val scope = rememberCoroutineScope()
    val offset = remember { Animatable(0f) }
    var travel by remember { mutableFloatStateOf(0f) }
    var lastMove by remember { mutableLongStateOf(0L) }
    val dismiss by rememberUpdatedState(onDismiss)
    val shape = RoundedCornerShape(topStart = Tokens.Radius.POPOVER.dp, topEnd = Tokens.Radius.POPOVER.dp)
    val drag = Modifier.draggable(
        rememberDraggableState { delta ->
            travel += with(density) { delta.toDp().value }
            lastMove = SystemClock.uptimeMillis()
            if (!reduced) scope.launch { offset.snapTo(Gestures.Sheet.offset(travel)) }
        },
        Orientation.Vertical,
        enabled = dismissible,
        onDragStarted = { travel = 0f },
        onDragStopped = { velocity ->
            val speed = with(density) { velocity.toDp().value } / 1000f
            if (Gestures.Sheet.closes(travel, speed, SystemClock.uptimeMillis() - lastMove)) dismiss()
            else offset.animateTo(0f, tween(Tokens.Duration.EMPHASIS, easing = SPRING))
        },
    )
    Box(Modifier.fillMaxSize()) {
        Box(
            Modifier.fillMaxSize().background(kit.color("scrim"))
                .clickable(remember { MutableInteractionSource() }, null, enabled = dismissible, onClick = { dismiss() }),
        )
        Column(
            modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .graphicsLayer { translationY = with(density) { offset.value.dp.toPx() } }
                .background(kit.color("surface"), shape)
                .navigationBarsPadding()
                .imePadding(),
        ) {
            Column(drag) {
                if (dismissible) {
                    Box(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 4.dp), contentAlignment = Alignment.Center) {
                        Box(Modifier.width(36.dp).height(4.dp).background(kit.color("borderInput"), RoundedCornerShape(2.dp)))
                    }
                }
                // The header keeps the sheet's 16 dp inset, so a title lines up with the rows below it.
                Box(Modifier.padding(horizontal = 16.dp)) { header() }
            }
            content()
        }
    }
}

@Composable
private fun SheetDialog(onDismiss: () -> Unit, modifier: Modifier, dismissible: Boolean, width: Int, header: @Composable () -> Unit, content: @Composable () -> Unit) {
    val kit = Kit.current
    BoxWithConstraints(Modifier.fillMaxSize()) {
        Box(
            Modifier.fillMaxSize().background(kit.color("scrim"))
                .clickable(remember { MutableInteractionSource() }, null, enabled = dismissible, onClick = onDismiss),
        )
        Column(
            modifier
                .align(Alignment.TopCenter)
                .padding(top = maxHeight * DIALOG_TOP, start = 16.dp, end = 16.dp)
                .widthIn(max = width.dp)
                .fillMaxWidth()
                .background(kit.color("surface"), RoundedCornerShape(Tokens.Radius.POPOVER.dp))
                // A touch on the dialog is the dialog's, never the scrim's close behind it.
                .pointerInput(Unit) { awaitEachGesture { awaitFirstDown(requireUnconsumed = false) } }
                .padding(top = 8.dp),
        ) {
            Box(Modifier.padding(horizontal = 16.dp)) { header() }
            content()
        }
    }
}

/** Where a dialog's top sits, as a share of the window's height: its body is in the top third. */
private const val DIALOG_TOP = 0.15f

/** The width from which a sheet is a centred dialog, and that dialog's width (native-tablet-android D6). */
const val DIALOG_FROM_DP = 600
const val DIALOG_DP = 560

/**
 * Pull down to sync (`pull-to-sync`): a list pulled down from its top past the threshold asks
 * [onSync] once on release; the mark follows the pull (damped), stays while [syncing] and is
 * announced as [syncingLabel]. Under reduced motion the mark appears in place and does not turn.
 * It never reloads anything: the content keeps its state and scroll.
 */
@Composable
fun PullToSync(syncing: Boolean, onSync: () -> Unit, syncingLabel: String, modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    val kit = Kit.current
    val reduced = rememberReducedMotion()
    val density = LocalDensity.current
    var pull by remember { mutableFloatStateOf(0f) }
    val busy by rememberUpdatedState(syncing)
    val sync by rememberUpdatedState(onSync)
    val connection = remember(density) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                // Pushing back up first takes the pull back.
                if (pull > 0f && available.y < 0f) {
                    val back = maxOf(available.y, -with(density) { pull.dp.toPx() })
                    pull += with(density) { back.toDp().value }
                    return Offset(0f, back)
                }
                return Offset.Zero
            }

            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                // What the list could not scroll down at its top is the pull.
                if (source == NestedScrollSource.UserInput && available.y > 0f && !busy) {
                    pull += with(density) { available.y.toDp().value }
                    return Offset(0f, available.y)
                }
                return Offset.Zero
            }

            override suspend fun onPreFling(available: Velocity): Velocity {
                if (pull > 0f) {
                    if (Gestures.Pull.fires(Gestures.Pull.offset(pull)) && !busy) sync()
                    pull = 0f
                }
                return Velocity.Zero
            }
        }
    }
    val travel = Gestures.Pull.offset(pull)
    Box(modifier.nestedScroll(connection)) {
        content()
        if (travel > 0f || syncing) {
            val turning = syncing && !reduced
            val angle = if (turning) rememberInfiniteTransition(label = "sync").animateFloat(0f, 360f, infiniteRepeatable(tween(800, easing = LinearEasing)), label = "turn").value else travel / Gestures.Pull.THRESHOLD * 270f
            val y = if (reduced || syncing) Gestures.Pull.THRESHOLD / 2 else travel / 2
            val accent = kit.color("accent")
            Box(
                Modifier.align(Alignment.TopCenter).offset(y = y.dp).size(32.dp)
                    .background(kit.color("surface"), RoundedCornerShape(16.dp))
                    .semantics { if (syncing) { contentDescription = syncingLabel; liveRegion = LiveRegionMode.Polite } },
                contentAlignment = Alignment.Center,
            ) {
                Canvas(Modifier.size(18.dp).rotate(if (reduced) 0f else angle)) {
                    val sweep = if (syncing) 270f else (travel / Gestures.Pull.THRESHOLD).coerceAtMost(1f) * 270f
                    drawArc(accent, -90f, sweep, false, style = Stroke(2.dp.toPx(), cap = StrokeCap.Round))
                }
            }
        }
    }
}

