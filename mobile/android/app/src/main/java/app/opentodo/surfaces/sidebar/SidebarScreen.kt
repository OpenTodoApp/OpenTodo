package app.opentodo.surfaces.sidebar

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.opentodo.contract.ShellSidebarEntry
import app.opentodo.contract.ShellSidebarStatus
import app.opentodo.contract.ShellSyncSeverity
import app.opentodo.kit.Glyph
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Kit
import app.opentodo.kit.SidebarIcon
import app.opentodo.kit.SidebarIconImage
import app.opentodo.kit.Tokens
import app.opentodo.surfaces.list.hueColor

/**
 * The tablet's native sidebar (native-tablet-android D1, D2): the add button, the destinations,
 * then the groups (More, Favourites, Projects, Labels, Views) with their folds, and the menu's
 * entries at the end. As a [rail] only the destinations show, as their first letter.
 * Every word comes from the view.
 */
@Composable
fun SidebarScreen(s: SidebarSurface, rail: Boolean, addLabel: String, onAdd: () -> Unit, modifier: Modifier = Modifier) {
    val kit = Kit.current
    val v = s.view
    Column(modifier.fillMaxHeight().background(kit.color("canvas")).padding(horizontal = if (rail) 8.dp else 12.dp, vertical = 8.dp)) {
        AddRow(addLabel, rail, onAdd)
        if (v == null) return@Column
        LazyColumn(Modifier.fillMaxWidth().weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            items(v.destinations, key = { "d:" + it.id }) { e -> Entry(e, v.selected == e.route, rail) { s.open(e.route) } }
            if (!rail) {
                for (g in v.groups) {
                    item(key = "g:" + g.id) {
                        val folded = s.folded(g.id, g.folded)
                        GroupHeader(g.title, foldable = g.folded != null, folded = folded) { s.toggle(g.id, g.folded) }
                    }
                    if (!s.folded(g.id, g.folded)) {
                        // A parent folded here hides its children before the next view leaves them out.
                        val shown = visibleEntries(g.entries, s)
                        items(shown, key = { g.id + ":" + it.id }) { e ->
                            Entry(e, v.selected == e.route, rail = false, onFold = e.folded?.let { { s.toggle(e.id, e.folded) } }, folded = s.folded(e.id, e.folded)) { s.open(e.route) }
                        }
                    }
                }
                item(key = "menu-gap") { Spacer(Modifier.heightIn(min = 12.dp)) }
                items(v.menu, key = { "m:" + it.id }) { e -> Entry(e, v.selected == e.route, rail = false) { s.open(e.route) } }
            }
        }
        if (!rail) v.status?.let { SyncLine(it) { s.syncNow() } }
    }
}

/**
 * The sync line (native-sidebar-sync), as the web sidebar's above its footer: only while the sync
 * needs attention; a shaped icon and words say the severity, never the colour alone; a tap syncs now.
 */
