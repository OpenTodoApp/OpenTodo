package app.opentodo

import android.os.Bundle
import androidx.activity.ComponentActivity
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens

/**
 * Native Kit configuration sheet for task swipe actions (android-swipe-actions):
 * pick 0 to 3 ordered actions for Swipe right and Swipe left independently.
 */
class SwipeActionsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val initial = SwipeActions.configured(this)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        SwipeActionsSheet(
                            initial = initial,
                            onDismiss = { finish() },
                            onSave = { next ->
                                SwipeActions.save(this@SwipeActionsActivity, next)
                                finish()
                            },
                        )
                    }
                }
            },
        )
    }
}

@Composable
private fun SwipeActionsSheet(
    initial: SwipeActionsConfig,
    onDismiss: () -> Unit,
    onSave: (SwipeActionsConfig) -> Unit,
) {
    val kit = Kit.current
    var side by remember { mutableStateOf("right") }
    val right = remember { mutableStateListOf<SwipeAction>().apply { addAll(initial.right) } }
    val left = remember { mutableStateListOf<SwipeAction>().apply { addAll(initial.left) } }
    val active = if (side == "right") right else left

    Sheet(
        onDismiss = onDismiss,
        header = {
            Row(
                Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp, bottom = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                BasicText(
                    text = stringResource(R.string.swipe_actions_title),
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                )
                Box(
                    Modifier
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(kit.color("accent"))
                        .clickable(
                            remember { MutableInteractionSource() },
                            kit.ripple,
                            role = Role.Button,
                            onClick = { onSave(SwipeActionsConfig(right.toList(), left.toList())) },
                        )
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    BasicText(stringResource(android.R.string.ok), style = kit.text(Tokens.Type.H3, "onAccent"))
                }
            }
        },
    ) {
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(max = 540.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
        ) {
            // Side switcher: Swipe right vs Swipe left
            Row(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SideTab(
                    label = stringResource(R.string.swipe_actions_right),
                    count = right.size,
                    selected = side == "right",
                    modifier = Modifier.weight(1f),
                    onClick = { side = "right" },
                )
                SideTab(
                    label = stringResource(R.string.swipe_actions_left),
                    count = left.size,
                    selected = side == "left",
                    modifier = Modifier.weight(1f),
                    onClick = { side = "left" },
                )
            }

            Spacer(Modifier.height(12.dp))
            // Selected preview strip
            val previewShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(previewShape)
                    .background(kit.color("sunken"))
                    .border(1.dp, kit.color("borderSoft"), previewShape)
                    .padding(12.dp),
            ) {
                BasicText(
                    text = stringResource(R.string.swipe_actions_selected, active.size, SwipeActionsConfig.MAX_PER_SIDE),
                    style = kit.text(Tokens.Type.META, "muted"),
                )
                Spacer(Modifier.height(8.dp))
                if (active.isEmpty()) {
                    BasicText(
                        text = stringResource(R.string.swipe_actions_off),
                        style = kit.text(Tokens.Type.META, "faint"),
                    )
                } else {
                    Row(
                        Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        for (act in active) {
                            Box(
                                Modifier
                                    .clip(CircleShape)
                                    .background(kit.color("accentSoft"))
                                    .padding(horizontal = 10.dp, vertical = 5.dp),
                            ) {
                                BasicText(
                                    text = stringResource(SwipeActions.labelRes(act)),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    style = kit.text(Tokens.Type.META, "accentSoftText"),
                                )
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(12.dp))
            val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(kit.color("raised"))
                    .border(1.dp, kit.color("borderSoft"), cardShape),
            ) {
                val all = SwipeAction.entries
                all.forEachIndexed { idx, act ->
                    val order = active.indexOf(act)
                    val isSelected = order >= 0
                    val canAdd = isSelected || active.size < SwipeActionsConfig.MAX_PER_SIDE
                    Row(
                        Modifier
                            .fillMaxWidth()
                            .heightIn(min = Tokens.Size.PHONE_ROW.dp)
                            .background(kit.color(if (isSelected) "selectedRow" else "raised"))
                            .alpha(if (canAdd) 1f else 0.45f)
                            .clickable(
                                remember { MutableInteractionSource() },
                                kit.ripple,
                                enabled = canAdd,
                                role = Role.Checkbox,
                                onClick = {
                                    if (isSelected) active.remove(act)
                                    else if (active.size < SwipeActionsConfig.MAX_PER_SIDE) active.add(act)
                                },
                            )
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        BasicText(
                            text = stringResource(SwipeActions.labelRes(act)),
                            modifier = Modifier.weight(1f),
                            style = kit.text(Tokens.Type.BODY, if (isSelected) "accentText" else "textStrong"),
                        )
                        Spacer(Modifier.width(8.dp))
                        Box(
                            Modifier
                                .size(24.dp)
                                .clip(CircleShape)
                                .background(kit.color(if (isSelected) "accent" else "sunken"))
                                .border(1.5.dp, kit.color(if (isSelected) "accent" else "border"), CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (isSelected) {
                                BasicText("${order + 1}", style = kit.text(Tokens.Type.META, "onAccent"))
                            }
                        }
                    }
                    if (idx < all.lastIndex) {
                        Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    }
                }
            }
        }
    }
}

@Composable
private fun SideTab(
    label: String,
    count: Int,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.CONTROL.dp)
    Box(
        modifier
            .clip(shape)
            .background(kit.color(if (selected) "accentSoft" else "raised"))
            .border(1.dp, kit.color(if (selected) "accent" else "borderSoft"), shape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Tab, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        BasicText(
            text = "$label ($count)",
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            style = kit.text(Tokens.Type.H3, if (selected) "accentSoftText" else "text"),
        )
    }
}
