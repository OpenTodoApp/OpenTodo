package app.opentodo

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.appcompat.app.AlertDialog
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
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
        val initial = NotificationActions.configured(this)
        val available = NotificationActions.available(this)
        setNotificationContent {
            NotificationActionsSheet(
                initial = initial,
                available = available,
                onDismiss = { finish() },
                onSave = { selected ->
                    NotificationActions.save(this, selected)
                    finish()
                },
            )
        }
    }
}

internal fun ComponentActivity.setNotificationContent(content: @Composable () -> Unit) {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val prefs = Prefs(this)
    val theme = KitTheme(object : ThemeStore {
        override fun load() = prefs.theme
        override fun save(json: String) { prefs.theme = json }
    })

    setContentView(
        ComposeView(this).apply {
            setContent {
                ProvideKit(theme) {
                    content()
                }
            }
        },
    )
}

@Composable
private fun NotificationActionsSheet(
    initial: List<ReminderNotificationAction>,
    available: List<ReminderNotificationAction>,
    onDismiss: () -> Unit,
    onSave: (List<ReminderNotificationAction>) -> Unit,
) {
    val kit = Kit.current
    val context = LocalContext.current
    val saved = rememberSaveable { mutableStateOf(NotificationActions.toJson(initial)) }
    val selected = remember(saved.value) { NotificationActions.parse(saved.value) }

    Sheet(
        onDismiss = onDismiss,
        header = {
            NotificationHeader(stringResource(R.string.notif_actions_title)) { onSave(selected.toList()) }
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
            BasicText(
                text = stringResource(R.string.notif_actions_preview, selected.size, NotificationActions.MAX_ACTIONS),
                modifier = Modifier.padding(bottom = 8.dp),
                style = kit.text(Tokens.Type.META, "muted"),
            )
            val shape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
            Column(Modifier.fillMaxWidth().clip(shape).background(kit.color("raised")).border(1.dp, kit.color("borderSoft"), shape)) {
                val count = minOf(selected.size + 1, NotificationActions.MAX_ACTIONS, available.size)
                repeat(count) { slot ->
                    val current = selected.getOrNull(slot)
                    if (slot > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(kit.color("borderSoft")))
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = Tokens.Size.PHONE_ROW.dp)
                            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) {
                                val options = if (current == null) available - selected.toSet() else available
                                val labels = options.map { context.getString(NotificationActions.labelRes(it)) }.toMutableList()
                                if (current != null && selected.size > 1) labels.add(context.getString(R.string.notif_action_remove))
                                AlertDialog.Builder(context)
                                    .setSingleChoiceItems(labels.toTypedArray(), current?.let(options::indexOf) ?: -1) { dialog, index ->
                                        val next = NotificationActions.replaceSlot(selected, slot, options.getOrNull(index))
                                        saved.value = NotificationActions.toJson(next)
                                        dialog.dismiss()
                                    }
                                    .setNegativeButton(android.R.string.cancel, null)
                                    .show()
                            }
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        BasicText((slot + 1).toString(), Modifier.padding(end = 16.dp), style = kit.text(Tokens.Type.META, "muted"))
                        BasicText(
                            text = stringResource(current?.let(NotificationActions::labelRes) ?: R.string.notif_action_add),
                            modifier = Modifier.weight(1f),
                            style = kit.text(Tokens.Type.BODY, "accentText"),
                        )
                        BasicText(if (current == null) "+" else "›", style = kit.text(Tokens.Type.H3, "muted"))
                    }
                }
            }
        }
    }
}

@Composable
internal fun NotificationHeader(title: String, enabled: Boolean = true, onConfirm: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(
            text = title,
            modifier = Modifier.weight(1f),
            style = kit.text(Tokens.Type.TITLE, "textStrong"),
        )
        Box(
            Modifier
                .clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                .background(kit.color(if (enabled) "accent" else "faint"))
                .clickable(
                    remember { MutableInteractionSource() },
                    kit.ripple,
                    role = Role.Button,
                    enabled = enabled,
                    onClick = onConfirm,
                )
                .padding(horizontal = 14.dp, vertical = 8.dp),
        ) {
            BasicText(stringResource(android.R.string.ok), style = kit.text(Tokens.Type.H3, "onAccent"))
        }
    }
}
