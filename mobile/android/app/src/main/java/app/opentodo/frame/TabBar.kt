package app.opentodo.frame

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.foundation.Image
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.opentodo.R
import app.opentodo.contract.ShellTab
import app.opentodo.kit.Kit
import app.opentodo.kit.Tokens

/** What the frame's tab bar shows (native-chrome-android D4): set from the channel, read by [FrameTabBar]. */
@Stable
class FrameUi {
    /** The frame draws the chrome and the page wants its bar (`chrome.shown`). */
    var shown by mutableStateOf(false)
    var minimised by mutableStateOf(false)
    var add by mutableStateOf(false)
    var tabs by mutableStateOf(DEFAULT_TABS)
    var inbox by mutableLongStateOf(0L)
    var today by mutableLongStateOf(0L)
    /** The tab whose list is open, if any. */
    var current by mutableStateOf<ShellTab?>(null)

    companion object {
        val DEFAULT_TABS = listOf(ShellTab.INBOX, ShellTab.TODAY, ShellTab.UPCOMING)

        /** The tab a route belongs to: the three lists, by their addresses. */
        fun tabOf(route: String): ShellTab? = when (route.substringBefore('?').substringBefore('#')) {
            "/" -> ShellTab.INBOX
            "/today" -> ShellTab.TODAY
            "/upcoming" -> ShellTab.UPCOMING
            else -> null
        }

        /** The bar's destinations: the person's order of the lists, Search last whatever the order. */
        fun order(tabs: List<ShellTab>?): List<ShellTab> =
            (tabs?.filter { it != ShellTab.SEARCH }?.distinct()?.takeIf { it.isNotEmpty() } ?: DEFAULT_TABS) + ShellTab.SEARCH
    }
}

private const val MAX_LABEL_SCALE = 1.5f

/** The size the bar chose for the names, in sp, on each tab's node: a test reads that all four share it. */
internal val TabLabelSize = androidx.compose.ui.semantics.SemanticsPropertyKey<Float>("TabLabelSize")
private val LABEL_INSET = 6.dp

/** The bar's height (a 56 dp tab and its 4 dp padding each side) and the 8 dp it floats above the bottom: the page keeps this room. */
const val TAB_BAR_ROOM_DP = 72

/**
 * The native tab bar (app-shell "Phone navigation", as `web/src/app/TabBar.tsx` draws it):
 * a capsule 12 dp in from the sides and 8 dp above the bottom, the current tab on a pill,
 * one accent dot where a list has open tasks, the names dropped while minimised, and the add
 * button beside it where the page offers quick add. Under reduced motion nothing minimises.
 */
@Composable
fun FrameTabBar(
    ui: FrameUi,
    reduceMotion: Boolean,
    onTap: (ShellTab) -> Unit,
    onHold: (ShellTab) -> Unit,
    onAdd: () -> Unit,
    modifier: Modifier = Modifier,
) {
    if (!ui.shown) return
    val kit = Kit.current
    val minimised = ui.minimised && !reduceMotion
    val barName = stringResource(R.string.frame_tabs)
    val tabs = FrameUi.order(ui.tabs)
    // Every name at one size: the largest at which each fits its tab (native-lists-polish D6).
    var room by remember { mutableIntStateOf(0) }
    val labelSize = sharedLabelSize(tabs.map { stringResource(labelOf(it)) }, room)
    Row(modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
        Row(
            Modifier.weight(1f)
                .shadow(8.dp, CircleShape)
                .clip(CircleShape)
                .background(kit.color(if (kit.dark) "raised" else "surface").copy(alpha = 0.9f))
                .border(1.dp, kit.color("borderSoft"), CircleShape)
                .padding(4.dp)
                .onSizeChanged { room = it.width }
                .semantics { paneTitle = barName; isTraversalGroup = true }
                .testTag("frame-tab-bar"),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            for (tab in tabs) {
                val active = tab == ui.current
                // The current tab's screen lists its tasks: no count there.
                val count = if (active) 0L else when (tab) { ShellTab.INBOX -> ui.inbox; ShellTab.TODAY -> ui.today; else -> 0L }
                Tab(tab, active, count, minimised, reduceMotion, labelSize, { onTap(tab) }, if (tab == ShellTab.INBOX || tab == ShellTab.TODAY) ({ onHold(tab) }) else null, Modifier.weight(1f))
            }
        }
        if (ui.add && !minimised) {
            Spacer(Modifier.width(8.dp))
            AddButton(onAdd)
        }
    }
}

