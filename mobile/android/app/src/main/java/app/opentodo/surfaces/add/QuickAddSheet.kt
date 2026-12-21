package app.opentodo.surfaces.add

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.opentodo.contract.ShellQuickAddChip
import app.opentodo.contract.ShellQuickAddOption
import app.opentodo.contract.ShellQuickAddSpan
import app.opentodo.contract.ShellQuickAddTool
import app.opentodo.contract.ShellQuickAddToolId
import app.opentodo.kit.Glyph
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Kit
import app.opentodo.kit.Sheet
import app.opentodo.kit.Tokens
import app.opentodo.kit.UndoToast

/**
 * The native quick-add sheet (native-quick-add D3), the web phone sheet's core: the line with
 * its recognised words tinted, the chips with their ×, the misses, the dashed dates, the tool
 * row and send. Every word, chip and option comes from the web app's preview.
 */
@Composable
fun QuickAddSheet(s: QuickAddSurface) {
    if (!s.shown) return
    // The sheet reads only what changes it; the field, the chips and the tools each read their own
    // part, so a keystroke redraws the field alone (native-lists-polish D8).
    val words by remember(s) { derivedStateOf { s.preview?.words } }
    val focus = remember { FocusRequester() }
    // The sheet shows with the keyboard, not two frames before it (OnePlus 6: it sat at the bottom,
    // then jumped); without a keyboard (a hardware one) it shows after [KEYBOARD_WAIT_MS].
    val imeUp = keyboardUp()
    var waited by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        kotlinx.coroutines.delay(KEYBOARD_WAIT_MS)
        waited = true
    }
    val shows = imeUp || waited
    val dialog = dialogWidth()
    Sheet(onDismiss = { s.close() }, Modifier.graphicsLayer { alpha = if (shows) 1f else 0f }, dialogWidth = dialog) {
        Column(Modifier.fillMaxWidth()) {
            s.toast?.let { t ->
                // Each add's toast has its own time: the same "Added" twice is two toasts.
                androidx.compose.runtime.key(t.serial) {
                    UndoToast(
                        t.message, words?.undo ?: "", onUndo = { s.undo(t) }, onGone = { s.toastGone(t) },
                        Modifier.padding(horizontal = 12.dp, vertical = 4.dp).widthIn(max = 480.dp),
                    )
                }
            }
            Field(s, words?.placeholder, focus)
            Chips(s)
            Tools(s)
        }
    }
    s.tool?.let { t -> ToolSheet(t, onDismiss = s::closeTool, onPick = s::pick) }
}

/**
 * Whether the keyboard is up, from the window's own insets: the frame's layers never see the
 * keyboard's insets (the activity's root keeps them as its padding), and the root's padding
 * changing lays the window out again, which reads them anew.
 */
@Composable
private fun keyboardUp(): Boolean {
    val view = LocalView.current
    var up by remember(view) { mutableStateOf(imeVisible(view)) }
    DisposableEffect(view) {
        val listener = android.view.ViewTreeObserver.OnGlobalLayoutListener { up = imeVisible(view) }
        view.viewTreeObserver.addOnGlobalLayoutListener(listener)
        onDispose { view.viewTreeObserver.removeOnGlobalLayoutListener(listener) }
    }
    return up
}

private fun imeVisible(view: android.view.View): Boolean =
    ViewCompat.getRootWindowInsets(view)?.isVisible(WindowInsetsCompat.Type.ime()) == true

/** From 600 dp the sheet is a centred dialog 560 dp wide (native-tablet-android D6); below, a sheet. */
@Composable
private fun dialogWidth(): Int? =
    if (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= app.opentodo.kit.DIALOG_FROM_DP) app.opentodo.kit.DIALOG_DP else null

