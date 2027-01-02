package app.opentodo

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.opentodo.kit.Kit
import app.opentodo.kit.SidebarIconImage
import app.opentodo.kit.Tokens

/** Shared by the Quick add presets and the pinned list picker. */
@Composable
internal fun Hairline() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Kit.current.color("borderSoft")),
    )
}

@Composable
internal fun OptionCard(content: @Composable () -> Unit) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(kit.color("raised"))
            .border(1.dp, kit.color("borderSoft"), shape),
    ) {
        content()
    }
}

@Composable
internal fun SelectOptionRow(
    label: String,
    selected: Boolean,
    icon: String? = null,
    maxLines: Int = 1,
    onClick: () -> Unit,
) {
    val kit = Kit.current
    val accent = kit.color("accentText")
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
            .background(if (selected) kit.color("selectedRow") else Color.Transparent)
            .semantics { this.selected = selected }
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            SidebarIconImage(icon, kit.color(if (selected) "accentText" else "muted"), Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
        }
        BasicText(
            text = label,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.PROSE, if (selected) "textStrong" else "text"),
            maxLines = maxLines,
            overflow = TextOverflow.Ellipsis,
        )
        if (selected) {
            if (icon != null) Spacer(Modifier.width(8.dp))
            Canvas(Modifier.size(18.dp)) {
                val p = Path().apply {
                    moveTo(size.width * 0.18f, size.height * 0.52f)
                    lineTo(size.width * 0.42f, size.height * 0.76f)
                    lineTo(size.width * 0.84f, size.height * 0.26f)
                }
                drawPath(p, accent, style = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
}
