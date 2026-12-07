package app.opentodo.surfaces.today

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.zIndex
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.opentodo.contract.ShellListCard
import app.opentodo.contract.ShellListTile
import app.opentodo.contract.ShellListTone
import app.opentodo.contract.ShellRowAction
import app.opentodo.contract.ShellRowView
import app.opentodo.kit.Check
import app.opentodo.kit.EmptyState
import app.opentodo.kit.Gestures
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTextButton
import app.opentodo.kit.PageGlow
import app.opentodo.kit.PageHeader
import app.opentodo.kit.PageTitle
import app.opentodo.kit.PullToSync
import app.opentodo.kit.RowAction
import app.opentodo.kit.RowFact
import app.opentodo.kit.RowModel
import app.opentodo.kit.SectionHeader
import app.opentodo.kit.Sheet
import app.opentodo.kit.TaskRow
import app.opentodo.kit.Tokens
import app.opentodo.kit.UndoToast
import app.opentodo.kit.rememberHaptics
import app.opentodo.kit.rememberReducedMotion
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs

/**
 * The native Today (native-today-android D3): the page header over the accent light, the tiles,
 * the cards, the sections and their rows in a lazy list keyed by id, the empty state, the hold
 * menu, the header's menu and the undo toast. [bottom] is the room the frame's tab bar takes.
 */
@Composable
fun TodayScreen(surface: TodaySurface, bottom: Dp, modifier: Modifier = Modifier) {
    val kit = Kit.current
    val view = surface.view
    val list = rememberLazyListState()
    var menuFor by remember { mutableStateOf<Pair<ShellRowView, String>?>(null) }
    var headerMenu by remember { mutableStateOf(false) }
    val haptic = rememberHaptics()
    LaunchedEffect(surface) {
        while (true) {
            delay(1_000)
            surface.tick()
        }
    }
    val barShown by remember { derivedStateOf { list.firstVisibleItemIndex > 0 || list.firstVisibleItemScrollOffset > 120 } }
    // Read so a change of the overlay draws again.
    val revision = surface.revision
    val items = remember(view, revision, surface.opened, surface.closed, surface.order) {
        view?.let { TodayModel.items(it, surface.opened, surface.closed, surface.order) { id, s -> surface.hides(id, s) } } ?: emptyList()
    }
    Box(modifier.fillMaxSize().background(kit.color("canvas"))) {
        PageGlow(Modifier.fillMaxWidth())
        PullToSync(surface.syncing, surface::sync, view?.words?.syncing ?: "") {
            LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(top = 48.dp, bottom = bottom + 72.dp)) {
                item(key = "title") { PageTitle(view?.title ?: "", lead = view?.subtitle) }
                items(items, key = { it.key }, contentType = { it::class }) { item ->
                    val m = Modifier.animateItem().padding(horizontal = Tokens.Space.PAGE_GUTTER.dp)
                    when (item) {
                        is TodayItem.Tiles -> Tiles(item.tiles, m, onTap = { t -> t.route?.let(surface::open) ?: t.section?.let { s -> surface.toggle(s, folded = true, open = false) } })
                        is TodayItem.Card -> CardRow(item.card, m) { item.card.route?.let(surface::open) }
                        is TodayItem.Heading -> Heading(item, m, surface)
                        is TodayItem.Hint -> BasicText(item.text, m.padding(vertical = 4.dp), style = kit.text(Tokens.Type.META, "muted"))
                        is TodayItem.Row -> SwipeRow(
                            item.row, m,
                            onCheck = { ask ->
                                haptic(if (ask == Check.Ask.COMPLETE) "success" else "tick")
                                item.row.actions.firstOrNull { it.id == "complete" }?.let { surface.act(it, item.section) }
                            },
                            onOpen = { surface.open(item.row.route) },
                            onHold = { menuFor = item.row to item.section },
                            onLift = { haptic("selection") },
                            onAction = { id -> item.row.actions.firstOrNull { it.id == id }?.let { surface.act(it, item.section) } },
                            reorderable = item.reorderable,
                            onDrop = { steps ->
                                val ids = items.filterIsInstance<TodayItem.Row>().filter { it.section == item.section }.map { it.row.id }
                                TodayModel.moved(ids, item.row.id, steps)?.let { next ->
                                    haptic("tick")
                                    surface.reorder(item.section, next, item.row.id)
                                }
                            },
                        )
                        is TodayItem.More -> KitTextButton(view!!.words.more.replace("{count}", item.count.toString()), { surface.open("/today") }, m)
                        is TodayItem.Empty -> EmptyState(item.empty.title, m, detail = item.empty.body)
                    }
                }
            }
        }
        PageHeader(view?.title ?: "", barShown, Modifier.align(Alignment.TopCenter), trailing = {
            if (!view?.menu.isNullOrEmpty()) MenuButton(view!!.words.menu) { headerMenu = true }
        })
        surface.toast?.let { t ->
            UndoToast(
                t.message, view?.words?.undo ?: "", onUndo = { surface.undo(t) }, onGone = { surface.toastGone(t) },
                Modifier.align(Alignment.BottomCenter).padding(start = 16.dp, end = 16.dp, bottom = bottom + 12.dp).widthIn(max = 480.dp),
            )
        }
        menuFor?.let { (row, section) ->
            ActionSheet(row.title, row.actions, onDismiss = { menuFor = null }) { a ->
                menuFor = null
                surface.act(a, section)
            }
        }
        if (headerMenu && view != null) {
            ActionSheet(view.title, view.menu, onDismiss = { headerMenu = false }) { a ->
                headerMenu = false
                surface.act(a)
            }
        }
    }
}

