package app.opentodo.surfaces.list

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.DragInteraction
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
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
import androidx.compose.foundation.layout.statusBarsPadding
import app.opentodo.contract.ShellListStripDay
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isAltPressed
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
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
import app.opentodo.contract.ShellSwipeSide
import app.opentodo.contract.ShellTaskIntent
import app.opentodo.contract.ShellRowView
import app.opentodo.kit.Check
import app.opentodo.kit.EmptyState
import app.opentodo.kit.Gestures
import app.opentodo.kit.Kit
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Glyph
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
import androidx.compose.ui.res.stringResource
import app.opentodo.R
import app.opentodo.contract.ShellTab
import app.opentodo.frame.FrameUi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.abs

/** The lists whose header has Search beside the menu: the three lists of the tab bar (as the web phone's bar). */
private val HEADER_SEARCH = setOf(ShellTab.INBOX, ShellTab.TODAY, ShellTab.UPCOMING)

/**
 * A native list (native-today-android D3, native-lists-android D6): the page header over the
 * light (the accent, or the list's own colour), Today's tiles or Upcoming's week, the cards, the
 * sections with their events and rows in a lazy list keyed by id, the empty state, the hold menu,
 * the header's menu and the undo toast. [bottom] is the room the frame's tab bar takes; [search],
 * given on a phone only, puts Search beside the menu on the tab bar's lists.
 */
