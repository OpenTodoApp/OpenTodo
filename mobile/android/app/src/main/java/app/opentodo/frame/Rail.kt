package app.opentodo.frame

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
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
import app.opentodo.contract.ShellTab
import app.opentodo.kit.Kit

/** The room the rail keeps at the start of the window: 12 dp in, 60 dp of pill, 12 dp to the content (web: 5.25 rem). */
const val RAIL_ROOM_DP = 84

/**
 * The tablet's rail (calm-mobile "Tablet bar and panel", as `TabletRail` in `web/src/app/TabBar.tsx`):
 * a pill that floats on the leading edge with the menu (the sidebar as a drawer), Search, the
 * phone's four tabs with the current one in the accent on a raised pill, and Add. On a web app
 * from before calm-mobile the tabs end with Search, so the rail has no Search of its own.
 */
@Composable
fun FrameTabletRail(ui: FrameUi, onMenu: () -> Unit, onTap: (ShellTab) -> Unit, onAdd: () -> Unit, modifier: Modifier = Modifier, onItem: (String) -> Unit = {}) {
    val kit = Kit.current
    val entries = ui.entries()
    val barName = stringResource(R.string.frame_tabs)
    Column(
        modifier.width(60.dp)
            .shadow(8.dp, RoundedCornerShape(30.dp))
            .clip(RoundedCornerShape(30.dp))
            .background(kit.color(if (kit.dark) "raised" else "surface").copy(alpha = 0.9f))
            .border(1.dp, kit.color("borderSoft"), RoundedCornerShape(30.dp))
            .padding(6.dp)
            .semantics { paneTitle = barName; isTraversalGroup = true }
            .testTag("frame-rail"),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        RailButton(R.drawable.ic_frame_menu, stringResource(R.string.frame_open_menu), "frame-rail-menu", tint = kit.color("muted"), onClick = onMenu)
        if (ui.projects) RailButton(R.drawable.ic_frame_search, stringResource(R.string.frame_search), "frame-rail-search", tint = kit.color("muted")) { onTap(ShellTab.SEARCH) }
        Box(Modifier.padding(vertical = 2.dp).width(24.dp).height(1.dp).background(kit.color("borderSoft")))
        for (e in entries) {
            val count = ui.countOf(e)
            val label = labelOf(e)
            val name = if (count > 0) "$label, ${pluralStringResource(R.plurals.frame_tasks, count.toInt(), count.toInt())}" else label
            RailButton(e.icon, name, "frame-rail-${e.id}", tint = kit.color(if (e.active) "accent" else "muted"), tab = true, active = e.active, dot = count > 0) {
                val tab = e.tab
                if (tab != null) onTap(tab) else onItem(e.id)
            }
        }
        Box(Modifier.padding(vertical = 2.dp).width(24.dp).height(1.dp).background(kit.color("borderSoft")))
        RailButton(R.drawable.ic_frame_add, stringResource(R.string.frame_add_task), "frame-rail-add", tint = kit.color("onAccent"), fill = kit.color("accent"), onClick = onAdd)
    }
}

@Composable
private fun RailButton(icon: Int, name: String, tag: String, tint: Color, tab: Boolean = false, active: Boolean = false, dot: Boolean = false, fill: Color? = null, onClick: () -> Unit) {
    val kit = Kit.current
    Box(
        Modifier.size(48.dp)
            .then(if (active) Modifier.shadow(2.dp, CircleShape) else Modifier)
            .clip(CircleShape)
            .then(if (fill != null) Modifier.background(fill) else if (active) Modifier.background(kit.color("raised")) else Modifier)
            .combinedClickable(interactionSource = remember { MutableInteractionSource() }, indication = kit.ripple, onClick = onClick)
            .testTag(tag)
            .clearAndSetSemantics { contentDescription = name; role = if (tab) Role.Tab else Role.Button; if (tab) selected = active },
        contentAlignment = Alignment.Center,
    ) {
        Box {
            Image(painterResource(icon), null, Modifier.size(22.dp), colorFilter = ColorFilter.tint(tint))
            // Open tasks there: one accent dot on the icon, as on the phone's bar.
            if (dot) Box(Modifier.align(Alignment.TopEnd).offset(x = 4.dp, y = (-2).dp).size(6.dp).clip(CircleShape).background(kit.color("accent")))
        }
    }
}
