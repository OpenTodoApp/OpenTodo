package app.opentodo.surfaces.list

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.lazy.LazyListItemInfo
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import app.opentodo.kit.Kit
import app.opentodo.kit.TaskRow
import app.opentodo.kit.Tokens
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * A row's drag in a native list (android-list-drag). A hold on a row arms it; a move then lifts
 * it under the finger while a line shows where it lands, or another section's heading lights up
 * when it takes the row; the list scrolls while the finger is near its top or bottom edge; the
 * release drops it there. A release without a move opens the row's menu. The finger is followed
 * by the list itself, not the row, so the drag lives on when the row scrolls away.
 */
@Stable
internal class ListDrag {
    /** The finger's height in the list, while one is down. */
    var finger by mutableFloatStateOf(0f)
    /** The held row's key, from the hold to the release. */
    var key by mutableStateOf<String?>(null)
        private set
    /** Whether the held row has moved, and so is being dragged. */
    var moving by mutableStateOf(false)
        private set
    /** Where the finger holds the row: its distance from the row's top. */
    var grab by mutableFloatStateOf(0f)
        private set
    /** The held row's height in the list, so the lifted copy is exactly as tall (#3843); 0 when unknown. */
    var size by mutableFloatStateOf(0f)
        private set
    private var pressed = false
    private var start = 0f
    private var reorderable = false
    private var menu: () -> Unit = {}

    /**
     * A hold on the row [key] whose top is at [top]: a move after it drags it when [reorderable];
     * a release opens [menu]. A hold with no finger down (the screen reader's) opens the menu at once.
     */
    fun arm(key: String, top: Float?, reorderable: Boolean, menu: () -> Unit, size: Float = 0f) {
        if (!pressed) return menu()
        this.key = key
        this.size = size
        this.reorderable = reorderable
        this.menu = menu
        start = finger
        grab = top?.let { finger - it } ?: 0f
        moving = false
    }

    /** The finger moved to [y]; true while a held row takes the touch. */
    fun moved(y: Float, slop: Float): Boolean {
        finger = y
        if (key == null) return false
        if (!moving && reorderable && abs(y - start) >= slop) moving = true
        return true
    }

    fun down(y: Float) {
        pressed = true
        finger = y
    }

    /** The finger left: [drop] when the row moved, else its menu. */
    fun up(drop: (String) -> Unit) {
        pressed = false
        val k = key ?: return
        val wasMoving = moving
        key = null
        moving = false
        if (wasMoving) drop(k) else menu()
    }
}

/** The list follows the finger for [drag] before its rows and its own scrolling do, and keeps the touch while a row is held. */
internal fun Modifier.followsDrag(drag: ListDrag, onDrop: (String) -> Unit): Modifier = this.pointerInput(drag) {
    val slop = 8.dp.toPx()
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
        drag.down(down.position.y)
        try {
            while (true) {
                val e = awaitPointerEvent(PointerEventPass.Initial)
                val c = e.changes.firstOrNull { it.id == down.id } ?: break
                if (drag.moved(c.position.y, slop)) e.changes.forEach { it.consume() }
                if (!c.pressed) break
            }
        } finally {
            drag.up(onDrop)
        }
    }
}

/** The top of [info] in the list's own coordinates. */
private fun LazyListState.top(info: LazyListItemInfo): Float = (info.offset - layoutInfo.viewportStartOffset).toFloat()

/** Where the row [key] would land with the finger at [y]: the item under it, in its upper or lower half. */
internal fun aimOf(list: LazyListState, items: List<ListItem>, key: String, y: Float, across: Set<String>): ListModel.Aim? {
    val from = items.indexOfFirst { it.key == key }
    if (from < 0) return null
    // The list's first item is the page title; the items follow it.
    val seen = list.layoutInfo.visibleItemsInfo.filter { it.index >= 1 && it.index - 1 <= items.lastIndex }
    if (seen.isEmpty()) return null
    val hit = seen.firstOrNull { y >= list.top(it) && y < list.top(it) + it.size } ?: if (y < list.top(seen.first())) seen.first() else seen.last()
    return ListModel.aim(items, from, hit.index - 1, y >= list.top(hit) + hit.size / 2f, across)
}

/** The top of the row [key] in the list, when it is on screen. */
internal fun topOf(list: LazyListState, key: String): Float? = list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == key }?.let { list.top(it) }

/** The height of the row [key] in the list, or 0 when it is not laid out. */
internal fun sizeOf(list: LazyListState, key: String): Float = list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == key }?.size?.toFloat() ?: 0f