/** The line, its recognised words tinted; the one part a keystroke redraws. */
@Composable
private fun Field(s: QuickAddSurface, placeholder: String?, focus: FocusRequester) {
    val kit = Kit.current
    val value = s.value
    val spans = s.spans
    val fallback = kit.color("accentSoft")
    val strength = if (kit.dark) Tint.DARK else Tint.LIGHT
    val tint = remember(spans, fallback, strength) { Tint(spans, fallback, strength) }
    val prose = kit.text(Tokens.Type.PROSE, "textStrong")
    val cursor = remember(kit) { SolidColor(kit.color("accent")) }
    val options = remember { KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Send) }
    val actions = remember(s) { KeyboardActions(onSend = { s.send() }) }
    val empty = value.text.isEmpty()
    // The field takes the focus and the keyboard once its own window has the focus: from 600 dp the
    // sheet is a dialog, a window of its own that gets the focus after the activity's, and asking
    // before that left the keyboard shut when the + of a widget opened it on a Fold (GitHub issue #3217).
    val keyboard = LocalSoftwareKeyboardController.current
    val windowFocused = LocalWindowInfo.current.isWindowFocused
    LaunchedEffect(windowFocused) {
        if (windowFocused) {
            focus.requestFocus()
            keyboard?.show()
        }
    }
    // A line set from outside the field (a send empties it, a tool rewrites it): the keyboard starts
    // over from the field's text. Some keyboards kept the sent title as the word being typed and
    // wrote it back with the next key (GitHub issue #3348).
    val view = LocalView.current
    val serial = s.serial
    var seen by remember { mutableStateOf(serial) }
    LaunchedEffect(serial) {
        if (serial == seen) return@LaunchedEffect
        seen = serial
        view.context.getSystemService(android.view.inputmethod.InputMethodManager::class.java)?.restartInput(view)
    }
    Box(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 8.dp)) {
        if (empty) BasicText(placeholder ?: "", style = kit.text(Tokens.Type.PROSE, "faint"))
        BasicTextField(
            value, s::edit,
            Modifier.fillMaxWidth().focusRequester(focus).testTag(FIELD)
                // A hardware Enter sends, as the keyboard's Send does; Shift+Enter is a new line.
                .onPreviewKeyEvent { e ->
                    val enter = e.key == Key.Enter || e.key == Key.NumPadEnter
                    if (enter && !e.isShiftPressed) { if (e.type == KeyEventType.KeyDown) s.send(); true } else false
                }
                // The placeholder names the empty field; with text, the text speaks for itself.
                .semantics { if (empty) placeholder?.let { contentDescription = it } },
            textStyle = prose,
            cursorBrush = cursor,
            visualTransformation = tint,
            maxLines = 6,
            keyboardOptions = options,
            keyboardActions = actions,
        )
    }
}

/**
 * The recognised words, each behind its chip's colour at the web's soft strength (QuickAddTint's
 * `--hue-soft`; native-lists-polish D7), or the soft accent where the web app sent none. The text
 * stays as typed.
 */
private class Tint(private val spans: List<ShellQuickAddSpan>, private val fallback: Color, private val strength: Float) : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val tinted = AnnotatedString.Builder(text).apply {
            for (sp in spans) {
                val a = sp.start.toInt()
                val b = sp.end.toInt()
                val color = sp.color?.let { hex -> parsed(hex)?.copy(alpha = strength) } ?: fallback
                if (a in 0 until b && b <= text.length) addStyle(SpanStyle(background = color), a, b)
            }
        }.toAnnotatedString()
        return TransformedText(tinted, OffsetMapping.Identity)
    }

    override fun equals(other: Any?) = other is Tint && other.spans == spans && other.fallback == fallback && other.strength == strength
    override fun hashCode() = (spans.hashCode() * 31 + fallback.hashCode()) * 31 + strength.hashCode()

    companion object {
        /** The soft step's strength over the canvas, light and dark. */
        const val LIGHT = 0.16f
        const val DARK = 0.30f
        private fun parsed(hex: String): Color? = try { Color(android.graphics.Color.parseColor(hex)) } catch (e: IllegalArgumentException) { null }
    }
}

