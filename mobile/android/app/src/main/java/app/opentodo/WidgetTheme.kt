package app.opentodo

import android.widget.RemoteViews
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.opentodo.kit.Kit
import app.opentodo.kit.Tokens

/**
 * Per-widget appearance mode (android-widget-theme): follows system light/dark by default, or
 * locks a single widget instance to Always light or Always dark regardless of system theme.
 */
enum class WidgetTheme(val wire: String) {
    SYSTEM("system"),
    LIGHT("light"),
    DARK("dark"),
    ;

    /** Explicit color palette when overriding system theme; null for [SYSTEM] (use XML defaults). */
    fun palette(): Palette? = when (this) {
        SYSTEM -> null
        LIGHT -> LIGHT_PALETTE
        DARK -> DARK_PALETTE
    }

    data class Palette(
        val backgroundRes: Int,
        val text: Int,
        val muted: Int,
        val accent: Int,
        val onAccent: Int,
        val overdue: Int,
        val track: Int,
        val priority1: Int,
        val priority2: Int,
        val priority3: Int,
    )

    companion object {
        val LIGHT_PALETTE = Palette(
            backgroundRes = R.drawable.widget_background_light,
            text = 0xFF1B1F24.toInt(),
            muted = 0xFF5B6470.toInt(),
            accent = 0xFF157A5C.toInt(),
            onAccent = 0xFFFFFFFF.toInt(),
            overdue = 0xFFBF3530.toInt(),
            track = 0x1F1B1F24.toInt(),
            priority1 = 0xFFDC2626.toInt(),
            priority2 = 0xFFEA580C.toInt(),
            priority3 = 0xFF2563EB.toInt(),
        )

        val DARK_PALETTE = Palette(
            backgroundRes = R.drawable.widget_background_dark,
            text = 0xFFE8EAED.toInt(),
            muted = 0xFFA0A8B2.toInt(),
            accent = 0xFF41D69A.toInt(),
            onAccent = 0xFF05261A.toInt(),
            overdue = 0xFFFF7A73.toInt(),
            track = 0x2EE8EAED.toInt(),
            priority1 = 0xFFF87171.toInt(),
            priority2 = 0xFFFB923C.toInt(),
            priority3 = 0xFF60A5FA.toInt(),
        )

        fun parse(wire: String?): WidgetTheme = when (wire) {
            LIGHT.wire -> LIGHT
            DARK.wire -> DARK
            else -> SYSTEM
        }

        /** Applies explicit light/dark surface and colors to a freshly inflated [RemoteViews]. */
        fun applySurface(v: RemoteViews, rootId: Int, theme: WidgetTheme): Palette? {
            val p = theme.palette() ?: return null
            v.setInt(rootId, "setBackgroundResource", p.backgroundRes)
            return p
        }

        fun tintIcon(v: RemoteViews, viewId: Int, color: Int) {
            v.setInt(viewId, "setColorFilter", color)
        }

        /** Themes a list widget container (Today, Upcoming, Inbox, Project, View, Habits) when overriding SYSTEM. */
        fun applyListContainer(
            v: RemoteViews,
            theme: WidgetTheme,
            titleId: Int,
            hasAdd: Boolean = true,
            moreId: Int? = null,
            ring: Boolean = false,
        ) {
            val p = applySurface(v, R.id.widget_root, theme) ?: return
            v.setTextColor(titleId, p.text)
            v.setTextColor(R.id.count, p.muted)
            v.setTextColor(R.id.updated, p.muted)
            v.setTextColor(R.id.message, p.muted)
            // The Today widget's ring (widget-ring-dial D1).
            if (ring) {
                v.setTextColor(R.id.ring_count, p.text)
                tintIcon(v, R.id.ring_track, p.track)
                tintIcon(v, R.id.ring, p.accent)
            }
            if (hasAdd) tintIcon(v, R.id.add, p.accent)
            if (moreId != null) tintIcon(v, moreId, p.muted)
        }

        /** Themes a list heading row when overriding SYSTEM. */
        fun applyHeading(v: RemoteViews, theme: WidgetTheme) {
            val p = theme.palette() ?: return
            v.setTextColor(R.id.heading, p.muted)
        }

        /** Themes a task list row when overriding SYSTEM. */
        fun applyTaskRow(v: RemoteViews, priority: Int, theme: WidgetTheme) {
            val p = theme.palette() ?: return
            v.setTextColor(R.id.title, p.text)
            v.setTextColor(R.id.date, p.overdue)
            v.setTextColor(R.id.time, p.muted)
            v.setTextColor(R.id.deadline, p.muted)
            v.setTextColor(R.id.deadline_late, p.overdue)
            v.setTextColor(R.id.subtasks, p.muted)
            v.setTextColor(R.id.project, p.muted)
            if (priority !in 1..3) tintIcon(v, R.id.check, p.muted)
        }

        /** Themes a Calendar widget container and its weekday header when overriding SYSTEM. */
        fun applyCalendarHeader(v: RemoteViews, weekdayIds: IntArray, theme: WidgetTheme) {
            val p = applySurface(v, R.id.widget_root, theme) ?: return
            v.setTextColor(R.id.month, p.text)
            v.setTextColor(R.id.updated, p.muted)
            tintIcon(v, R.id.previous, p.muted)
            tintIcon(v, R.id.next, p.muted)
            for (id in weekdayIds) v.setTextColor(id, p.muted)
        }

        /** Themes one Calendar day cell when overriding SYSTEM. */
        fun applyCalendarCell(cell: RemoteViews, isToday: Boolean, inMonth: Boolean, theme: WidgetTheme) {
            val p = theme.palette() ?: return
            cell.setTextColor(
                R.id.day_number,
                when {
                    isToday -> p.accent
                    inMonth -> p.text
                    else -> p.muted
                },
            )
            tintIcon(cell, R.id.day_dot, p.accent)
        }

        /** Themes a Quick Add widget when overriding SYSTEM. */
        fun applyQuickAdd(v: RemoteViews, rootId: Int, iconId: Int, labelId: Int, summaryId: Int?, theme: WidgetTheme) {
            val p = applySurface(v, rootId, theme) ?: return
            v.setTextColor(labelId, p.text)
            if (summaryId != null) v.setTextColor(summaryId, p.muted)
            tintIcon(v, iconId, p.accent)
        }

        /** Themes a Completed widget when overriding SYSTEM. */
        fun applyCompleted(v: RemoteViews, labelIds: IntArray, hasDays: Boolean, theme: WidgetTheme) {
            val p = applySurface(v, R.id.completed_root, theme) ?: return
            v.setTextColor(R.id.completed_title, p.text)
            v.setTextColor(R.id.completed_count, p.text)
            v.setTextColor(R.id.completed_updated, p.muted)
            v.setTextColor(R.id.completed_message, p.muted)
            if (hasDays) {
                for (id in labelIds) v.setTextColor(id, p.muted)
            }
        }
    }
}