/** The row as the kit draws it, from the view's row. */
internal fun rowModel(row: ShellRowView): RowModel = RowModel(
    id = row.id,
    title = row.title,
    priority = row.priority.toInt(),
    done = row.done,
    facts = row.facts.map { f -> RowFact(f.kind, f.text, f.tone?.wire, null) },
    accessibleName = row.a11y,
    checkLabel = row.actions.firstOrNull { it.id == "complete" }?.label ?: "",
    actions = row.actions.map { RowAction(it.id, it.label) },
    readOnly = row.contextual == true,
)

/**
 * A row that swipes (phone-ui row swipes): right completes, left schedules, each past the reveal
 * distance; a hold opens its menu. Under reduced motion it does not follow the finger, and the
 * release still acts, and the same actions stay in the menu and the screen reader's actions.
 */
@Composable
private fun SwipeRow(
    row: ShellRowView,
    modifier: Modifier,
    onCheck: (Check.Ask) -> Unit,
    onOpen: () -> Unit,
    onHold: () -> Unit,
    onAction: (String) -> Unit,
    reorderable: Boolean,
    onDrop: (Int) -> Unit,
    onLift: () -> Unit,
) {
    val kit = Kit.current
    val reduced = rememberReducedMotion()
    val density = LocalDensity.current
    val reveal = with(density) { Gestures.Pull.THRESHOLD.dp.toPx() }
    val offset = remember(row.id) { Animatable(0f) }
    val travel = remember(row.id) { floatArrayOf(0f) }
    val scope = rememberCoroutineScope()
    val right = row.actions.firstOrNull { it.id == "complete" }
    val left = row.actions.firstOrNull { it.id == "schedule" }
    val indent = ((row.depth ?: 0L).coerceAtMost(4L).toInt() * 24).dp
    // A hold tints the row; releasing opens its menu, a move after the hold drags it (app-shell's
    // coarse-pointer rows; reorderable sections only). The row's own long click takes the rest of
    // the touch, so the finger is followed in the Initial pass, before it.
    var held by remember(row.id) { mutableStateOf(false) }
    var lift by remember(row.id) { mutableStateOf<Float?>(null) }
    var height by remember { mutableStateOf(1) }
    val slop = with(density) { 8.dp.toPx() }
    Box(
        modifier.fillMaxWidth().padding(start = indent)
            .onSizeChanged { height = it.height.coerceAtLeast(1) }
            .zIndex(if (lift != null) 1f else 0f)
            .graphicsLayer {
                translationY = lift ?: 0f
                if (lift != null) { shadowElevation = 8.dp.toPx(); shape = RoundedCornerShape(Tokens.Radius.CONTROL.dp) }
            }
            .pointerInput(row.id, reorderable) {
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                    var start: Float? = null
                    while (true) {
                        val c = awaitPointerEvent(PointerEventPass.Initial).changes.firstOrNull { it.id == down.id } ?: break
                        // On screen, the finger is where the row's layer puts it plus the layer's lift.
                        val y = c.position.y + (lift ?: 0f)
                        if (held && start == null) start = y
                        if (!c.pressed) {
                            val dy = start?.let { y - it } ?: 0f
                            if (held) { if (reorderable && abs(dy) >= slop) onDrop(Math.round(dy / height)) else onHold() }
                            held = false
                            lift = null
                            break
                        }
                        if (held && reorderable && start != null) lift = y - start
                    }
                }
            }
            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .draggable(
                rememberDraggableState { d ->
                    val next = travel[0] + d
                    if ((next > 0 && right != null) || (next < 0 && left != null) || next == 0f) {
                        travel[0] = next
                        // Under reduced motion the row stays put; the release still acts.
                        if (!reduced) scope.launch { offset.snapTo(next) }
                    }
                },
                Orientation.Horizontal,
                onDragStarted = { travel[0] = 0f },
                onDragStopped = {
                    val o = travel[0]
                    travel[0] = 0f
                    when {
                        o >= reveal && right != null -> onAction(right.id)
                        o <= -reveal && left != null -> onAction(left.id)
                    }
                    offset.animateTo(0f, tween(Tokens.Duration.UI))
                },
            ),
    ) {
        val o = offset.value
        if (o != 0f) {
            val doing = if (o > 0) right else left
            Row(
                Modifier.matchParentSize().background(kit.color(if (o > 0) "success" else "accent")).padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (o > 0) Arrangement.Start else Arrangement.End,
            ) {
                BasicText(doing?.label ?: "", style = kit.text(Tokens.Type.META, "onAccent").copy(fontWeight = FontWeight.Medium).let { s -> if (abs(o) >= reveal) s else s.copy(color = s.color.copy(alpha = 0.7f)) })
            }
        }
        Box(Modifier.graphicsLayer { translationX = offset.value }.background(kit.color(if (held) "selected" else "canvas"))) {
            TaskRow(rowModel(row), onCheck = onCheck, onOpen = onOpen, onAction = onAction, onHold = { held = true; onLift() })
        }
    }
}

