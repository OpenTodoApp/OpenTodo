package app.opentodo

import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.Sheet
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens
import java.net.URLDecoder
import java.util.UUID

/** Pure helpers for [QuickAddOverlayActivity], unit-tested on the JVM. */
object QuickAddOverlay {
    /** Whether a task submitted from the overlay can be saved in a background run without opening MainActivity. */
    fun canBackgroundSave(quickAddReply: Boolean, locked: Boolean): Boolean = quickAddReply && !locked

    /** Extracts initial quick-add text from an `opentodo-open:/?add=<text>` path, or empty string. */
    fun prefill(path: String?): String {
        if (path.isNullOrEmpty()) return ""
        val q = path.indexOf('?')
        if (q < 0) return ""
        for (pair in path.substring(q + 1).split('&')) {
            val eq = pair.indexOf('=')
            val key = if (eq >= 0) pair.substring(0, eq) else pair
            if (key != "add") continue
            val raw = if (eq >= 0) pair.substring(eq + 1) else ""
            return try {
                URLDecoder.decode(raw, "UTF-8").take(QuickAddNotification.MAX_TEXT)
            } catch (e: Exception) {
                ""
            }
        }
        return ""
    }
}

/**
 * Floating translucent quick-add overlay over the Home Screen (android-quick-add-overlay):
 * drawn with OpenTodo's native kit [Sheet] and synced [KitTheme], opened from the app-icon
 * "Add task" shortcut without launching MainActivity behind it. On submit, saves via
 * [HiddenRun.enqueueQuickAdd] (non-encrypted accounts) and dismisses immediately; encrypted
 * accounts hand the typed text to MainActivity so nothing is lost.
 */
class QuickAddOverlayActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = Prefs(this)
        if (prefs.server == null) {
            startActivity(Intent(this, MainActivity::class.java).setAction(intent?.action).setData(intent?.data).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val initial = QuickAddOverlay.prefill(intent?.data?.schemeSpecificPart)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })

        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        QuickAddOverlaySheet(
                            initialText = initial,
                            onDismiss = { finish() },
                            onSubmit = { raw ->
                                val text = QuickAddNotification.replyText(raw) ?: return@QuickAddOverlaySheet
                                val locked = WidgetModel.parse(prefs.widget)?.locked == true
                                if (QuickAddOverlay.canBackgroundSave(prefs.quickAddReply, locked)) {
                                    HiddenRun.enqueueQuickAdd(this@QuickAddOverlayActivity, text, UUID.randomUUID().toString())
                                    Toast.makeText(this@QuickAddOverlayActivity, R.string.quick_add_overlay_added, Toast.LENGTH_SHORT).show()
                                } else {
                                    startActivity(WidgetStore.openIntent(this@QuickAddOverlayActivity, QuickAddNotification.addPath(text)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                                }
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
private fun QuickAddOverlaySheet(
    initialText: String,
    onDismiss: () -> Unit,
    onSubmit: (String) -> Unit,
) {
    val kit = Kit.current
    var value by remember { mutableStateOf(TextFieldValue(initialText, TextRange(initialText.length))) }
    val focusRequester = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    val canSend = QuickAddNotification.replyText(value.text) != null
    val sendLabel = stringResource(R.string.widget_quick_add_label)
    val hint = stringResource(R.string.quick_add_overlay_hint)

    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
        keyboard?.show()
    }

    Sheet(onDismiss = onDismiss) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 12.dp, top = 6.dp, bottom = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = Tokens.Size.PHONE_ROW.dp)
                    .padding(vertical = 6.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.text.isEmpty()) {
                    BasicText(hint, style = kit.text(Tokens.Type.TITLE, "faint"))
                }
                BasicTextField(
                    value = value,
                    onValueChange = { value = it },
                    textStyle = kit.text(Tokens.Type.TITLE, "textStrong"),
                    cursorBrush = SolidColor(kit.color("accent")),
                    maxLines = 4,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Sentences,
                        imeAction = ImeAction.Send,
                    ),
                    keyboardActions = KeyboardActions(
                        onSend = { if (canSend) onSubmit(value.text) },
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .focusRequester(focusRequester),
                )
            }
            Spacer(Modifier.width(8.dp))
            val accent = kit.color("accent")
            val onAccent = kit.color("onAccent")
            Box(
                Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .alpha(if (canSend) 1f else 0.35f)
                    .background(accent)
                    .semantics { contentDescription = sendLabel }
                    .clickable(
                        remember { MutableInteractionSource() },
                        kit.ripple,
                        enabled = canSend,
                        role = Role.Button,
                        onClick = { onSubmit(value.text) },
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Canvas(Modifier.size(18.dp)) {
                    val stroke = Stroke(2.2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
                    val cx = size.width / 2f
                    drawLine(onAccent, Offset(cx, size.height * 0.82f), Offset(cx, size.height * 0.2f), stroke.width, StrokeCap.Round)
                    val head = androidx.compose.ui.graphics.Path().apply {
                        moveTo(size.width * 0.22f, size.height * 0.45f)
                        lineTo(cx, size.height * 0.18f)
                        lineTo(size.width * 0.78f, size.height * 0.45f)
                    }
                    drawPath(head, onAccent, style = stroke)
                }
            }
        }
    }
}