/**
 * What a drag draws over the list (android-list-drag): the line where the row lands, or the
 * heading that takes it, and the row under the finger; and the list's scrolling near its edges.
 * [bottom] is the room the tab bar takes.
 */
@Composable
internal fun BoxScope.DragLayer(drag: ListDrag, list: LazyListState, items: List<ListItem>, across: Set<String>, bottom: Dp) {
    val kit = Kit.current
    val density = LocalDensity.current
    val now by rememberUpdatedState(items)
    val key = drag.key
    if (!drag.moving || key == null) return
    val aim by remember(list, across, key) { derivedStateOf { aimOf(list, now, key, drag.finger, across) } }
    // Near the top (under the header) or the bottom (over the tab bar) the list scrolls, faster deeper in.
    val top = with(density) { 48.dp.toPx() } + WindowInsets.statusBars.getTop(density)
    val edge = with(density) { 72.dp.toPx() }
    val fastest = with(density) { 16.dp.toPx() }
    val low = with(density) { bottom.toPx() }
    val speed = { y: Float ->
        val height = list.layoutInfo.viewportSize.height
        when {
            y < top + edge -> -fastest * ((top + edge - y) / edge).coerceIn(0f, 1f)
            y > height - low - edge -> fastest * ((y - (height - low - edge)) / edge).coerceIn(0f, 1f)
            else -> 0f
        }
    }
    // Frames are asked for only while the finger is at an edge the list can still scroll past, so the list rests otherwise.
    val toward by remember(list) { derivedStateOf { speed(drag.finger).let { if (it < 0f && list.canScrollBackward) -1 else if (it > 0f && list.canScrollForward) 1 else 0 } } }
    LaunchedEffect(toward) {
        if (toward == 0) return@LaunchedEffect
        while (true) {
            withFrameNanos { }
            val v = speed(drag.finger)
            if ((v < 0f && !list.canScrollBackward) || (v > 0f && !list.canScrollForward) || v == 0f) break
            list.scrollBy(v)
        }
    }
    val accent = kit.color("accent")
    when (val a = aim) {
        is ListModel.Aim.Line -> {
            // Above the item after the gap, or under the one before it.
            val info = list.layoutInfo
            val y = info.visibleItemsInfo.firstOrNull { it.index == a.gap + 1 }?.let { list.top(it) }
                ?: info.visibleItemsInfo.firstOrNull { it.index == a.gap }?.let { list.top(it) + it.size }
            if (y != null) Box(
                Modifier.offset { IntOffset(0, (y - with(density) { 1.5.dp.toPx() }).roundToInt()) }
                    .padding(horizontal = Tokens.Space.PAGE_GUTTER.dp).fillMaxWidth().height(3.dp)
                    .clip(CircleShape).background(accent).clearAndSetSemantics {},
            )
        }
        is ListModel.Aim.Into -> list.layoutInfo.visibleItemsInfo.firstOrNull { it.key == "head:${a.section}" }?.let { h ->
            Box(
                Modifier.offset { IntOffset(0, list.top(h).roundToInt()) }
                    .padding(horizontal = Tokens.Space.PAGE_GUTTER.dp).fillMaxWidth().height(with(density) { h.size.toDp() })
                    .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                    .background(accent.copy(alpha = 0.12f))
                    .border(2.dp, accent, RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                    .clearAndSetSemantics {},
            )
        }
        null -> {}
    }
    // The row itself, lifted under the finger.
    val row = items.firstOrNull { it.key == key } as? ListItem.Row ?: return
    val indent = ((row.row.depth ?: 0L).coerceAtMost(4L).toInt() * 24).dp
    Box(
        Modifier.zIndex(2f)
            .offset { IntOffset(0, (drag.finger - drag.grab).roundToInt()) }
            .padding(horizontal = Tokens.Space.PAGE_GUTTER.dp).fillMaxWidth()
            // As tall as the held row: never the list's whole height (#3843).
            .then(if (drag.size > 0f) Modifier.height(with(density) { drag.size.toDp() }) else Modifier)
            .graphicsLayer { shadowElevation = 8.dp.toPx(); shape = CARD_SHAPE; clip = true }
            .background(kit.color("selected"))
            .clearAndSetSemantics {}
            .padding(start = indent),
    ) {
        TaskRow(remember(row.row) { rowModel(row.row) }, onCheck = {}, onOpen = {})
    }
}
