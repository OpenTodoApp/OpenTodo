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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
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
 * Upcoming's week (WeekStrip): seven pills, each its weekday, its date and up to three dots for its
 * tasks. A day with tasks scrolls the list to it; a day without is drawn but cannot be chosen. A
 * pill is named by the view's words (its weekday and date, then its tasks).
 */
@Composable
internal fun WeekStrip(days: List<ShellListStripDay>, modifier: Modifier, onDay: (ShellListStripDay) -> Unit) {
    val kit = Kit.current
    val card = cardColor()
    // Seven pills share the width: their words grow with the font to 130%, past which "Wed" no longer
    // fits (3.2); each pill's name, the days' headings and the rows grow in full.
    val d0 = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(d0.density, d0.fontScale.coerceAtMost(STRIP_FONT_MAX))) {
        Row(modifier.fillMaxWidth().padding(bottom = 20.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (d in days) {
                val on = d.count > 0
                Column(
                    Modifier.weight(1f)
                        .let { if (on) it.shadow(2.dp, CARD_SHAPE).clip(CARD_SHAPE).background(card) else it.clip(CARD_SHAPE) }
                        .let { if (on) it.clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { onDay(d) } else it }
                        .clearAndSetSemantics {
                            contentDescription = d.a11y
                            role = Role.Button
                            if (on) onClick { onDay(d); true } else disabled()
                        }
                        .heightIn(min = Tokens.Size.HIT_TARGET.dp)
                        .padding(vertical = 10.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    BasicText(d.label, style = kit.text(Tokens.Type.HINT, "muted"), maxLines = 1, overflow = TextOverflow.Clip)
                    BasicText(d.day, style = kit.text(Tokens.Type.TITLE, if (on) "textStrong" else "faint").copy(fontFeatureSettings = "tnum"), maxLines = 1)
                    Row(Modifier.height(6.dp), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
                        repeat(d.count.coerceAtMost(3L).toInt()) { Box(Modifier.size(6.dp).clip(CircleShape).background(kit.color("accent"))) }
                    }
                }
            }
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
