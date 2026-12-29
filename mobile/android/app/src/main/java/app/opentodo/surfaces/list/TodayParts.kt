package app.opentodo.surfaces.list

import androidx.compose.foundation.Canvas
import app.opentodo.R
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.res.painterResource
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.opentodo.contract.ShellListSection
import app.opentodo.contract.ShellListTile
import app.opentodo.kit.Kit
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Glyph
import app.opentodo.kit.KitTextButton
import app.opentodo.kit.Tokens

/*
 * The parts of the native Today that look like the phone's web Today (native-today-android 3.2,
 * the side-by-side check): the glance as a bento of cards (TodayGlance), each group's rows on one
 * rounded card under a heading with its fold chevron, and Earlier's Reschedule menu. Every word
 * comes from the view; only the drawing is here.
 */

/** The phone's card fill: the surface, raised in the dark (`bg-surface dark:bg-raised`). */
@Composable
internal fun cardColor(): Color = Kit.current.let { it.color(if (it.dark) "raised" else "surface") }

internal val CARD_SHAPE = RoundedCornerShape(Tokens.Radius.PHONE_CARD.dp)

/** Above this font scale the glance's cards stack, each the width of the page (2.5). */
private const val STACK_SCALE = 1.3f

/**
 * Today at a glance (TodayGlance): Up next the wide card on top, its time large, how soon and its
 * title; under it Done today with its ring, and Late in the danger tone. Either of the two takes
 * the whole row when the other is not there.
 */
@Composable
internal fun Glance(tiles: List<ShellListTile>, modifier: Modifier, onTap: (ShellListTile) -> Unit) {
    val stacked = LocalDensity.current.fontScale > STACK_SCALE
    val next = tiles.firstOrNull { it.kind == "next" }
    val rest = tiles.filter { it.kind != "next" }
    Column(modifier.fillMaxWidth().padding(bottom = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        next?.let { NextCard(it, stacked) { onTap(it) } }
        if (stacked || rest.size < 2) rest.forEach { t -> SmallCard(t, Modifier.fillMaxWidth()) { onTap(t) } }
        else Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            rest.forEach { t -> SmallCard(t, Modifier.weight(1f)) { onTap(t) } }
        }
    }
}

@Composable
private fun Modifier.glanceCard(t: ShellListTile, tappable: Boolean, fill: Brush, onTap: () -> Unit): Modifier {
    val kit = Kit.current
    return this
        .shadow(2.dp, CARD_SHAPE, clip = false, ambientColor = kit.color("scrim"), spotColor = kit.color("scrim"))
        .clip(CARD_SHAPE)
        .background(fill)
        .let { if (tappable) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onTap) else it }
        .semantics(mergeDescendants = true) { contentDescription = t.a11y }
        .padding(16.dp)
}

/** A card's name above its figure: small capitals (`KICKER`). */
@Composable
private fun Kicker(text: String, color: String) {
    val kit = Kit.current
    val locale = LocalConfiguration.current.locales[0]
    BasicText(
        text.uppercase(locale),
        style = kit.text(Tokens.Type.HINT, color).copy(fontWeight = FontWeight.SemiBold, letterSpacing = 0.6.sp),
        maxLines = 2, overflow = TextOverflow.Ellipsis,
    )
}

@Composable
private fun NextCard(t: ShellListTile, stacked: Boolean, onTap: () -> Unit) {
    val kit = Kit.current
    val fill = Brush.verticalGradient(listOf(kit.color("accentSoft"), cardColor(), cardColor()))
    Row(
        Modifier.fillMaxWidth().heightIn(min = 88.dp).glanceCard(t, t.route != null, fill, onTap),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column {
            Kicker(t.label, "accent")
            if (t.value.isNotEmpty()) BasicText(t.value, style = kit.text(Tokens.Type.DISPLAY, "textStrong").copy(fontFeatureSettings = "tnum"), maxLines = 1)
            // No time: the web card's sun badge (`sun` on the accent).
            else Box(Modifier.padding(top = 4.dp).size(36.dp).clip(CircleShape).background(kit.color("accent")), contentAlignment = Alignment.Center) {
                GlyphIcon(Glyph.SUN, kit.color("onAccent"), Modifier.size(16.dp))
            }
            t.note?.let { BasicText(it, style = kit.text(Tokens.Type.META, "muted"), maxLines = 1) }
        }
        Box(Modifier.width(2.dp).heightIn(min = 56.dp).fillMaxHeight().clip(CircleShape).background(kit.color("accent").copy(alpha = 0.3f)))
        BasicText(t.detail ?: "", Modifier.weight(1f), style = kit.text(Tokens.Type.TITLE, "textStrong"), maxLines = if (stacked) 4 else 2, overflow = TextOverflow.Ellipsis)
        Chevron(kit.color("faint"), Modifier.size(16.dp))
    }
}

