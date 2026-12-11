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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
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
 * Native Kit configuration sheet for Android reminder notification buttons
 * (android-notification-actions): pick and order up to 3 buttons shown on reminder notifications.
 */
class NotificationActionsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val initial = NotificationActions.configured(this)
        val available = NotificationActions.available(this)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        NotificationActionsSheet(
                            initial = initial,
                            available = available,
                            onDismiss = { finish() },
                            onSave = { selected ->
                                NotificationActions.save(this@NotificationActionsActivity, selected)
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
private fun NotificationActionsSheet(
    initial: List<ReminderNotificationAction>,
    available: List<ReminderNotificationAction>,
    onDismiss: () -> Unit,
    onSave: (List<ReminderNotificationAction>) -> Unit,
) {
    val kit = Kit.current
    val selected = remember { mutableStateListOf<ReminderNotificationAction>().apply { addAll(initial) } }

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
                    text = stringResource(R.string.notif_actions_title),
                    modifier = Modifier.weight(1f),
                    style = kit.text(Tokens.Type.TITLE, "textStrong"),
                )
                Box(
                    Modifier
                        .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                        .background(kit.color("accent"))
                        .alpha(if (selected.isNotEmpty()) 1f else 0.4f)
                        .clickable(
                            remember { MutableInteractionSource() },
                            kit.ripple,
                            enabled = selected.isNotEmpty(),
                            role = Role.Button,
                            onClick = { onSave(selected.toList()) },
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
                .heightIn(max = 520.dp)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 18.dp),
        ) {
            // Live preview of the 1..3 notification buttons in order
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
                    text = stringResource(R.string.notif_actions_preview, selected.size, NotificationActions.MAX_ACTIONS),
                    style = kit.text(Tokens.Type.META, "muted"),
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    for (action in selected) {
                        Box(
                            Modifier
                                .clip(CircleShape)
                                .background(kit.color("accentSoft"))
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                        ) {
                            BasicText(
                                text = stringResource(NotificationActions.labelRes(action)),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                style = kit.text(Tokens.Type.META, "accentSoftText"),
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(14.dp))
            val cardShape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(cardShape)
                    .background(kit.color("raised"))
                    .border(1.dp, kit.color("borderSoft"), cardShape),
            ) {
                val all = available
                all.forEachIndexed { idx, action ->
                    val order = selected.indexOf(action)
                    val isSelected = order >= 0
                    val canAdd = isSelected || selected.size < NotificationActions.MAX_ACTIONS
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
                                    if (isSelected) {
                                        if (selected.size > 1) selected.remove(action)
                                    } else if (selected.size < NotificationActions.MAX_ACTIONS) {
                                        selected.add(action)
                                    }
                                },
                            )
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        BasicText(
                            text = stringResource(NotificationActions.labelRes(action)),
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
