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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.unit.dp
import app.opentodo.R
import app.opentodo.contract.ShellBarIcon
import app.opentodo.contract.ShellBarItem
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
    /** The bar ends with Projects (calm-mobile D2): false only for a web app whose `chrome` does not say so. */
    var projects by mutableStateOf(true)
    /** The frame draws the tablet layout, whose rail has Search: the lists' headers then leave it out. */
    var tablet by mutableStateOf(false)
    /** The person's places (tab-bar-places D6): null while the web app sends none, then [tabs] and Projects. */
    var bar by mutableStateOf<List<ShellBarItem>?>(null)
    /** The id of the place whose screen is open, from `navigated.barItem`. */
    var barItem by mutableStateOf<String?>(null)

    /** What the bar draws: the person's places, else the built-in tabs (see [order]). */
    fun entries(): List<FrameEntry> = bar?.takeIf { it.isNotEmpty() }?.map { b ->
        val tab = ShellTab.fromWire(b.id)?.takeIf { it != ShellTab.SEARCH }
        FrameEntry(b.id, tab, iconOf(b.icon, tab), b.name, b.id == barItem)
    } ?: order(tabs, projects).map { FrameEntry(it.wire, it, iconOf(it), null, it == current) }

    /** The count a place shows: open tasks of the Inbox and Today, none on the place that is open. */
    fun countOf(e: FrameEntry): Long = if (e.active) 0L else when (e.tab) { ShellTab.INBOX -> inbox; ShellTab.TODAY -> today; else -> 0L }

    companion object {
        val DEFAULT_TABS = listOf(ShellTab.INBOX, ShellTab.TODAY, ShellTab.UPCOMING)

        /** The tab a route belongs to: the three lists by their addresses, and Projects with a project's page. */
        fun tabOf(route: String): ShellTab? = route.substringBefore('?').substringBefore('#').let { path ->
            when {
                path == "/" -> ShellTab.INBOX
                path == "/today" -> ShellTab.TODAY
                path == "/upcoming" -> ShellTab.UPCOMING
                path == "/projects" || path.startsWith("/project/") -> ShellTab.PROJECTS
                else -> null
            }
        }

        /** The count a tab shows: open tasks of the Inbox and Today, none on the tab that is open (its screen lists them). */
        fun countOf(tab: ShellTab, current: ShellTab?, inbox: Long, today: Long): Long =
            if (tab == current) 0L else when (tab) { ShellTab.INBOX -> inbox; ShellTab.TODAY -> today; else -> 0L }

        /**
         * The bar's destinations: the person's order of the lists, then Projects (calm-mobile D2);
         * on a web app from before it, Search in its place, as that web app has no Search of its own.
         */
        fun order(tabs: List<ShellTab>?, projects: Boolean = true): List<ShellTab> =
            (tabs?.filter { it != ShellTab.SEARCH && it != ShellTab.PROJECTS }?.distinct()?.takeIf { it.isNotEmpty() } ?: DEFAULT_TABS) +
                (if (projects) ShellTab.PROJECTS else ShellTab.SEARCH)
    }
}

/**
 * One tab of the bar (tab-bar-places): a built-in [tab], whose tap and hold are the `tab` intent and
 * whose name is the app's own, or another place of the person's bar, whose tap is the `item` intent
 * and whose [name] the web app sends.
 */
data class FrameEntry(val id: String, val tab: ShellTab?, val icon: Int, val name: String?, val active: Boolean)

/** The bar's height (a 56 dp tab and its 4 dp padding each side) and the 8 dp it floats above the bottom: the page keeps this room. */
const val TAB_BAR_ROOM_DP = 72

/**
 * The native tab bar (app-shell "Phone navigation", as `web/src/app/TabBar.tsx` draws it):
 * a capsule 12 dp in from the sides and 8 dp above the bottom, four icons (calm-mobile D2: the
 * name is the tab's spoken name), the current one in the accent on a raised pill, one accent
 * dot where a list has open tasks, shorter while minimised, and the add button beside it where
 * the page offers quick add. Under reduced motion nothing minimises.
 */
