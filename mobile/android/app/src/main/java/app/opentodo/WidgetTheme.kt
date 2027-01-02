package app.opentodo

import android.content.res.ColorStateList
import android.content.res.Configuration
import android.content.res.Resources
import android.os.Build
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
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellRoles
import app.opentodo.contract.ShellTheme
import app.opentodo.kit.FallbackRoles
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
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
        /** The surface under the widget, over its shape's own colour; null keeps the shape's colour. */
        val background: Int? = null,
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

        /**
         * The widget colours of the account's theme (glow-and-widget-colours D2), from the last `theme` event
         * the app kept: its surface, text, muted, accent and danger on each side. Null without a theme, for a
         * payload it cannot read, or when both sides are OpenTodo's own, so the default look stays the widgets' own.
         */
        fun appColours(json: String?): AppColours? {
            val t = try {
                ShellTheme.parse(json ?: return null)
            } catch (_: ContractException) {
                return null
            }
            if (isOpenTodo(t.light, FallbackRoles.LIGHT) && isOpenTodo(t.dark, FallbackRoles.DARK)) return null
            return AppColours(fromRoles(t.light, FallbackRoles.LIGHT, LIGHT_PALETTE), fromRoles(t.dark, FallbackRoles.DARK, DARK_PALETTE))
        }

        /** The roles the widgets wear. */
        private val WIDGET_ROLES = listOf("surface", "text", "muted", "accent", "onAccent", "danger")

        private fun colour(roles: ShellRoles, table: Map<String, Long>, role: String): Int =
            (roles[role]?.let(KitTheme::argb) ?: table.getValue(role)).toInt()

        /** Whether a side's roles are OpenTodo's own (within a rounding step of the table, as the app's probe reads them). */
        private fun isOpenTodo(roles: ShellRoles, table: Map<String, Long>): Boolean = WIDGET_ROLES.all { role ->
            val a = colour(roles, table, role)
            val b = table.getValue(role).toInt()
            (0..24 step 8).all { shift -> kotlin.math.abs(((a shr shift) and 0xFF) - ((b shr shift) and 0xFF)) <= 3 }
        }

        private fun fromRoles(roles: ShellRoles, table: Map<String, Long>, base: Palette): Palette {
            val text = colour(roles, table, "text")
            return base.copy(
                background = colour(roles, table, "surface") or (0xFF shl 24),
                text = text,
                muted = colour(roles, table, "muted"),
                accent = colour(roles, table, "accent"),
                onAccent = colour(roles, table, "onAccent"),
                overdue = colour(roles, table, "danger"),
                // The ring's track: the text, faint, as the widgets' own (12 % light, 18 % dark).
                track = (text and 0xFFFFFF) or ((base.track ushr 24) shl 24),
            )
        }

        /**
         * How a widget is painted: [day] alone for a fixed side, or [day] and [night] for a widget that
         * follows the system with the app's theme, which the launcher resolves itself (Android 12 and up), so
         * the colours never bake in the side of the moment it was drawn (#966). Null: the layout's own colours.
         */
        private class Paint(val day: Palette, val night: Palette?)

        private fun paint(look: WidgetLook): Paint? {
            val app = look.app?.takeIf { Build.VERSION.SDK_INT >= Build.VERSION_CODES.S }
            return when {
                app == null -> look.theme.palette()?.let { Paint(it, null) }
                look.theme == LIGHT -> Paint(app.light, null)
                look.theme == DARK -> Paint(app.dark, null)
                else -> Paint(app.light, app.dark)
            }
        }

        // A launcher can reapply a RemoteViews over a previous fixed theme. Omitting a colour leaves
        // the old one in place. Let Android 12+ resolve both sides when the widget is displayed.
        private val systemPaint = Paint(LIGHT_PALETTE, DARK_PALETTE)
        private fun reusedPaint(look: WidgetLook): Paint {
            paint(look)?.let { return it }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return systemPaint
            val night = Resources.getSystem().configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
            return Paint(if (night == Configuration.UI_MODE_NIGHT_YES) DARK_PALETTE else LIGHT_PALETTE, null)
        }

        private fun text(v: RemoteViews, id: Int, p: Paint, pick: (Palette) -> Int) {
            val night = p.night
            if (night != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) v.setColorInt(id, "setTextColor", pick(p.day), pick(night))
            else v.setTextColor(id, pick(p.day))
        }

        private fun icon(v: RemoteViews, id: Int, p: Paint, pick: (Palette) -> Int) {
            val night = p.night
            if (night != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) v.setColorInt(id, "setColorFilter", pick(p.day), pick(night))
            else v.setInt(id, "setColorFilter", pick(p.day))
        }

        /** Restore the shape and tint even at full opacity, clearing any previous translucent background. */
        private fun applySurface(v: RemoteViews, rootId: Int, look: WidgetLook): Paint {
            val p = reusedPaint(look)
            val shape = if (p.night == null) p.day.backgroundRes else R.drawable.widget_background
            v.setInt(rootId, "setBackgroundResource", shape)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                fun tint(side: Palette): ColorStateList {
                    val base = side.background ?: if (side == DARK_PALETTE) SURFACE_DARK else SURFACE_LIGHT
                    return ColorStateList.valueOf(withOpacity(base, look.opacity))
                }
                v.setColorStateList(rootId, "setBackgroundTintList", tint(p.day), tint(p.night ?: p.day))
            }
            return p
        }

        /** The widgets' own surfaces, under a background that is not the account theme's. */
        private const val SURFACE_LIGHT = 0xFFFFFFFF.toInt()
        private const val SURFACE_DARK = 0xFF1E2226.toInt()

        /** [argb] at [percent] of its opacity. */
        internal fun withOpacity(argb: Int, percent: Int): Int =
            (((argb ushr 24) * percent.coerceIn(0, 100) / 100) shl 24) or (argb and 0xFFFFFF)

        /**
         * calendar-widget-titles D3: a title chip in a Calendar day, tinted faintly with its project's
         * colour (the widget's track without one); a completed one is struck through and faded.
         */
        fun applyCalendarChip(cell: RemoteViews, id: Int, color: Int?, done: Boolean, look: WidgetLook) {
            val p = paint(look)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                when {
                    color != null -> {
                        val tint = ColorStateList.valueOf((0x4D shl 24) or (color and 0xFFFFFF))
                        cell.setColorStateList(id, "setBackgroundTintList", tint, tint)
                    }
                    // Without a project colour, the theme's track: the layout's follows the system, not a forced theme.
                    p != null -> cell.setColorStateList(id, "setBackgroundTintList", ColorStateList.valueOf(p.day.track), ColorStateList.valueOf((p.night ?: p.day).track))
                }
            }
            if (p != null) text(cell, id, p) { it.text }
            cell.setFloat(id, "setAlpha", if (done) 0.55f else 1f)
        }

        /** The "+N" under a Calendar day's titles, in the theme's muted text. */
        fun applyCalendarMore(cell: RemoteViews, look: WidgetLook) {
            val p = paint(look) ?: return
            text(cell, R.id.more, p) { it.muted }
        }

        /** Themes a list widget container (Today, Upcoming, Inbox, Project, View, Habits). */
        fun applyListContainer(
            v: RemoteViews,
            look: WidgetLook,
            titleId: Int,
            hasAdd: Boolean = true,
            moreId: Int? = null,
            ring: Boolean = false,
        ) {
            val p = applySurface(v, R.id.widget_root, look)
            text(v, titleId, p) { it.text }
            text(v, R.id.count, p) { it.muted }
            text(v, R.id.updated, p) { it.muted }
            text(v, R.id.message, p) { it.muted }
            // The Today and Habits widgets’ ring (widget-ring-dial D1).
            if (ring) {
                text(v, R.id.ring_count, p) { it.text }
                // A translucent colour filter blends with the white bitmap. Tint the mask
                // itself instead so the track stays faint on a forced dark surface.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    v.setColorStateList(R.id.ring_track, "setImageTintList", ColorStateList.valueOf(p.day.track),
                        ColorStateList.valueOf((p.night ?: p.day).track))
                } else {
                    icon(v, R.id.ring_track, p) { it.text }
                    v.setInt(R.id.ring_track, "setImageAlpha", p.day.track ushr 24)
                }
                icon(v, R.id.ring, p) { it.accent }
            }
            if (hasAdd) icon(v, R.id.add, p) { it.accent }
            if (moreId != null) icon(v, moreId, p) { it.muted }
        }

        /** Themes a list heading row. */
        fun applyHeading(v: RemoteViews, look: WidgetLook) {
            val p = paint(look) ?: return
            text(v, R.id.heading, p) { it.muted }
        }

        fun applyHabitRow(v: RemoteViews, look: WidgetLook) {
            val p = reusedPaint(look)
            text(v, R.id.title, p) { it.text }
            text(v, R.id.subtitle, p) { it.muted }
            icon(v, R.id.check, p) { it.accent }
        }

        /** Themes a task list row. */
        fun applyTaskRow(v: RemoteViews, priority: Int, look: WidgetLook) {
            val p = paint(look) ?: return
            text(v, R.id.title, p) { it.text }
            text(v, R.id.date, p) { it.overdue }
            text(v, R.id.time, p) { it.muted }
            text(v, R.id.deadline, p) { it.muted }
            text(v, R.id.deadline_late, p) { it.overdue }
            text(v, R.id.subtasks, p) { it.muted }
            text(v, R.id.project, p) { it.muted }
            if (priority !in 1..3) icon(v, R.id.check, p) { it.muted }
        }

        /** Themes a Calendar widget container and its weekday header. */
        fun applyCalendarHeader(v: RemoteViews, weekdayIds: IntArray, look: WidgetLook) {
            val p = applySurface(v, R.id.widget_root, look)
            text(v, R.id.month, p) { it.text }
            text(v, R.id.updated, p) { it.muted }
            icon(v, R.id.previous, p) { it.muted }
            icon(v, R.id.next, p) { it.muted }
            for (id in weekdayIds) text(v, id, p) { it.muted }
        }

        /** Themes one Calendar day cell. */
        fun applyCalendarCell(cell: RemoteViews, isToday: Boolean, inMonth: Boolean, look: WidgetLook) {
            val p = paint(look) ?: return
            text(cell, R.id.day_number, p) {
                when {
                    isToday -> it.accent
                    inMonth -> it.text
                    else -> it.muted
                }
            }
            icon(cell, R.id.day_dot, p) { it.accent }
        }

        /** Themes a Quick Add widget. */
        fun applyQuickAdd(v: RemoteViews, rootId: Int, iconId: Int, labelId: Int, summaryId: Int?, look: WidgetLook) {
            val p = applySurface(v, rootId, look)
            text(v, labelId, p) { it.text }
            if (summaryId != null) text(v, summaryId, p) { it.muted }
            icon(v, iconId, p) { it.accent }
        }

        /**
         * Themes the Next task widget (android-next-task-widget D1): its surface, words and buttons, and
         * the project's dot in [projectColour] on Android 12 and later (a project's colour is the same by
         * day and night).
         */
        fun applyNextTask(v: RemoteViews, look: WidgetLook, projectColour: Int?) {
            if (projectColour != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val tint = ColorStateList.valueOf(projectColour or (0xFF shl 24))
                v.setColorStateList(R.id.next_dot, "setBackgroundTintList", tint, tint)
            }
            val p = applySurface(v, R.id.widget_root, look) ?: return
            text(v, R.id.next_label, p) { it.accent }
            text(v, R.id.next_title, p) { it.text }
            text(v, R.id.next_detail, p) { it.muted }
            text(v, R.id.next_done, p) { it.onAccent }
            text(v, R.id.next_tomorrow, p) { it.text }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val night = p.night ?: p.day
                v.setColorStateList(R.id.next_done, "setBackgroundTintList", ColorStateList.valueOf(p.day.accent), ColorStateList.valueOf(night.accent))
                v.setColorStateList(R.id.next_tomorrow, "setBackgroundTintList", ColorStateList.valueOf(p.day.track), ColorStateList.valueOf(night.track))
            }
        }

        /** Themes a Completed widget. */
        fun applyCompleted(v: RemoteViews, labelIds: IntArray, hasDays: Boolean, look: WidgetLook) {
            val p = applySurface(v, R.id.completed_root, look)
            text(v, R.id.completed_title, p) { it.text }
            text(v, R.id.completed_count, p) { it.text }
            text(v, R.id.completed_updated, p) { it.muted }
            text(v, R.id.completed_message, p) { it.muted }
            if (hasDays) {
                for (id in labelIds) text(v, id, p) { it.muted }
            }
        }
    }
}