@Composable
private fun SyncLine(status: ShellSidebarStatus, onSync: () -> Unit) {
    val kit = Kit.current
    val error = status.severity == ShellSyncSeverity.ERROR
    Row(
        Modifier.fillMaxWidth().heightIn(min = Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(role = Role.Button) { onSync() }.padding(horizontal = 8.dp)
            .semantics(mergeDescendants = true) { contentDescription = status.a11y },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        GlyphIcon(if (error) Glyph.ALERT else Glyph.HOURGLASS, kit.color(if (error) "danger" else "warning"), Modifier.size(14.dp))
        BasicText(status.text, Modifier.weight(1f), style = kit.text(Tokens.Type.META, if (error) "danger" else "muted"), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** The entries of a group without the children of a parent folded on this device. */
internal fun visibleEntries(entries: List<ShellSidebarEntry>, s: SidebarSurface): List<ShellSidebarEntry> {
    val out = ArrayList<ShellSidebarEntry>(entries.size)
    var hideBelow = Long.MAX_VALUE
    for (e in entries) {
        val depth = e.depth ?: 0L
        if (depth > hideBelow) continue
        hideBelow = Long.MAX_VALUE
        out.add(e)
        if (e.folded != null && s.folded(e.id, e.folded)) hideBelow = depth
    }
    return out
}

@Composable
private fun AddRow(label: String, rail: Boolean, onAdd: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(role = Role.Button, onClickLabel = label) { onAdd() }.padding(horizontal = 8.dp)
            .semantics { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(22.dp).background(kit.color("accent"), CircleShape), contentAlignment = Alignment.Center) {
            GlyphIcon(Glyph.PLUS, kit.color("onAccent"), Modifier.size(14.dp))
        }
        if (!rail) BasicText(label, style = kit.text(Tokens.Type.BODY, "accentText").copy(fontWeight = FontWeight.Medium), maxLines = 1)
    }
}

@Composable
private fun GroupHeader(title: String, foldable: Boolean, folded: Boolean, onToggle: () -> Unit) {
    val kit = Kit.current
    val base = Modifier.fillMaxWidth().heightIn(min = 36.dp).padding(top = 8.dp)
    Row(
        (if (foldable) base.clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp)).clickable(role = Role.Button) { onToggle() } else base)
            .padding(horizontal = 8.dp).semantics(mergeDescendants = true) {
                heading()
                // The system's own words for a fold: no string of ours to translate.
                if (foldable) { if (folded) expand { onToggle(); true } else collapse { onToggle(); true } }
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(title, Modifier.weight(1f), style = kit.text(Tokens.Type.META, "muted").copy(fontWeight = FontWeight.Medium), maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (foldable) BasicText(if (folded) "›" else "⌄", style = kit.text(Tokens.Type.META, "faint"))
    }
}

@Composable
private fun Entry(e: ShellSidebarEntry, selected: Boolean, rail: Boolean, onFold: (() -> Unit)? = null, folded: Boolean = false, onOpen: () -> Unit) {
    val kit = Kit.current
    val indent: Dp = (12 * (e.depth ?: 0L).toInt()).dp
    Row(
        Modifier.fillMaxWidth().heightIn(min = Tokens.Size.ROW_TOUCH.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .background(if (selected) kit.color("selected") else kit.color("canvas"))
            .clickable(role = Role.Button) { onOpen() }
            .padding(start = 8.dp + indent, end = 8.dp)
            .semantics(mergeDescendants = true) { contentDescription = e.a11y; this.selected = selected },
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        val hue = hueColor(e.hue)
        // A project's, label's or view's colour stands for its icon, as on the web; else the web's icon.
        if (hue != null) {
            Box(Modifier.width(20.dp), contentAlignment = Alignment.Center) { Box(Modifier.size(8.dp).background(hue, CircleShape)) }
        } else if (!rail && SidebarIcon.known(e.icon)) {
            SidebarIconImage(e.icon!!, kit.color(if (selected) "accentText" else "muted"), Modifier.size(18.dp))
        }
        if (rail) {
            BasicText(e.title.take(1), Modifier.width(24.dp), style = kit.text(Tokens.Type.BODY, if (selected) "textStrong" else "text"))
            return@Row
        }
        BasicText(e.title, Modifier.weight(1f), style = kit.text(Tokens.Type.BODY, if (selected) "textStrong" else "text").copy(fontWeight = if (selected) FontWeight.Medium else FontWeight.Normal), maxLines = 1, overflow = TextOverflow.Ellipsis)
        e.count?.takeIf { it > 0 }?.let { BasicText("$it", style = kit.text(Tokens.Type.META, "faint").copy(fontFeatureSettings = "tnum")) }
        if (onFold != null) {
            Box(Modifier.size(28.dp).clip(CircleShape).clickable(role = Role.Button) { onFold() }, contentAlignment = Alignment.Center) {
                BasicText(if (folded) "›" else "⌄", style = kit.text(Tokens.Type.META, "faint"))
            }
        }
    }
}

/** The sidebar's width: the full column, or its rail when the list would keep less than [LIST_MIN_DP]. */
fun sidebarWidthDp(contentDp: Int): Int = if (contentDp - FULL_DP < LIST_MIN_DP) RAIL_DP else FULL_DP

const val FULL_DP = 280
const val RAIL_DP = 72
const val LIST_MIN_DP = 400
