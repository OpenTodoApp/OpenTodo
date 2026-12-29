package app.opentodo.surfaces.list

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import app.opentodo.contract.ShellListEvent
import app.opentodo.contract.ShellListStripDay
import app.opentodo.kit.Kit
import app.opentodo.kit.Tokens

/*
 * The parts the other native lists add to Today's (native-lists-android D2): Upcoming's week of day
 * pills and a day's calendar events. Every word comes from the view; only the drawing is here.
 */

/** A list's `#rrggbb` colour (`hue`), or null for the accent. */
internal fun hueColor(hex: String?): Color? =
    hex?.takeIf { it.length == 7 && it.startsWith("#") }?.substring(1)?.toLongOrNull(16)?.let { Color(0xFF000000 or it) }

/**
 * Upcoming's week (WeekStrip, calm-mobile): seven fixed circles, each under its weekday with one dot
 * when the day holds tasks. A tap marks the day in the accent ([picked]); a day with tasks scrolls
 * the list to it, a day without reads [nothing] under the strip. Without [nothing] (an older web
 * app) a day without tasks cannot be chosen. A day is named by the view's words (its weekday and
 * date, then its tasks). [pinned] draws it on the canvas with a hairline below, kept under the header.
 */
@Composable
internal fun WeekStrip(
    days: List<ShellListStripDay>,
    modifier: Modifier,
    picked: String? = null,
    nothing: String? = null,
    pinned: Boolean = false,
    onDay: (ShellListStripDay) -> Unit,
) {
    val kit = Kit.current
    val line = kit.color("borderSoft")
    // The words grow with the font to 130%, past which "Wed" no longer fits a seventh (3.2); each
    // day's name, the days' headings and the rows grow in full.
    val d0 = LocalDensity.current
    val empty = picked != null && nothing != null && (days.firstOrNull { it.id == picked }?.count ?: 0L) == 0L
    CompositionLocalProvider(LocalDensity provides Density(d0.density, d0.fontScale.coerceAtMost(STRIP_FONT_MAX))) {
        Column(
            modifier.fillMaxWidth()
                .let { if (pinned) it.background(kit.color("canvas")).drawBehind { drawLine(line, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx()) } else it }
                .padding(bottom = if (pinned) 10.dp else 12.dp),
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                for (d in days) {
                    val has = d.count > 0
                    val on = d.id == picked
                    val choosable = has || nothing != null
                    Column(
                        Modifier.widthIn(min = 44.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                            .let { if (choosable) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { onDay(d) } else it }
                            .clearAndSetSemantics {
                                contentDescription = d.a11y
                                role = Role.Button
                                selected = on
                                if (choosable) onClick { onDay(d); true } else disabled()
                            }
                            .heightIn(min = Tokens.Size.HIT_TARGET.dp)
                            .padding(vertical = 2.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        BasicText(d.label.uppercase(), style = kit.text(Tokens.Type.HINT, if (on) "accent" else "muted").copy(fontWeight = FontWeight.SemiBold), maxLines = 1, overflow = TextOverflow.Clip)
                        // A circle that grows into a capsule for a longer day name, such as "21日" (#3940).
                        Box(
                            Modifier.heightIn(min = 36.dp).widthIn(min = 36.dp).clip(CircleShape)
                                .background(if (on) kit.color("accent") else Color.Transparent).padding(horizontal = 4.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            BasicText(d.day, style = kit.text(Tokens.Type.TITLE, if (on) "onAccent" else if (has) "textStrong" else "faint").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                        }
                        Box(Modifier.size(4.dp).clip(CircleShape).background(if (has) kit.color("accent") else Color.Transparent))
                    }
                }
            }
            if (empty) BasicText(nothing!!, Modifier.padding(start = 4.dp, top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite }, style = kit.text(Tokens.Type.PROSE, "faint"))
        }
    }
}

private const val STRIP_FONT_MAX = 1.3f

/** A day's calendar events above its rows (UpcomingDayEvents): each its time, then its title. */
@Composable
internal fun DayEvents(events: List<ShellListEvent>, modifier: Modifier) {
    val kit = Kit.current
    Column(modifier.fillMaxWidth().padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        for (e in events) {
            Row(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(horizontal = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(Modifier.size(width = 3.dp, height = 16.dp).clip(CircleShape).background(kit.color("info")))
                BasicText(e.`when`, style = kit.text(Tokens.Type.META, "muted").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                BasicText(e.title, Modifier.weight(1f), style = kit.text(Tokens.Type.BODY, "text"), maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