@Composable
fun FrameTabBar(
    ui: FrameUi,
    reduceMotion: Boolean,
    onTap: (ShellTab) -> Unit,
    onHold: (ShellTab) -> Unit,
    onAdd: () -> Unit,
    modifier: Modifier = Modifier,
    onItem: (String) -> Unit = {},
) {
    if (!ui.shown) return
    val kit = Kit.current
    val minimised = ui.minimised && !reduceMotion
    val barName = stringResource(R.string.frame_tabs)
    val entries = ui.entries()
    Row(modifier.fillMaxWidth().padding(start = 12.dp, end = 12.dp, bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
        Row(
            Modifier.weight(1f)
                .shadow(8.dp, CircleShape)
                .clip(CircleShape)
                .background(kit.color(if (kit.dark) "raised" else "surface").copy(alpha = 0.9f))
                .border(1.dp, kit.color("borderSoft"), CircleShape)
                .padding(4.dp)
                .semantics { paneTitle = barName; isTraversalGroup = true }
                .testTag("frame-tab-bar"),
            horizontalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            for (e in entries) {
                // The current tab's screen lists its tasks: no count there.
                val tab = e.tab
                val hold = if (tab == ShellTab.INBOX || tab == ShellTab.TODAY) ({ onHold(tab) }) else null
                Tab(e, ui.countOf(e), minimised, reduceMotion, { if (tab != null) onTap(tab) else onItem(e.id) }, hold, Modifier.weight(1f))
            }
        }
        if (ui.add && !minimised) {
            Spacer(Modifier.width(8.dp))
            AddButton(onAdd)
        }
    }
}

@Composable
private fun Tab(e: FrameEntry, count: Long, minimised: Boolean, reduceMotion: Boolean, onTap: () -> Unit, onHold: (() -> Unit)?, modifier: Modifier) {
    val active = e.active
    val kit = Kit.current
    val haptic = LocalHapticFeedback.current
    val height by animateDpAsState(if (minimised) 40.dp else 56.dp, if (reduceMotion) snap() else tween(Tokens.Duration.UI), label = "tab")
    val label = labelOf(e)
    val name = if (count > 0) "$label, ${pluralStringResource(R.plurals.frame_tasks, count.toInt(), count.toInt())}" else label
    Box(
        modifier.height(height)
            .then(if (active) Modifier.shadow(2.dp, CircleShape) else Modifier)
            .clip(CircleShape)
            .then(if (active) Modifier.background(kit.color("raised")) else Modifier)
            .combinedClickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = kit.ripple,
                onClick = onTap,
                onLongClick = onHold?.let { hold -> { haptic.performHapticFeedback(HapticFeedbackType.LongPress); hold() } },
            )
            .testTag("frame-tab-${e.id}")
            .clearAndSetSemantics { contentDescription = name; role = Role.Tab; selected = active },
        contentAlignment = Alignment.Center,
    ) {
        Box {
            Image(painterResource(e.icon), null, Modifier.size(22.dp), colorFilter = ColorFilter.tint(kit.color(if (active) "accent" else "muted")))
            // Open tasks there: one accent dot on the icon, never a filled count; the name says the number.
            if (count > 0) Box(Modifier.align(Alignment.TopEnd).offset(x = 4.dp, y = (-2).dp).size(6.dp).clip(CircleShape).background(kit.color("accent")))
        }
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

internal fun labelOf(tab: ShellTab): Int = when (tab) {
    ShellTab.INBOX -> R.string.frame_inbox
    ShellTab.TODAY -> R.string.widget_today
    ShellTab.UPCOMING -> R.string.frame_upcoming
    ShellTab.SEARCH -> R.string.frame_search
    ShellTab.PROJECTS -> R.string.frame_projects
}

internal fun iconOf(tab: ShellTab): Int = when (tab) {
    ShellTab.INBOX -> R.drawable.ic_frame_inbox
    ShellTab.TODAY -> R.drawable.ic_frame_today
    ShellTab.UPCOMING -> R.drawable.ic_frame_upcoming
    ShellTab.SEARCH -> R.drawable.ic_frame_search
    ShellTab.PROJECTS -> R.drawable.ic_frame_projects
}

/** A place's name: the app's own for a built-in tab, else the one the web app sent. */
@Composable
internal fun labelOf(e: FrameEntry): String = e.tab?.let { stringResource(labelOf(it)) } ?: e.name.orEmpty()

/** A place's icon (tab-bar-places D5): the tab's for a built-in tab, else by the icon the web app named; a generic one when unknown. */
internal fun iconOf(icon: ShellBarIcon?, tab: ShellTab?): Int = tab?.let { iconOf(it) } ?: when (icon) {
    ShellBarIcon.INBOX -> R.drawable.ic_frame_inbox
    ShellBarIcon.TODAY -> R.drawable.ic_frame_today
    ShellBarIcon.UPCOMING -> R.drawable.ic_frame_upcoming
    ShellBarIcon.PROJECTS -> R.drawable.ic_frame_projects
    ShellBarIcon.ANYTIME -> R.drawable.ic_frame_anytime
    ShellBarIcon.CALENDAR -> R.drawable.ic_frame_calendar
    ShellBarIcon.NOTES -> R.drawable.ic_frame_notes
    ShellBarIcon.HABITS -> R.drawable.ic_frame_habits
    ShellBarIcon.PROJECT -> R.drawable.ic_frame_project
    ShellBarIcon.VIEW, null -> R.drawable.ic_frame_view
}