/** The light and dark widget colours of the account's theme. */
data class AppColours(val light: WidgetTheme.Palette, val dark: WidgetTheme.Palette)

/**
 * A widget's look (glow-and-widget-colours D2): its own side ([WidgetTheme]) and the colours of the
 * account's theme, when it has one other than OpenTodo's.
 */
data class WidgetLook(val theme: WidgetTheme, val app: AppColours? = null, val opacity: Int = 100) {
    companion object {
        val DEFAULT = WidgetLook(WidgetTheme.SYSTEM)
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

/**
 * calendar-widget-titles D4: a labelled segmented choice in a widget's sheet, as the theme selector
 * draws it; [options] are a value and its label each.
 */
@Composable
fun <T> WidgetSegmented(
    label: String,
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    val kit = Kit.current
    val accent = kit.color("accent")
    val outerShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    val itemShape = RoundedCornerShape(Tokens.Radius.CONTROL.dp)
    Column(modifier.fillMaxWidth()) {
        BasicText(
            text = label,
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
            for ((value, text) in options) {
                val active = value == selected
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
                            onClick = { onSelect(value) },
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    BasicText(
                        text = text,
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

/** calendar-widget-titles D4: the background choices, solid to clear. */
val WIDGET_OPACITIES = listOf(100, 75, 50, 25, 0)