@Composable
private fun SmallCard(t: ShellListTile, modifier: Modifier, onTap: () -> Unit) {
    val kit = Kit.current
    val late = t.kind == "late"
    val fill = if (late) Brush.verticalGradient(listOf(kit.color("dangerSoft"), cardColor())) else Brush.verticalGradient(listOf(cardColor(), cardColor()))
    val tappable = t.route != null || t.section != null
    Column(modifier.heightIn(min = 104.dp).glanceCard(t, tappable, fill, onTap), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Kicker(t.label, if (late) "danger" else "muted")
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            if (late) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(kit.color("danger")), contentAlignment = Alignment.Center) {
                    AlertMark(kit.color("onAccent"), Modifier.size(20.dp))
                }
                BasicText(t.value, style = kit.text(Tokens.Type.DISPLAY, "danger").copy(fontFeatureSettings = "tnum"), maxLines = 1)
            } else {
                val done = t.done ?: 0L
                val total = t.total ?: 0L
                Ring(done, total, Modifier.size(48.dp))
                val figure = if (t.total != null) "$done" else t.value
                Row(verticalAlignment = Alignment.Bottom) {
                    BasicText(figure, style = kit.text(Tokens.Type.DISPLAY, "textStrong").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                    if (t.total != null) BasicText("/$total", Modifier.padding(bottom = 3.dp), style = kit.text(Tokens.Type.H2, "faint").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                }
            }
            Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                when {
                    late -> Chevron(kit.color("faint"), Modifier.size(16.dp))
                    t.note != null -> BasicText(t.note!!, style = kit.text(Tokens.Type.META, "muted").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                }
            }
        }
    }
}

/** The day's progress (Ring): a faint track and the done share in the accent. */
@Composable
private fun Ring(done: Long, total: Long, modifier: Modifier) {
    val kit = Kit.current
    val track = kit.color("muted").copy(alpha = 0.15f)
    val arc = Brush.linearGradient(listOf(kit.color("accent"), kit.color("info")))
    val share = if (total > 0) (done.toFloat() / total).coerceIn(0f, 1f) else 0f
    Canvas(modifier) {
        val w = size.minDimension * 3.5f / 36f
        val inset = w / 2 + size.minDimension * 1.5f / 36f
        val box = androidx.compose.ui.geometry.Size(size.width - inset * 2, size.height - inset * 2)
        drawArc(track, 0f, 360f, false, Offset(inset, inset), box, style = Stroke(w))
        if (share > 0f) drawArc(arc, -90f, 360f * share, false, Offset(inset, inset), box, style = Stroke(w, cap = StrokeCap.Round))
    }
}

/** The `circle-alert` mark: a stroke and a dot. */
@Composable
private fun AlertMark(color: Color, modifier: Modifier) {
    Canvas(modifier) {
        val s = size.minDimension
        val w = s * 0.12f
        drawCircle(color, s / 2 - w / 2, style = Stroke(w))
        drawLine(color, Offset(s / 2, s * 0.3f), Offset(s / 2, s * 0.55f), w, StrokeCap.Round)
        drawCircle(color, w * 0.6f, Offset(s / 2, s * 0.72f))
    }
}

