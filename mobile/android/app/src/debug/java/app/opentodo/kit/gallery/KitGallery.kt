package app.opentodo.kit.gallery

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.opentodo.R
import app.opentodo.kit.CheckState
import app.opentodo.kit.Kit
import app.opentodo.kit.PriorityCircle
import app.opentodo.kit.Tokens

/**
 * The kit's gallery (native-kit D5): every component in every state, drawn by
 * `KitGalleryActivity` and photographed by `KitGalleryShots` in light, dark, 1.0x and 2.0x.
 * A component task adds its states here. Debug builds only.
 */
class GalleryState(val name: String, val content: @Composable () -> Unit)

/** Every weight of the bundled Inter, as its own instance of the variable face. */
@OptIn(ExperimentalTextApi::class)
private val EVERY_WEIGHT = (100..900 step 100).toList() + 650

@OptIn(ExperimentalTextApi::class)
private fun interAt(w: Int) = FontFamily(Font(R.font.inter, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w))))

@Composable
private fun Label(text: String) = BasicText(text, style = Kit.current.text(Tokens.Type.HINT, "muted"))

val KIT_GALLERY: List<GalleryState> = listOf(
    GalleryState("inter-weights") {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            for (w in EVERY_WEIGHT.sorted()) {
                BasicText("$w  Today, 9:41 · Ångström café", style = Kit.current.text(Tokens.Type.PROSE, "textStrong").copy(fontFamily = interAt(w), fontWeight = FontWeight(w)))
            }
        }
    },
    GalleryState("type-scale") {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            listOf(
                "display" to Tokens.Type.DISPLAY, "h1" to Tokens.Type.H1, "h2" to Tokens.Type.H2, "title" to Tokens.Type.TITLE,
                "h3" to Tokens.Type.H3, "prose" to Tokens.Type.PROSE, "body" to Tokens.Type.BODY, "meta" to Tokens.Type.META, "hint" to Tokens.Type.HINT,
            ).forEach { (name, step) -> BasicText("$name — Plan the week", style = Kit.current.text(step, "textStrong")) }
        }
    },
    GalleryState("priority-circle") {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for ((label, state, enabled) in listOf(Triple("open", CheckState.OPEN, true), Triple("done", CheckState.DONE, true), Triple("pending", CheckState.PENDING, true), Triple("read-only", CheckState.OPEN, false), Triple("read-only done", CheckState.DONE, false))) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    for (p in 1..4) Row(Modifier.height(Tokens.Size.PHONE_ROW.dp)) { PriorityCircle(p, state, "Complete task", {}, enabled = enabled) }
                    Label(label)
                }
            }
        }
    },
)

/** A state on the side's canvas, with its name above it. */
@Composable
fun GalleryFrame(state: GalleryState, modifier: Modifier = Modifier) {
    Column(modifier.background(Kit.current.color("canvas")).padding(Tokens.Space.PAGE_GUTTER.dp)) {
        BasicText(state.name, Modifier.padding(bottom = 8.dp), style = Kit.current.text(Tokens.Type.META, "muted").copy(fontSize = 12.sp))
        state.content()
    }
}
