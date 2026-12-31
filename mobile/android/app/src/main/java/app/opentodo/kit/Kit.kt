package app.opentodo.kit

import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material.ripple.RippleAlpha
import androidx.compose.material.ripple.createRippleModifierNode
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import app.opentodo.R
import app.opentodo.contract.ShellDensity
import app.opentodo.contract.ShellRadius
import app.opentodo.contract.ShellTheme
import app.opentodo.contract.ShellTypeface

/** What a kit component reads (native-kit D6): the side's colours, the shape, the density and the face. */
@Immutable
class KitValues(
    val roles: Roles,
    val dark: Boolean,
    val radius: ShellRadius,
    val density: ShellDensity,
    val fontFamily: FontFamily,
    /** Priority circles (#4109): P1 and P2 checks filled with their colour, unless Settings says Outline. */
    val priorityFilled: Boolean = true,
) {
    /** The colour of a role (`canvas`, `textStrong`, `accent`, ...). */
    fun color(role: String): Color = Color(roles[role])

    /** A step of the type scale in the theme's face, in [color]'s role; sp, so it follows the font scale. */
    fun text(step: TypeStep, color: String = "text"): TextStyle = TextStyle(
        fontFamily = fontFamily,
        fontSize = step.size.sp,
        lineHeight = step.lineHeight.sp,
        fontWeight = FontWeight(step.weight),
        letterSpacing = step.tracking.em,
        color = color(color),
    )

    /** The press ripple, in the side's strong text colour (the ripple only, no material theme). */
    val ripple: IndicationNodeFactory = KitRipple(color("textStrong"))
}

private val RIPPLE_ALPHA = RippleAlpha(draggedAlpha = 0.16f, focusedAlpha = 0.1f, hoveredAlpha = 0.08f, pressedAlpha = 0.1f)

private class KitRipple(private val color: Color) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode =
        createRippleModifierNode(interactionSource, bounded = true, radius = Dp.Unspecified, color = ColorProducer { color }, rippleAlpha = { RIPPLE_ALPHA })

    override fun equals(other: Any?) = other is KitRipple && other.color == color
    override fun hashCode() = color.hashCode()
}

private val LocalKit = staticCompositionLocalOf<KitValues> { error("no kit: wrap the content in ProvideKit") }

/** The kit's values inside [ProvideKit]. */
object Kit {
    val current: KitValues
        @Composable get() = LocalKit.current
}

/** The weights the type scale uses, each an instance of the variable face (Tokens.Type). */
private val INTER_WEIGHTS = listOf(400, 500, 600, 650, 700)

@OptIn(ExperimentalTextApi::class)
private val Inter = FontFamily(
    INTER_WEIGHTS.map { w ->
        Font(R.font.inter, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))
    },
)

fun fontFamily(typeface: ShellTypeface): FontFamily = when (typeface) {
    ShellTypeface.INTER -> Inter
    ShellTypeface.SYSTEM -> FontFamily.Default
    ShellTypeface.SERIF -> FontFamily.Serif
    ShellTypeface.MONO -> FontFamily.Monospace
}

/** Gives [content] the account's theme, following each new `theme` event and the system's side. */
@Composable
fun ProvideKit(theme: KitTheme, systemDark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    var current: ShellTheme? by remember { mutableStateOf(theme.current) }
    DisposableEffect(theme) {
        val off = theme.onChange { current = theme.current }
        onDispose(off)
    }
    val values = remember(current, systemDark) {
        KitValues(theme.roles(systemDark), theme.isDark(systemDark), theme.radius, theme.density, fontFamily(theme.typeface), theme.priorityFilled)
    }
    // The app's own text size overrides the system's font scale, like the web app's root font size.
    val system = LocalDensity.current
    val scale = remember(current) { theme.textScale }
    val density = scale?.let { Density(system.density, it) } ?: system
    CompositionLocalProvider(LocalKit provides values, LocalDensity provides density, content = content)
}