@Composable
private fun Tab(tab: ShellTab, active: Boolean, count: Long, minimised: Boolean, reduceMotion: Boolean, labelSize: TextUnit, onTap: () -> Unit, onHold: (() -> Unit)?, modifier: Modifier) {
    val kit = Kit.current
    val haptic = LocalHapticFeedback.current
    val height by animateDpAsState(if (minimised) 40.dp else 56.dp, if (reduceMotion) snap() else tween(Tokens.Duration.UI), label = "tab")
    val label = stringResource(labelOf(tab))
    val name = if (count > 0) "$label, ${pluralStringResource(R.plurals.frame_tasks, count.toInt(), count.toInt())}" else label
    val tint = kit.color(if (active) "textStrong" else "muted")
    Column(
        // At least its height, taller under a large font scale so the name is never clipped.
        modifier.heightIn(min = height)
            .clip(CircleShape)
            .then(if (active) Modifier.background(kit.color("selected")) else Modifier)
            .combinedClickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = kit.ripple,
                onClick = onTap,
                onLongClick = onHold?.let { hold -> { haptic.performHapticFeedback(HapticFeedbackType.LongPress); hold() } },
            )
            // Room above and below inside the pill: its round ends never cut the name (200% font on a OnePlus 6).
            .padding(vertical = 6.dp)
            .testTag("frame-tab-${tab.wire}")
            .clearAndSetSemantics { contentDescription = name; role = Role.Tab; selected = active; this[TabLabelSize] = labelSize.value },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically),
    ) {
        Box {
            Image(painterResource(iconOf(tab)), null, Modifier.size(20.dp), colorFilter = ColorFilter.tint(tint))
            // Open tasks there: one accent dot on the icon, never a filled count; the name says the number.
            if (count > 0) Box(Modifier.align(Alignment.TopEnd).offset(x = 4.dp, y = (-2).dp).size(6.dp).clip(CircleShape).background(kit.color("accent")))
        }
        if (!minimised) {
            // The names grow with the font up to 1.5×, all at the size the bar chose; TalkBack reads
            // the whole name whatever the scale.
            val d = LocalDensity.current
            val style = kit.text(Tokens.Type.HINT, if (active) "textStrong" else "muted").copy(textAlign = TextAlign.Center, fontSize = labelSize)
            CompositionLocalProvider(LocalDensity provides Density(d.density, d.fontScale.coerceAtMost(MAX_LABEL_SCALE))) {
                // Inside the pill's round ends, which would cut the first and last letters and the descenders.
                BasicText(label, Modifier.padding(horizontal = LABEL_INSET), style = style, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/**
 * The names' one size, in the tabs' scaled density (font scale capped at [MAX_LABEL_SCALE]): the
 * largest step from the type's size down to its size at 100% at which every name fits a tab of
 * the bar's inner width [room] (px); at least the 100% size, so a name never shrinks below it.
 */
@Composable
private fun sharedLabelSize(labels: List<String>, room: Int): TextUnit {
    val kit = Kit.current
    val d = LocalDensity.current
    val scale = d.fontScale.coerceAtMost(MAX_LABEL_SCALE)
    val style = kit.text(Tokens.Type.HINT, "muted")
    val measurer = rememberTextMeasurer()
    return remember(labels, room, scale, style, d.density) {
        val max = style.fontSize
        val min = max / scale
        if (room <= 0 || labels.isEmpty()) return@remember min
        val gap = with(d) { 2.dp.toPx() }
        val inset = with(d) { (LABEL_INSET * 2).toPx() }
        val fits = (room - gap * (labels.size - 1)) / labels.size - inset
        val tabs = Density(d.density, scale)
        var size = max.value
        while (size > min.value) {
            val s = style.copy(fontSize = size.sp)
            if (labels.all { measurer.measure(it, s, maxLines = 1, softWrap = false, density = tabs).size.width <= fits }) break
            size -= 0.5f
        }
        size.coerceAtLeast(min.value).sp
    }
}

@Composable
private fun AddButton(onAdd: () -> Unit) {
    val kit = Kit.current
    val label = stringResource(R.string.frame_add_task)
    Box(
        Modifier.size(64.dp)
            .shadow(8.dp, CircleShape)
            .clip(CircleShape)
            .background(kit.color("accent"))
            .combinedClickable(interactionSource = remember { MutableInteractionSource() }, indication = kit.ripple, onClick = onAdd)
            .testTag("frame-add")
            .clearAndSetSemantics { contentDescription = label; role = Role.Button },
        contentAlignment = Alignment.Center,
    ) {
        Image(painterResource(R.drawable.ic_frame_add), null, Modifier.size(24.dp), colorFilter = ColorFilter.tint(kit.color("onAccent")))
    }
}

private fun labelOf(tab: ShellTab): Int = when (tab) {
    ShellTab.INBOX -> R.string.widget_inbox
    ShellTab.TODAY -> R.string.widget_today
    ShellTab.UPCOMING -> R.string.widget_upcoming
    ShellTab.SEARCH -> R.string.frame_search
}

private fun iconOf(tab: ShellTab): Int = when (tab) {
    ShellTab.INBOX -> R.drawable.ic_frame_inbox
    ShellTab.TODAY -> R.drawable.ic_frame_today
    ShellTab.UPCOMING -> R.drawable.ic_frame_upcoming
    ShellTab.SEARCH -> R.drawable.ic_frame_search
}