@Composable
fun ListScreen(surface: ListSurface, bottom: Dp, modifier: Modifier = Modifier, search: (() -> Unit)? = null) {
    val kit = Kit.current
    val view = surface.view
    val list = rememberLazyListState()
    val haptic = rememberHaptics()
    val scope = rememberCoroutineScope()
    LaunchedEffect(surface) {
        while (true) {
            delay(1_000)
            surface.tick()
        }
    }
    val barShown by remember { derivedStateOf { list.firstVisibleItemIndex > 0 || list.firstVisibleItemScrollOffset > 120 } }
    // Read so a change of the overlay draws again.
    val revision = surface.revision
    val items = remember(view, revision, surface.opened, surface.closed, surface.order, surface.rowFolds) {
        view?.let { ListModel.items(it, surface.opened, surface.closed, surface.order, surface.rowFolds) { id, s -> surface.hides(id, s) } } ?: emptyList()
    }
    // The sections a row is dragged into from another (native-list-move).
    val across = remember(view) { view?.sections.orEmpty().filter { it.across == true && it.reorderable }.map { it.id }.toSet() }
    // While the list selects (native-list-select): the sections where ticked rows lift together.
    val together = remember(view) { view?.sections.orEmpty().filter { it.together == true && it.reorderable }.map { it.id }.toSet() }
    val selecting = surface.selecting
    // A row's drag (android-list-drag): followed by the list, dropped where its line shows.
    val drag = remember(surface) { ListDrag() }
    val dropAt by rememberUpdatedState { key: String ->
        val from = items.indexOfFirst { it.key == key }
        val moved = items.getOrNull(from) as? ListItem.Row
        val aim = if (moved != null) aimOf(list, items, key, drag.finger, across) else null
        if (moved != null && aim != null && surface.selecting) {
            // Ticked rows carried together: they gather where the row landed.
            val ids = surface.tickedIds(items)
            ListModel.gathered(items, from, aim, ids, across)?.let { g ->
                val own = items.mapNotNull { (it as? ListItem.Row)?.takeIf { r -> r.section == g.section }?.row?.id }
                if (g.ids != own) {
                    haptic("tick")
                    surface.gather(g, ids)
                }
            }
        } else if (moved != null && aim != null) ListModel.dropped(items, from, aim, across)?.let { (section, next) ->
            haptic("tick")
            surface.reorder(section, next, moved.row.id, across = section != moved.section)
        }
    }
    // Upcoming's week (calm-mobile): the chosen day, and the strip kept under the header once its
    // own place has scrolled away.
    var picked by remember(surface) { mutableStateOf<String?>(null) }
    val stripRoom = with(LocalDensity.current) { 80.dp.roundToPx() }
    val stripAt = items.indexOfFirst { it is ListItem.Strip }.let { if (it < 0) -1 else it + 1 }
    val pinStrip by remember(stripAt) { derivedStateOf { stripAt >= 0 && list.firstVisibleItemIndex > stripAt } }
    val pickDay: (ShellListStripDay) -> Unit = { d ->
        picked = d.id
        // The day's heading, after the title item; a folded day (a calm later one) opens (3.2).
        val heading = items.firstOrNull { it is ListItem.Heading && it.section.id == d.id } as ListItem.Heading?
        if (heading != null && !heading.open) surface.toggle(heading.section.id, folded = heading.section.folded == true, open = false)
        val at = if (heading != null) items.indexOf<ListItem>(heading) else -1
        // The heading lands under the strip, which stays at the top. The first day's heading follows
        // the strip itself: the strip goes to the top, the title wholly under the bar. Landing a
        // fixed height above that heading left the title half under the bar's buttons, with both
        // strips drawn at once (#4088).
        val strip = list.layoutInfo.visibleItemsInfo.firstOrNull { it.index == stripAt }?.size ?: stripRoom
        if (at >= 0) scope.launch {
            if (at == stripAt) list.animateScrollToItem(stripAt) else list.animateScrollToItem(at + 1, scrollOffset = -strip)
        }
    }
    // A glance card that names a section (Late: Earlier) opens it and scrolls to its heading, as
    // the web card does; tapping it when the section was already open did nothing (#4089).
    val goToSection: (String) -> Unit = { id ->
        val heading = items.firstOrNull { it is ListItem.Heading && it.section.id == id } as ListItem.Heading?
        if (heading != null && !heading.open) surface.toggle(id, folded = heading.section.folded == true, open = false)
        val at = if (heading != null) items.indexOf<ListItem>(heading) else -1
        if (at >= 0) scope.launch { list.animateScrollToItem(at + 1) }
    }
    // Rows take their own sideways drags first (drawer-follows-finger).
    val toDrawer = rememberDraggableState { d -> if (d > 0) surface.pulled() }
    Box(modifier.fillMaxSize().background(kit.color("canvas")).draggable(toDrawer, Orientation.Horizontal)) {
        PageGlow(Modifier.fillMaxWidth(), hue = hueColor(view?.hue))
        PullToSync(surface.syncing, surface::sync, view?.words?.syncing ?: "") {
            LazyColumn(Modifier.fillMaxSize().followsDrag(drag) { dropAt(it) }, state = list, contentPadding = PaddingValues(top = 48.dp, bottom = bottom + 72.dp + if (selecting) 56.dp else 0.dp)) {
                item(key = "title") { PageTitle(view?.title ?: "", lead = view?.subtitle, mark = hueColor(view?.mark)) }
                items(items, key = { it.key }, contentType = { it::class }) { item ->
                    val m = Modifier.animateItem().padding(horizontal = Tokens.Space.PAGE_GUTTER.dp)
                    when (item) {
                        is ListItem.Strip -> WeekStrip(item.days, m, picked, view?.words?.nothing, onDay = pickDay)
                        is ListItem.Events -> DayEvents(item.events, m)
                        is ListItem.Tiles -> Glance(item.tiles, m, onTap = { t -> t.route?.let(surface::open) ?: t.section?.let(goToSection) })
                        is ListItem.Card -> if (item.card.kind == ListModel.BRIEFING) {
                            // On the phone the briefing is the header's line, under the date (ListHeader).
                            BasicText(item.card.title, m.padding(start = 4.dp, bottom = 16.dp), style = kit.text(Tokens.Type.PROSE, "muted"))
                        } else CardRow(item.card, m) { item.card.route?.let(surface::open) }
                        is ListItem.Heading -> GroupHeading(
                            item.section, item.open, m,
                            onToggle = { surface.toggle(item.section.id, folded = item.section.folded == true, open = item.open) },
                            onAction = { item.section.actions?.firstOrNull()?.let { surface.act(it) } },
                            onMenu = { surface.openMenu(ListMenu.Section(item.section)) },
                            onAdd = item.section.add?.let { { surface.addWanted(item.section.id) } },
                            onSectionMenu = item.section.menu?.let { a -> { surface.act(a) } },
                        )
                        is ListItem.Hint -> BasicText(item.text, m.padding(vertical = 4.dp), style = kit.text(Tokens.Type.META, "muted"))
                        is ListItem.Row -> if (selecting) {
                            // A row while the list selects (native-list-select): its mark in place of the check, a tap
                            // ticks it; a ticked row of a section that takes ticked rows lifts and carries the others.
                            val on = surface.ticked?.contains(item.row.id) == true
                            val lifts = on && item.section in together
                            val indent = ((item.row.depth ?: 0L).coerceAtMost(4L).toInt() * 24).dp
                            Box(m.fillMaxWidth().clip(rowShape(item.first, item.last))
                                // A horizontal drag must not toggle selection. A held row still moves with the group.
                                .draggable(rememberDraggableState { }, Orientation.Horizontal, enabled = drag.key != item.key)
                                .graphicsLayer { alpha = if (drag.moving && drag.key == item.key) 0.3f else 1f }
                                .background(if (on || drag.key == item.key) kit.color("selected") else cardColor())
                                .padding(start = indent)) {
                                TaskRow(
                                    remember(item.row) { rowModel(item.row) }, onCheck = {}, onOpen = { surface.tick(item.row.id) },
                                    onHold = if (lifts) ({
                                        haptic("selection")
                                        drag.arm(item.key, topOf(list, item.key), true, menu = {}, size = sizeOf(list, item.key))
                                    }) else null,
                                    ticked = on,
                                )
                            }
                        } else SwipeRow(
                            item.row, m, rowShape(item.first, item.last), divider = !item.first,
                            onCheck = { ask ->
                                haptic(if (ask == Check.Ask.COMPLETE) "success" else "tick")
                                item.row.actions.firstOrNull { it.id == "complete" }?.let { surface.act(it, item.section) }
                            },
                            onOpen = { surface.open(item.row.route) },
                            onHold = {
                                haptic("selection")
                                drag.arm(item.key, topOf(list, item.key), item.reorderable, menu = { surface.openMenu(ListMenu.Row(item.row, item.section)) }, size = sizeOf(list, item.key))
                            },
                            onAction = { surface.act(it, item.section) },
                            onChoices = { surface.openMenu(ListMenu.Row(item.row.copy(actions = it), item.section)) },
                            held = drag.key == item.key,
                            lifted = drag.moving && drag.key == item.key,
                            open = item.open,
                            onFold = { surface.foldRow(item.row) },
                            selected = surface.openRoute == item.row.route,
                        )
                        is ListItem.More -> KitTextButton(view!!.words.more.replace("{count}", item.count.toString()), { surface.open(surface.route ?: "/today") }, m)
                        is ListItem.Empty -> EmptyState(item.empty.title, m, detail = item.empty.body)
                    }
                }
            }
            DragLayer(drag, list, items, across, bottom)
        }
        if (pinStrip) (items.getOrNull(stripAt - 1) as? ListItem.Strip)?.let { strip ->
            WeekStrip(
                strip.days,
                Modifier.align(Alignment.TopCenter).statusBarsPadding().padding(top = 48.dp).padding(horizontal = Tokens.Space.PAGE_GUTTER.dp),
                picked, view?.words?.nothing, pinned = true, onDay = pickDay,
            )
        }
        val select = view?.select
        if (selecting && select != null) {
            // The selection's header (native-list-select): how many are ticked, and Done.
            PageHeader(surface.selectTitle, true, Modifier.align(Alignment.TopCenter), leading = {
                Box(Modifier.size(Tokens.Size.HIT_TARGET.dp))
            }, trailing = {
                KitTextButton(select.done, { surface.select(false) })
            })
        } else PageHeader(view?.title ?: "", barShown, Modifier.align(Alignment.TopCenter), leading = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                view?.words?.drawer?.let { DrawerButton(it, surface::drawer) }
                // Search beside the menu on the tab bar's lists (app-shell "Phone navigation", #3793); the frame passes it on a phone only.
                if (search != null && FrameUi.tabOf(surface.route ?: "/today") in HEADER_SEARCH) SearchButton(stringResource(R.string.frame_search), search)
            }
        }, trailing = {
            // The header's own action before its menu: the Inbox's Process (native-lists-polish D1).
            view?.primary?.let { b -> PrimaryButton(b.label) { surface.open(b.route) } }
            if (!view?.menu.isNullOrEmpty()) MenuButton(view!!.words.menu) { surface.openMenu(ListMenu.Header) }
        })
        Column(
            Modifier.align(Alignment.BottomCenter).padding(start = 16.dp, end = 16.dp, bottom = bottom + 12.dp).widthIn(max = 480.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            surface.toast?.let { t ->
                UndoToast(t.message, view?.words?.undo ?: "", onUndo = { surface.undo(t) }, onGone = { surface.toastGone(t) })
            }
            if (selecting && select != null) SelectBar(select.actions, enabled = !surface.ticked.isNullOrEmpty()) { a -> surface.actOnTicked(a, items) }
        }
        when (val m = surface.menu) {
            is ListMenu.Row -> ActionSheet(m.row.title, m.row.actions, onDismiss = { surface.closeMenu() }) { a ->
                surface.closeMenu()
                surface.act(a, m.section)
            }
            is ListMenu.Section -> ActionSheet(m.section.actionsLabel ?: m.section.title ?: "", m.section.actions.orEmpty(), onDismiss = { surface.closeMenu() }) { a ->
                surface.closeMenu()
                surface.act(a)
            }
            ListMenu.Header -> if (view != null) ActionSheet(view.title, view.menu, onDismiss = { surface.closeMenu() }) { a ->
                surface.closeMenu()
                surface.act(a)
            }
            null -> {}
        }
    }
}