/**
 * Reusable Native Kit 3-way segmented theme selector (System · Light · Dark) shared across widget
 * configuration sheets.
 */
@Composable
fun WidgetThemeSelector(
    selected: WidgetTheme,
    onSelect: (WidgetTheme) -> Unit,
    modifier: Modifier = Modifier,
) {
    val kit = Kit.current
    val accent = kit.color("accent")
    val outerShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    val itemShape = RoundedCornerShape(Tokens.Radius.CONTROL.dp)

    Column(modifier.fillMaxWidth()) {
        BasicText(
            text = stringResource(R.string.widget_theme_label),
            style = kit.text(Tokens.Type.META, "muted"),
            modifier = Modifier.padding(start = 4.dp, bottom = 6.dp),
        )
        Row(
            Modifier
                .fillMaxWidth()
                .clip(outerShape)
                .background(kit.color("sunken"))
                .border(1.dp, kit.color("borderSoft"), outerShape)
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            val options = listOf(
                WidgetTheme.SYSTEM to R.string.widget_theme_system,
                WidgetTheme.LIGHT to R.string.widget_theme_light,
                WidgetTheme.DARK to R.string.widget_theme_dark,
            )
            for ((mode, labelRes) in options) {
                val active = mode == selected
                Box(
                    Modifier
                        .weight(1f)
                        .height(38.dp)
                        .clip(itemShape)
                        .background(if (active) accent else Color.Transparent)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = kit.ripple,
                            role = Role.RadioButton,
                            onClick = { onSelect(mode) },
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(
                        text = stringResource(labelRes),
                        style = kit.text(Tokens.Type.H3, if (active) "onAccent" else "text"),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
        Spacer(Modifier.height(2.dp))
    }
}