/** The chips, the misses and, on a line without a date, the dashed dates; one row that scrolls sideways. */
@Composable
private fun Chips(s: QuickAddSurface) {
    val p = s.preview ?: return
    if (!p.parsing) return
    val placeholders = p.placeholders.orEmpty()
    if (p.chips.isEmpty() && p.unmatched.isEmpty() && p.dates.isEmpty() && placeholders.isEmpty()) return
    val kit = Kit.current
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 12.dp).padding(bottom = 10.dp)
            .semantics { contentDescription = p.words.understood },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        for (c in p.chips) Chip(c, onDismiss = { s.dismiss(c) })
        // A miss as the web sheet shows it: a neutral dashed chip with its words, read out.
        for (m in p.unmatched) Dashed(Modifier.semantics(mergeDescendants = true) {}) {
            BasicText(m.text, style = kit.text(Tokens.Type.BODY, "muted"), maxLines = 1)
        }
        // The Date tool offers the same days: the dashed chips are a shortcut, not read out.
        for (d in p.dates) DashedDate(d) { s.date(d) }
        // What the line does not name yet: each opens its tool, as SheetBar's dashed chips do (D7). The tool row says the same, so not read out.
        for (ph in placeholders) {
            val tool = p.tools.firstOrNull { it.id == ph.tool } ?: continue
            val kit = Kit.current
            Dashed(Modifier.clickable(remember { MutableInteractionSource() }, kit.ripple) { s.openTool(tool) }.clearAndSetSemantics {}) {
                GlyphIcon(glyphOf(ph.tool), kit.color("faint"), Modifier.size(14.dp))
                BasicText(ph.label, style = kit.text(Tokens.Type.BODY, "faint"), maxLines = 1)
            }
        }
    }
}

@Composable
private fun Chip(c: ShellQuickAddChip, onDismiss: () -> Unit) {
    val kit = Kit.current
    Row(
        Modifier.heightIn(min = 30.dp).clip(CircleShape).background(kit.color("raised")).border(1.dp, kit.color("border"), CircleShape)
            .padding(start = 10.dp, end = 2.dp, top = 1.dp, bottom = 1.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            Modifier.semantics(mergeDescendants = true) {
                contentDescription = "${c.field}: ${c.text}"
                customActions = listOf(CustomAccessibilityAction(c.dismiss) { onDismiss(); true })
            },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            val color = c.color
            val glyph = CHIP_GLYPHS[c.kind]
            if (color != null) Box(Modifier.size(8.dp).background(Color(android.graphics.Color.parseColor(color)), CircleShape))
            else if (glyph != null) GlyphIcon(glyph, kit.color("muted"), Modifier.size(14.dp))
            BasicText(c.text, style = kit.text(Tokens.Type.BODY, "textStrong"), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(
            Modifier.size(28.dp).clip(CircleShape)
                .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onDismiss)
                .semantics { contentDescription = c.dismiss },
            contentAlignment = Alignment.Center,
        ) { GlyphIcon(Glyph.X, kit.color("faint"), Modifier.size(12.dp)) }
    }
}

@Composable
private fun DashedDate(d: ShellQuickAddOption, onPick: () -> Unit) {
    val kit = Kit.current
    Dashed(Modifier.clickable(remember { MutableInteractionSource() }, kit.ripple, onClick = onPick).clearAndSetSemantics {}) {
        GlyphIcon(Glyph.CALENDAR, kit.color("faint"), Modifier.size(14.dp))
        BasicText(d.label, style = kit.text(Tokens.Type.BODY, "faint"), maxLines = 1)
    }
}

/** A pill with a dashed edge: a date to tap, or words the sheet did not understand. */
@Composable
private fun Dashed(modifier: Modifier, content: @Composable () -> Unit) {
    val line = Kit.current.color("borderInput")
    Row(
        Modifier.heightIn(min = 30.dp).clip(CircleShape)
            .drawBehind {
                drawRoundRect(line, cornerRadius = CornerRadius(size.height / 2), style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
            }
            .then(modifier)
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) { content() }
}

/** The tool row: Date, Reminder, Priority, Project and Label, More options, and send. */
@Composable
private fun Tools(s: QuickAddSurface) {
    val kit = Kit.current
    val p = s.preview
    val hairline = kit.color("border")
    Row(
        Modifier.fillMaxWidth()
            .drawBehind { drawLine(hairline, androidx.compose.ui.geometry.Offset.Zero, androidx.compose.ui.geometry.Offset(size.width, 0f), strokeWidth = 1.dp.toPx()) }
            .padding(horizontal = 10.dp, vertical = 8.dp)
            .semantics { p?.words?.tools?.let { contentDescription = it } },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        for (t in p?.tools.orEmpty()) ToolButton(t) { s.openTool(t) }
        Spacer(Modifier.weight(1f))
        // An icon, as the tools: at 200% font a word pushed send off the edge (3.2).
        p?.words?.more?.let { more ->
            Box(
                Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
                    .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = s::more)
                    .semantics { contentDescription = more },
                contentAlignment = Alignment.Center,
            ) { GlyphIcon(Glyph.MORE, kit.color("muted"), Modifier.size(20.dp)) }
        }
        val on = s.canSend
        Box(
            Modifier.size(36.dp).alpha(if (on) 1f else 0.4f).clip(CircleShape).background(kit.color("accent"))
                .clickable(remember { MutableInteractionSource() }, kit.ripple, enabled = on, role = Role.Button, onClick = s::send)
                .semantics { p?.words?.send?.let { contentDescription = it } }
                .testTag(SEND),
            contentAlignment = Alignment.Center,
        ) { GlyphIcon(Glyph.ARROW_UP, kit.color("onAccent"), Modifier.size(18.dp)) }
    }
}

@Composable
private fun ToolButton(t: ShellQuickAddTool, onClick: () -> Unit) {
    val kit = Kit.current
    val glyph = glyphOf(t.id)
    Box(
        Modifier.size(Tokens.Size.HIT_TARGET.dp).clip(RoundedCornerShape(Tokens.Radius.CONTROL.dp))
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = t.label },
        contentAlignment = Alignment.Center,
    ) { GlyphIcon(glyph, kit.color("muted"), Modifier.size(20.dp)) }
}