/**
 * The selection's bar (native-list-select): the view's buttons for the ticked rows, each its word, a
 * destructive one in red, on a floating card over the tab bar. Off while nothing is ticked.
 */
@Composable
private fun SelectBar(actions: List<ShellRowAction>, enabled: Boolean, onPick: (ShellRowAction) -> Unit) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.CONTROL.dp)
    Row(
        Modifier.fillMaxWidth()
            .graphicsLayer { alpha = if (enabled) 1f else 0.5f; shadowElevation = 8.dp.toPx(); this.shape = shape; clip = true }
            .background(kit.color("surface"))
            .border(1.dp, kit.color("border"), shape)
            .padding(horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        for (a in actions) {
            Box(
                Modifier.weight(1f).heightIn(min = Tokens.Size.HIT_TARGET.dp)
                    .clickable(remember(a.id) { MutableInteractionSource() }, kit.ripple, enabled = enabled, role = Role.Button) { onPick(a) },
                contentAlignment = Alignment.Center,
            ) {
                BasicText(
                    a.label,
                    style = kit.text(Tokens.Type.META, if (a.destructive == true) "danger" else "accent").copy(fontWeight = FontWeight.Medium),
                    maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

/** The keys a focused native row acts on itself, beyond Enter and the arrows (native-tablet-android D4). */
internal object RowKeys {
    fun action(key: Key): String? = when (key) {
        Key.Spacebar -> "complete"
        Key.Delete, Key.Backspace -> "delete"
        else -> null
    }
}

/** The row as the kit draws it, from the view's row. */
internal fun rowModel(row: ShellRowView): RowModel = RowModel(
    id = row.id,
    title = row.title,
    priority = row.priority.toInt(),
    done = row.done,
    wontDo = row.wontDo == true,
    waiting = row.waiting == true,
    facts = row.facts.map { f -> RowFact(f.kind, f.text, f.tone?.wire, f.color) },
    accessibleName = row.a11y,
    checkLabel = row.actions.firstOrNull { it.id == "complete" }?.label ?: "",
    actions = row.accessibleActions().map { RowAction(it.id, it.label) },
    readOnly = row.contextual == true || row.actions.isEmpty(),
    detailed = row.detailed == true,
    fullTitle = row.fullTitle == true,
    notes = row.notes,
)

/** Scope the web engine's intent to its row. Only an absent side uses the legacy gesture. */
private fun ShellRowView.choices(side: ShellSwipeSide?, fallback: String): List<ShellRowAction> {
    if (side == null) return listOfNotNull(actions.firstOrNull { it.id == fallback })
    return (listOfNotNull(side.primary) + side.more).map {
        ShellRowAction(it.id, it.label, destructive = it.destructive, task = ShellTaskIntent(it.action, listOf(id), sheet = it.sheet))
    }
}

private fun ShellRowView.accessibleActions(): List<ShellRowAction> {
    if (swipeLeft == null && swipeRight == null) return actions
    return (actions + choices(swipeLeft, "schedule") + choices(swipeRight, "complete")).distinctBy { it.id }
}

/** Logical dp, positive towards the end of the line. An unavailable first choice never promotes the next. */
internal class RowSwipes(private val row: ShellRowView) {
    private val left = row.choices(row.swipeLeft, "schedule")
    private val right = row.choices(row.swipeRight, "complete")
    fun side(distance: Float) = if (distance > 0) right else left
    private fun configured(distance: Float) = if (distance > 0) row.swipeRight else row.swipeLeft
    fun asks(distance: Float): Boolean {
        val settings = configured(distance) ?: return false
        if (abs(distance) < 48f) return false
        val primary = settings.primary ?: return settings.more.isNotEmpty()
        if (primary.destructive == true || primary.action == "delete") return true
        return settings.more.isNotEmpty() && abs(distance) < 96f
    }
    fun release(distance: Float): List<ShellRowAction> {
        if (asks(distance)) return side(distance)
        val threshold = if (configured(distance) == null) Gestures.Pull.THRESHOLD else 96f
        return if (abs(distance) >= threshold) side(distance).take(1) else emptyList()
    }
}

/** A short swipe can open the same native sheet as a hold, with just this side's choices. */
@Composable
private fun SwipeRow(
    row: ShellRowView,
    modifier: Modifier,
    shape: androidx.compose.ui.graphics.Shape,
    divider: Boolean,
    onCheck: (Check.Ask) -> Unit,
    onOpen: () -> Unit,
    onHold: () -> Unit,
    onAction: (ShellRowAction) -> Unit,
    onChoices: (List<ShellRowAction>) -> Unit,
    /** Held: tinted until the release (android-list-drag). */
    held: Boolean = false,
    /** Lifted by a drag: a faint stand-in stays in its place while the row follows the finger. */
    lifted: Boolean = false,
    open: Boolean? = null,
    /** The task shown in the tablet's detail pane (native-tablet-android D3). */
    selected: Boolean = false,
    onFold: () -> Unit = {},
) {
    val kit = Kit.current
    val reduced = rememberReducedMotion()
    val density = LocalDensity.current
    val direction = if (LocalLayoutDirection.current == LayoutDirection.Rtl) -1f else 1f
    val swipes = remember(row) { RowSwipes(row) }
    // The row follows the finger in step, and one settle brings it home after the release:
    // a snap queued behind the release used to cancel the settle and leave it half open (#3920).
    val offset = remember(row.id) { mutableFloatStateOf(0f) }
    val settle = remember(row.id) { arrayOfNulls<Job>(1) }
    val travel = remember(row.id) { floatArrayOf(0f) }
    val scope = rememberCoroutineScope()
    val release by rememberUpdatedState<(Float) -> Unit> { distance ->
        val choices = swipes.release(distance)
        if (swipes.asks(distance)) onChoices(choices) else choices.singleOrNull()?.let(onAction)
    }
    // onDragStopped also runs on cancellation. Only a normal Stop can dispatch a choice.
    val drags = remember(row.id) { MutableInteractionSource() }
    LaunchedEffect(drags) {
        drags.interactions.collect { drag ->
            if (drag is DragInteraction.Stop || drag is DragInteraction.Cancel) {
                val distance = travel[0]
                travel[0] = 0f
                if (drag is DragInteraction.Stop) release(distance)
                if (offset.floatValue == 0f) return@collect
                settle[0] = scope.launch {
                    animate(offset.floatValue, 0f, animationSpec = tween(Tokens.Duration.UI)) { v, _ -> offset.floatValue = v }
                }
            }
        }
    }
    val indent = ((row.depth ?: 0L).coerceAtMost(4L).toInt() * 24).dp
    Box(
        modifier.fillMaxWidth()
            .graphicsLayer { alpha = if (lifted) 0.3f else 1f }
            // A hardware keyboard on a focused row (native-tablet-android D4): Space completes, Delete
            // is the menu's delete; Enter opens (the row's click) and Up and Down move the focus.
            // Anything else, and any key with a modifier, goes on to the web app's shortcuts.
            .onPreviewKeyEvent { e ->
                if (e.isCtrlPressed || e.isAltPressed || e.isMetaPressed || e.isShiftPressed) return@onPreviewKeyEvent false
                val id = RowKeys.action(e.key) ?: return@onPreviewKeyEvent false
                val action = row.actions.firstOrNull { it.id == id } ?: return@onPreviewKeyEvent false
                if (e.type == KeyEventType.KeyUp) {
                    if (id == "complete") onCheck(if (row.done) Check.Ask.REOPEN else Check.Ask.COMPLETE) else onAction(action)
                }
                true
            }
            .clip(shape)
            .draggable(
                rememberDraggableState { d ->
                    val next = travel[0] + direction * d / density.density
                    travel[0] = if (swipes.side(next).isEmpty()) 0f else next
                    // Under reduced motion the row stays put; the release still acts.
                    if (!reduced) offset.floatValue = travel[0]
                },
                Orientation.Horizontal,
                // Consume horizontal drags even with both sides off, or the row gets a tap.
                enabled = !held,
                interactionSource = drags,
                onDragStarted = { settle[0]?.cancel(); travel[0] = offset.floatValue },
            ),
    ) {
        val o = offset.floatValue
        if (o != 0f) {
            val doing = swipes.side(o).firstOrNull()
            val color = when {
                doing?.destructive == true -> "danger"
                doing?.id == "complete" -> "success"
                else -> "accent"
            }
            Row(
                Modifier.matchParentSize().background(kit.color(color)).padding(horizontal = 20.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (o > 0) Arrangement.Start else Arrangement.End,
            ) {
                BasicText(doing?.label ?: "", style = kit.text(Tokens.Type.META, "onAccent").copy(fontWeight = FontWeight.Medium).let { s -> if (swipes.release(o).isNotEmpty()) s else s.copy(color = s.color.copy(alpha = 0.7f)) })
            }
        }
        val card = cardColor()
        val hairline = kit.color("borderSoft")
        Box(Modifier.graphicsLayer { translationX = direction * offset.floatValue * density.density }.background(if (held || selected) kit.color("selected") else card)
            // The line between rows of a card starts after the circle (FactRow's `inset-s-12`).
            // A subtask is indented inside the card, which stays whole (3.2: a padded card looked notched).
            .drawBehind { if (divider) drawLine(hairline, Offset((48.dp + indent).toPx(), 0f), Offset(size.width, 0f), 1.dp.toPx()) }
            .padding(start = indent)) {
            TaskRow(
                remember(row) { rowModel(row) }, onCheck = onCheck, onOpen = onOpen, onHold = onHold,
                onAction = { id -> row.accessibleActions().firstOrNull { it.id == id }?.let(onAction) },
                trailing = if (open != null) ({ FoldButton(open, row.fold?.let { if (open) it.collapse else it.expand } ?: "", onFold) }) else null,
            )
        }
    }
}

/** A part that stays web (design D4) as a compact card: its title and summary; a tap opens it. */
@Composable
private fun CardRow(card: ShellListCard, modifier: Modifier, onTap: () -> Unit) {
    val kit = Kit.current
    if (card.kind == "close-day") return CloseDay(card, modifier, onTap)
    if (card.kind == "habits") return HabitsRow(card, modifier, onTap)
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

/** Today's habits as one row (TodayHabitsRow, calm-mobile): "Habits", how many are kept, and a chevron; a tap opens Habits. */
@Composable
private fun HabitsRow(card: ShellListCard, modifier: Modifier, onTap: () -> Unit) {
    val kit = Kit.current
    Row(
        modifier.fillMaxWidth().padding(bottom = 12.dp)
            .clip(CARD_SHAPE)
            .background(cardColor())
            .let { if (card.route != null) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onTap) else it }
            .heightIn(min = 56.dp)
            .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(card.title, card.summary).joinToString(", ") }
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        BasicText(card.title, Modifier.weight(1f), style = kit.text(Tokens.Type.BODY, "textStrong").copy(fontWeight = FontWeight.SemiBold), maxLines = 1, overflow = TextOverflow.Ellipsis)
        card.summary?.let { BasicText(it, style = kit.text(Tokens.Type.BODY, "muted").copy(fontFeatureSettings = "tnum"), maxLines = 1) }
        Chevron(kit.color("faint"), Modifier.size(16.dp))
    }
}

/** The end of the day (`CloseDayRow`): a line, then what was closed and a small ☾ button at the end. */
@Composable
private fun CloseDay(card: ShellListCard, modifier: Modifier, onTap: () -> Unit) {
    val kit = Kit.current
    val line = kit.color("border")
    Row(
        modifier.fillMaxWidth().padding(top = 16.dp).padding(horizontal = 8.dp)
            .drawBehind { drawLine(line, Offset(0f, 0f), Offset(size.width, 0f), 1.dp.toPx()) }
            .padding(top = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Read with the button, not on its own.
        BasicText(card.summary ?: "", Modifier.weight(1f).clearAndSetSemantics {}, style = kit.text(Tokens.Type.META, "muted"), maxLines = 2)
        Row(
            Modifier.heightIn(min = Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                .let { if (card.route != null) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onTap) else it }
                .semantics(mergeDescendants = true) { contentDescription = listOfNotNull(card.title, card.summary).joinToString(", ") }
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            GlyphIcon(Glyph.MOON, kit.color("muted"), Modifier.size(14.dp))
            BasicText(card.title, style = kit.text(Tokens.Type.BODY, "text").copy(fontWeight = FontWeight.Medium), maxLines = 1)
        }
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
    ) { BasicText("•••", style = kit.text(Tokens.Type.META, "muted")) }
}

/** The header's own action (the Inbox's Process): a quiet pill with the web phone bar's icon and word. */
@Composable
private fun PrimaryButton(label: String, onClick: () -> Unit) {
    val kit = Kit.current
    // A large text size keeps the icon alone, so the title and the menu keep their room (as the web bar's `@max-[21rem]`).
    val iconOnly = LocalDensity.current.fontScale > 1.3f
    Row(
        Modifier.heightIn(min = Tokens.Size.HIT_TARGET.dp).padding(vertical = 6.dp).clip(CircleShape).background(kit.color("raised"))
            .border(1.dp, kit.color("border"), CircleShape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .then(if (iconOnly) Modifier.semantics { contentDescription = label } else Modifier)
            .padding(horizontal = if (iconOnly) 10.dp else 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        GlyphIcon(Glyph.INBOX, kit.color("text"), Modifier.size(16.dp))
        if (!iconOnly) BasicText(label, style = kit.text(Tokens.Type.META, "text").copy(fontWeight = FontWeight.Medium), maxLines = 1)
    }
}

/** A parent's chevron (PhoneRow's fold): down while its subtasks show, right while folded; its name says what a tap does. */
@Composable
private fun FoldButton(open: Boolean, label: String, onClick: () -> Unit) {
    val kit = Kit.current
    Box(
        Modifier.size(width = 44.dp, height = Tokens.Size.HIT_TARGET.dp).clip(CircleShape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .semantics {
                contentDescription = label
                if (open) collapse { onClick(); true } else expand { onClick(); true }
            },
        contentAlignment = Alignment.Center,
    ) { Chevron(kit.color("muted"), Modifier.size(14.dp).rotate(if (open) 90f else 0f)) }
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
