package app.opentodo.surfaces.add

import androidx.compose.runtime.Stable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import app.opentodo.SurfaceChannel
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellChannelErrorCode
import app.opentodo.contract.ShellIntentResult
import app.opentodo.contract.ShellQuickAdd
import app.opentodo.contract.ShellQuickAddChip
import app.opentodo.contract.ShellQuickAddLine
import app.opentodo.contract.ShellQuickAddOption
import app.opentodo.contract.ShellQuickAddPreview
import app.opentodo.contract.ShellQuickAddRange
import app.opentodo.contract.ShellQuickAddSpan
import app.opentodo.contract.ShellQuickAddTool
import app.opentodo.kit.Undo
import app.opentodo.surfaces.list.ListToast

/**
 * The native quick-add sheet's state and its way to the web app (native-quick-add D1 to D5).
 * The line is the person's and never waits; the web app reads it on each edit (the `quick-add`
 * view, asked at most every [THROTTLE_MS]) and answers with the tint, the chips and the tools'
 * options, each saying what to put where. Adding is the `quick-add` intent. Nothing here knows
 * what a token means. Stable: each part of the sheet reads only the state it draws (native-lists-polish D8).
 */
@Stable
class QuickAddSurface(
    /** Runs a block after a delay on the main thread (a test runs it at once or by hand). */
    private val later: (Long, () -> Unit) -> Unit = { ms, f -> MAIN.postDelayed(f, ms) },
    private val now: () -> Long = { android.os.SystemClock.uptimeMillis() },
) {
    var shown by mutableStateOf(false)
        private set
    /** The list the sheet was opened over: its defaults and its project go to the web app. */
    var route = "/"
        private set
    /** The section whose "+" opened the sheet (native-lists-polish D4): each task added goes in it. */
    var section: String? = null
        private set
    var value by mutableStateOf(TextFieldValue(""))
        private set
    /** The parts of the line the person kept as words, where they stand in the line now. */
    var dismissed: List<ShellQuickAddRange> = emptyList()
        private set
    /** The last preview drawn, and the line it was for. */
    var preview by mutableStateOf<ShellQuickAddPreview?>(null)
        private set
    private var previewText = ""
    /** The preview's tint as the line stands now: the edits since it came move it with the words. */
    var spans by mutableStateOf<List<ShellQuickAddSpan>>(emptyList())
        private set
    /** The tool whose options are open over the sheet. */
    var tool by mutableStateOf<ShellQuickAddTool?>(null)
        private set
    var toast by mutableStateOf<ListToast?>(null)
        private set
    /** Bumped when the line is set from outside the field (a tool, a date, a send): the field takes the caret. */
    var serial = 0L
        private set

    /** Whether the line is kept when the sheet closes; false for an encrypted account (D5). */
    var keepDraft = true
    /** Called when the sheet opens or closes, so the frame shows its layer and hides its bar. */
    var changed: () -> Unit = {}
    /** The web sheet is wanted instead: a locked account, or a web app without the view (D4, D5). */
    var fallback: () -> Unit = {}

    /** A capture outside the app returns to the launcher after a local save. */
    interface Capture {
        fun saved()
        fun openApp(line: ShellQuickAddLine)
    }
    var capture: Capture? = null
    var submitting by mutableStateOf(false)
        private set

    private var channel: SurfaceChannel? = null
    private var asked = 0L
    private var drawn = 0L
    private var lastAsk = Long.MIN_VALUE / 2
    private var waiting = false
    private var toasts = 0L

    fun attach(ch: SurfaceChannel?) {
        if (ch === channel) return
        channel = ch
        preview = null
        spans = emptyList()
    }

    /** Opens the sheet for [route] and optional [section], keeping its draft unless [prefill] is supplied. */
    fun open(route: String, section: String? = null, prefill: String? = null) {
        if (prefill != null) value = TextFieldValue(prefill, TextRange(prefill.length))
        this.route = route
        this.section = section
        shown = true
        changed()
        ask()
    }

    fun close() {
        if (!shown || submitting) return
        shown = false
        tool = null
        toast = null
        if (!keepDraft) clear()
        changed()
    }

    /** A lock or a sign-out: the line goes, and the sheet with it. */
    fun forget() {
        clear()
        close()
    }

    /** The words, the dates and the tools before the first open: the sheet draws them at once. */
    fun warm() {
        if (preview == null) ask()
    }

    /** The field changed: the dismissed parts and the tint move with the words, and the web app reads the new line. */
    fun edit(v: TextFieldValue) {
        if (submitting) return
        val before = value.text
        value = v
        if (v.text == before) return
        dismissed = remap(dismissed, before, v.text)
        val moved = remapSpans(spans, before, v.text)
        if (moved != spans) spans = moved
        schedule()
    }

    private fun schedule() {
        if (waiting) return
        waiting = true
        later((lastAsk + THROTTLE_MS - now()).coerceAtLeast(0)) {
            waiting = false
            ask()
        }
    }

    private fun line(): ShellQuickAddLine = ShellQuickAddLine(
        text = value.text,
        caret = value.selection.end.toLong(),
        route = route,
        dismissed = dismissed.ifEmpty { null },
        section = section,
    )

    private fun ask() {
        val ch = channel ?: return
        lastAsk = now()
        val id = ++asked
        val line = line()
        ch.query(VIEW, line.toJson()) { a -> answered(id, line.text, a) }
    }

    private fun answered(id: Long, text: String, a: SurfaceChannel.Answer) {
        // An answer to an older line than the one drawn is dropped.
        if (id < drawn) return
        when (a) {
            is SurfaceChannel.Answer.Data -> {
                val p = a.data?.let { try { ShellQuickAddPreview.fromJson(it) } catch (e: ContractException) { null } } ?: return
                drawn = id
                if (p.locked) return giveWay()
                previewText = text
                // The same answer again (a caret move, a word typed after the last chip) draws nothing.
                if (p != preview) preview = p
                val moved = remapSpans(p.spans, text, value.text)
                if (moved != spans) spans = moved
            }
            // No view on this web app (an older server): the web sheet does it all.
            is SurfaceChannel.Answer.Failed -> if (preview == null) giveWay()
        }
    }

    private fun giveWay() {
        if (!shown) return
        if (capture != null) { fallback(); return }
        close()
        fallback()
    }

    /** The chip's parts stay words: the next preview leaves them in the title. */
    fun dismiss(chip: ShellQuickAddChip) {
        val kept = remap(chip.spans, previewText, value.text)
        if (kept.isEmpty()) return
        dismissed = (dismissed + kept).distinct()
        spans = spans.filterNot { s -> kept.any { it.start == s.start && it.end == s.end } }
        ask()
    }

    fun openTool(t: ShellQuickAddTool) { tool = t }

    fun closeTool() { tool = null }

    /** An option: its token in place of the tool's range, or the whole line it gives. */
    fun pick(o: ShellQuickAddOption) {
        tool?.let { t ->
            val insert = o.insert
            if (insert != null) {
                val text = value.text
                val at = t.range?.let { remap(listOf(it), previewText, text).firstOrNull() }
                    ?: ShellQuickAddRange(start = text.length.toLong(), end = text.length.toLong())
                val start = at.start.toInt().coerceIn(0, text.length)
                val end = at.end.toInt().coerceIn(start, text.length)
                set(text.substring(0, start) + insert + text.substring(end), start + insert.length)
            }
        }
        o.line?.let { set(it, (o.caret ?: it.length.toLong()).toInt()) }
        tool = null
    }

    /** A dashed date: the line with its words. */
    fun date(o: ShellQuickAddOption) = pick(o)

    private fun set(text: String, caret: Int) {
        edit(TextFieldValue(text, TextRange(caret.coerceIn(0, text.length))))
        serial++
    }

    private fun clear() {
        value = TextFieldValue("")
        dismissed = emptyList()
        spans = emptyList()
        serial++
    }

    private val sendable = derivedStateOf { !submitting && value.text.isNotBlank() }
    /** Read by the send button alone, which draws again only when it flips. */
    val canSend: Boolean get() = sendable.value

    /** Adds the line (or each pasted line); the field empties at once and gets the line back if the add fails. */
    fun send() {
        val ch = channel ?: return
        if (!canSend) return
        val line = line()
        val kept = value to dismissed
        val lines = value.text.split('\n').map { it.trim() }.filter { it.isNotEmpty() }
        if (capture == null) {
            clear()
            ask()
        } else submitting = true
        ch.intent(INTENT, ShellQuickAdd(line = line, lines = if (lines.size > 1) lines else null).toJson()) { a ->
            submitting = false
            when (a) {
                is SurfaceChannel.Answer.Data -> {
                    val r = a.data?.let { try { ShellIntentResult.fromJson(it) } catch (e: ContractException) { null } }
                    if (r != null && capture != null) {
                        submitting = true
                        capture?.saved()
                        return@intent
                    }
                    val message = r?.message
                    if (!message.isNullOrEmpty()) toast = ListToast(message, r.undo, ++toasts)
                }
                is SurfaceChannel.Answer.Failed -> {
                    if (value.text.isEmpty()) {
                        value = kept.first
                        dismissed = kept.second
                        serial++
                        ask()
                    }
                    if (a.code == ShellChannelErrorCode.LOCKED) giveWay()
                    else if (capture != null && !a.message.isNullOrEmpty()) toast = ListToast(a.message, null, ++toasts)
                }
            }
        }
    }

    /** More options: the web sheet opens with the line for notes, voice and files (D3). */
    fun more() {
        val ch = channel ?: return
        if (submitting) return
        val line = line()
        capture?.let { it.openApp(line); return }
        clear()
        close()
        ch.intent(INTENT, ShellQuickAdd(line = line, open = true).toJson()) {}
    }

    fun undo(t: ListToast) {
        val ch = channel ?: return
        t.undo?.let { Undo.send(ch, it) }
        if (toast?.serial == t.serial) toast = null
    }

    fun toastGone(t: ListToast) {
        if (toast?.serial == t.serial) toast = null
    }

    companion object {
        const val VIEW = "quick-add"
        const val INTENT = "quick-add"
        /** The web app reads the line at most this often while the person types. */
        const val THROTTLE_MS = 30L
        private val MAIN by lazy { android.os.Handler(android.os.Looper.getMainLooper()) }

        /**
         * [ranges] of [from], where they stand in [to]: before the edit they stay, after it they
         * move by its length, and one the edit touched is gone.
         */
        fun remap(ranges: List<ShellQuickAddRange>, from: String, to: String): List<ShellQuickAddRange> =
            moved(ranges, from, to, { it.start }, { it.end }) { r, s, e -> r.copy(start = s, end = e) }

        fun remapSpans(spans: List<ShellQuickAddSpan>, from: String, to: String): List<ShellQuickAddSpan> =
            moved(spans, from, to, { it.start }, { it.end }) { r, s, e -> r.copy(start = s, end = e) }

        private inline fun <T> moved(items: List<T>, from: String, to: String, start: (T) -> Long, end: (T) -> Long, at: (T, Long, Long) -> T): List<T> {
            if (from == to) return items.filter { end(it) <= to.length }
            var p = 0
            val shorter = minOf(from.length, to.length)
            while (p < shorter && from[p] == to[p]) p++
            var s = 0
            while (s < shorter - p && from[from.length - 1 - s] == to[to.length - 1 - s]) s++
            val oldEnd = from.length - s
            val delta = to.length - from.length
            return items.mapNotNull {
                when {
                    end(it) <= p -> it
                    start(it) >= oldEnd -> at(it, start(it) + delta, end(it) + delta)
                    else -> null
                }
            }
        }
    }
}