private fun glyphOf(id: ShellQuickAddToolId): Glyph = when (id) {
    ShellQuickAddToolId.DATE -> Glyph.CALENDAR
    ShellQuickAddToolId.REMINDER -> Glyph.BELL
    ShellQuickAddToolId.PRIORITY -> Glyph.FLAG
    ShellQuickAddToolId.PROJECT -> Glyph.FOLDER
    ShellQuickAddToolId.LABEL -> Glyph.TAG
}

/** A tool's options in a sheet over the quick-add sheet: a project's or a label's colour beside it. */
@Composable
private fun ToolSheet(t: ShellQuickAddTool, onDismiss: () -> Unit, onPick: (ShellQuickAddOption) -> Unit) {
    val kit = Kit.current
    Sheet(onDismiss, dialogWidth = dialogWidth(), header = {
        BasicText(t.label, Modifier.padding(horizontal = 4.dp, vertical = 8.dp).semantics { heading() }, style = kit.text(Tokens.Type.TITLE, "textStrong"))
    }) {
        LazyColumn(Modifier.fillMaxWidth().heightIn(max = 420.dp).padding(bottom = 12.dp)) {
            items(t.options, key = { it.id }) { o ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = Tokens.Size.HIT_TARGET.dp)
                        .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { onPick(o) }
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    o.color?.let { hex -> Box(Modifier.size(10.dp).background(Color(android.graphics.Color.parseColor(hex)), CircleShape)) }
                    BasicText(o.label, style = kit.text(Tokens.Type.PROSE, "text").copy(fontWeight = FontWeight.Normal), maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

/** The web sheet's icon for a chip's field (FIELD_ICON), by the chip's kind; a project's colour comes first. */
private val CHIP_GLYPHS = mapOf(
    "due" to Glyph.CALENDAR, "someday" to Glyph.CALENDAR, "evening" to Glyph.CALENDAR, "daypart" to Glyph.CALENDAR, "sector" to Glyph.CALENDAR,
    "priority" to Glyph.FLAG, "project" to Glyph.FOLDER, "label" to Glyph.TAG, "recurrence" to Glyph.REPEAT, "reminder" to Glyph.BELL,
)

/** Test tags of the sheet's field and send button. */
/** How long the sheet waits for the keyboard before it shows without one. */
const val KEYBOARD_WAIT_MS = 250L
const val FIELD = "quick-add-field"
const val SEND = "quick-add-send"