/** A chevron pointing right (`chevron-right`); turned for down. */
@Composable
internal fun Chevron(color: Color, modifier: Modifier) {
    Canvas(modifier) {
        val s = size.minDimension
        val p = Path().apply {
            moveTo(s * 0.38f, s * 0.22f)
            lineTo(s * 0.66f, s * 0.5f)
            lineTo(s * 0.38f, s * 0.78f)
        }
        drawPath(p, color, style = Stroke(s * 0.12f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
}

/** The header's Search on a phone's tab screen (app-shell "Phone navigation", #3793): the web app opens its search, as the rail's Search does. */
@Composable
internal fun SearchButton(label: String, onClick: () -> Unit) {
    val kit = Kit.current
    Box(
        Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .testTag("list-header-search")
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Image(painterResource(R.drawable.ic_frame_search), null, Modifier.size(20.dp), colorFilter = ColorFilter.tint(kit.color("muted")))
    }
}

/** The ☰ of the web header (`menu`): three lines. */
@Composable
internal fun DrawerButton(label: String, onClick: () -> Unit) {
    val kit = Kit.current
    val color = kit.color("muted")
    Box(
        Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.size(18.dp)) {
            val w = size.width
            val stroke = 1.6.dp.toPx()
            for (y in listOf(0.25f, 0.5f, 0.75f)) drawLine(color, Offset(w * 0.12f, size.height * y), Offset(w * 0.88f, size.height * y), stroke, StrokeCap.Round)
        }
    }
}

/**
 * A group's heading (ListGroups on the phone): the fold chevron, the name and its count; its
 * actions on the right, several of them as one button that opens them (Earlier's "Reschedule ▾").
 */
@Composable
internal fun GroupHeading(section: ShellListSection, open: Boolean, modifier: Modifier, onToggle: () -> Unit, onAction: () -> Unit, onMenu: () -> Unit, onAdd: (() -> Unit)? = null, onSectionMenu: (() -> Unit)? = null) {
    val kit = Kit.current
    val actions = section.actions.orEmpty()
    Row(
        modifier.fillMaxWidth().padding(top = 16.dp, bottom = 6.dp).heightIn(min = 36.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            Modifier.weight(1f).heightIn(min = Tokens.Size.HIT_TARGET.dp)
                .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onToggle)
                // Read as the web heading is (3.2): its title and count in words, a button that folds, its state.
                .clearAndSetSemantics {
                    heading()
                    contentDescription = section.a11y ?: section.title ?: ""
                    role = Role.Button
                    onClick { onToggle(); true }
                    if (open) collapse { onToggle(); true } else expand { onToggle(); true }
                },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Chevron(kit.color("muted"), Modifier.size(12.dp).rotate(if (open) 90f else 0f))
            BasicText(section.title ?: "", Modifier.weight(1f, fill = false), style = kit.text(Tokens.Type.META, "textStrong").copy(fontWeight = FontWeight.SemiBold), maxLines = 1, overflow = TextOverflow.Ellipsis)
            section.count?.let { n ->
                Box(Modifier.heightIn(min = 18.dp).clip(CircleShape).background(kit.color("selected")).padding(horizontal = 7.dp), contentAlignment = Alignment.Center) {
                    BasicText("$n", style = kit.text(Tokens.Type.HINT, "muted").copy(fontFeatureSettings = "tnum"))
                }
            }
        }
        if (open && actions.isNotEmpty()) {
            val label = section.actionsLabel
            if (label != null && actions.size > 1) MenuPill(label, onMenu)
            else KitTextButton(actions.first().label, onAction)
        }
        // A section's add (SectionHeader's plus): the quick-add sheet for this section (native-lists-polish D4).
        if (onAdd != null) Box(
            Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(CircleShape)
                .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onAdd)
                .semantics { contentDescription = section.add ?: "" },
            contentAlignment = Alignment.Center,
        ) { GlyphIcon(Glyph.PLUS, kit.color("muted"), Modifier.size(18.dp)) }
        // The section's own menu, the web heading's over the list (native-list-menus D2).
        val menu = section.menu
        if (onSectionMenu != null && menu != null) Box(
            Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(CircleShape)
                .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onSectionMenu)
                .semantics { contentDescription = menu.label },
            contentAlignment = Alignment.Center,
        ) { GlyphIcon(Glyph.MORE, kit.color("muted"), Modifier.size(18.dp)) }
    }
}

/** "Reschedule ▾": a pill in the danger tone that opens its actions. */
@Composable
private fun MenuPill(label: String, onClick: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier.heightIn(min = 32.dp).clip(CircleShape).background(kit.color("dangerSoft"))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        BasicText(label, style = kit.text(Tokens.Type.META, "danger").copy(fontWeight = FontWeight.Medium), maxLines = 1)
        Chevron(kit.color("danger"), Modifier.size(10.dp).rotate(90f))
    }
}

/** The shape of a row on its group's card: the first rounds the top, the last the bottom. */
internal fun rowShape(first: Boolean, last: Boolean): Shape {
    val r = Tokens.Radius.PHONE_CARD.dp
    return RoundedCornerShape(topStart = if (first) r else 0.dp, topEnd = if (first) r else 0.dp, bottomStart = if (last) r else 0.dp, bottomEnd = if (last) r else 0.dp)
}