@Composable
private fun Heading(item: TodayItem.Heading, modifier: Modifier, surface: TodaySurface) {
    val s = item.section
    val action = s.actions?.firstOrNull()
    Column(modifier.padding(top = 12.dp).clickable(remember { MutableInteractionSource() }, indication = null) {
        surface.toggle(s.id, folded = s.folded == true, open = item.open)
    }) {
        SectionHeader(
            s.title ?: "",
            count = s.count?.toInt(),
            action = if (item.open) action?.label else null,
            onAction = { action?.let { surface.act(it) } },
        )
    }
}

/** The glance's tiles in one row (phone-delight D10): each a button with its words. */
@Composable
private fun Tiles(tiles: List<ShellListTile>, modifier: Modifier, onTap: (ShellListTile) -> Unit) {
    val kit = Kit.current
    // At a large font scale three tiles side by side cut their words: they stack, whole (2.5).
    val stacked = LocalDensity.current.fontScale > STACK_SCALE
    @Composable
    fun Tile(t: ShellListTile, m: Modifier) {
        Column(
            m.heightIn(min = 56.dp)
                .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                .background(kit.color("surface"))
                .border(1.dp, kit.color("borderSoft"), RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { onTap(t) }
                .semantics(mergeDescendants = true) { contentDescription = t.a11y }
                .padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            val lines = if (stacked) 2 else 1
            BasicText(t.label, style = kit.text(Tokens.Type.HINT, if (t.kind == "late") "danger" else "muted"), maxLines = lines, overflow = TextOverflow.Ellipsis)
            val value = t.detail?.let { d -> if (t.value.isEmpty()) d else "${t.value} $d" } ?: t.value
            BasicText(value, style = kit.text(Tokens.Type.BODY, "textStrong").copy(fontWeight = FontWeight.Medium, fontFeatureSettings = "tnum"), maxLines = lines, overflow = TextOverflow.Ellipsis)
        }
    }
    if (stacked) {
        Column(modifier.fillMaxWidth().padding(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (t in tiles) Tile(t, Modifier.fillMaxWidth())
        }
    } else {
        Row(modifier.fillMaxWidth().padding(bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            for (t in tiles) Tile(t, Modifier.weight(1f))
        }
    }
}

/** Above this font scale the tiles stack. */
private const val STACK_SCALE = 1.3f

/** A part that stays web (design D4) as a compact card: its title and summary; a tap opens it. */
@Composable
private fun CardRow(card: ShellListCard, modifier: Modifier, onTap: () -> Unit) {
    val kit = Kit.current
    val tone = when (card.tone) {
        ShellListTone.DANGER -> "danger"
        ShellListTone.ACCENT -> "accent"
        else -> "muted"
    }
    val tappable = card.route != null
    Row(
        modifier.fillMaxWidth().padding(vertical = 4.dp)
            .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .background(kit.color(if (card.kind == "event") "canvas" else "surface"))
            .border(1.dp, kit.color("borderSoft"), RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .let { if (tappable) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onTap) else it }
            .heightIn(min = 44.dp)
            .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(card.title, card.summary).joinToString(", ") }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        BasicText(card.title, Modifier.weight(1f), style = kit.text(Tokens.Type.BODY, "text"), maxLines = 2, overflow = TextOverflow.Ellipsis)
        card.summary?.let { BasicText(it, style = kit.text(Tokens.Type.META, tone), maxLines = 1) }
    }
}

@Composable
private fun MenuButton(label: String, onClick: () -> Unit) {
    val kit = Kit.current
    Box(
        Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { BasicText("•••", style = kit.text(Tokens.Type.META, "text")) }
}

/** A list of actions in a sheet: the hold menu and the header's menu. Destructive ones in the danger colour. */
@Composable
private fun ActionSheet(title: String, actions: List<ShellRowAction>, onDismiss: () -> Unit, onPick: (ShellRowAction) -> Unit) {
    val kit = Kit.current
    Sheet(onDismiss, header = {
        BasicText(title, Modifier.padding(horizontal = 20.dp, vertical = 8.dp).semantics { heading() }, style = kit.text(Tokens.Type.TITLE, "textStrong"), maxLines = 2, overflow = TextOverflow.Ellipsis)
    }) {
        Column(Modifier.fillMaxWidth().padding(bottom = 16.dp)) {
            for (a in actions) {
                BasicText(
                    a.label,
                    Modifier.fillMaxWidth().heightIn(min = Tokens.Size.HIT_TARGET.dp)
                        .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { onPick(a) }
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    style = kit.text(Tokens.Type.PROSE, if (a.destructive == true) "danger" else "text"),
                )
            }
        }
    }
}
