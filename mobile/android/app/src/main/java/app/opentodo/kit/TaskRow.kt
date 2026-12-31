package app.opentodo.kit

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.opentodo.contract.ShellDensity

/** A fact on the row's second line: a time, a project, a date (`PhoneRowFact`). [tone] is `danger` or `accent`; [mark] a role drawn as a dot before it (a project's colour). */
data class RowFact(val id: String, val text: String, val tone: String? = null, val mark: String? = null)

/** A fact's dot: a colour role, or a project's own `#rrggbb`. */
@Composable
private fun markColor(mark: String): Color =
    if (mark.startsWith("#") && mark.length == 7) mark.substring(1).toLongOrNull(16)?.let { Color(0xFF000000 or it) } ?: Kit.current.color("muted")
    else Kit.current.color(mark)

/** An action the row offers to screen readers (and later to swipes and its menu): the web app's id and label. */
data class RowAction(val id: String, val label: String)

/**
 * A task row as the web app hands it over (native-kit D4): its words, its check, its facts and
 * its accessible name all come from the view. The kit decides only how they look.
 */
data class RowModel(
    val id: String,
    val title: String,
    val priority: Int,
    val done: Boolean = false,
    /** Closed as Won't do (wont-do D4): faint like done, without the strike. */
    val wontDo: Boolean = false,
    /** A step waiting in sequence (project-flow-modes D6): the title muted, its first fact "After <step>". */
    val waiting: Boolean = false,
    val facts: List<RowFact> = emptyList(),
    /** The name a screen reader reads for the row, as the web app words it. */
    val accessibleName: String = title,
    /** The check's action name ("Complete task", "Reopen task"). */
    val checkLabel: String,
    val actions: List<RowAction> = emptyList(),
    /** The person may not change the task: the check is off. */
    val readOnly: Boolean = false,
    /** The list's rows are Detailed (native-row-details D2): every fact, over more lines. */
    val detailed: Boolean = false,
    /** Show full task titles is on (full-task-titles): the title takes as many lines as it needs. */
    val fullTitle: Boolean = false,
    /** The plain-text start of the task's notes, under the title in a Detailed row. */
    val notes: String? = null,
)

object RowLook {
    /** The row shows at most this many facts (`MAX_ROW_FACTS`). */
    const val MAX_FACTS = 4

    /** The icon before a fact's words, as the phone row draws it (`rowModel`): subtasks and repeat. */
    fun glyph(f: RowFact): Glyph? = when (f.id) {
        "subtasks" -> Glyph.SUBTASKS
        "repeat" -> Glyph.REPEAT
        else -> null
    }

    fun facts(row: RowModel): List<RowFact> = row.facts.take(MAX_FACTS)

    /** The facts' lines: one line of at most four, or in a Detailed row every fact, four to a line. */
    fun factLines(row: RowModel): List<List<RowFact>> =
        if (row.detailed) row.facts.chunked(MAX_FACTS) else facts(row).let { if (it.isEmpty()) emptyList() else listOf(it) }

    /** The title's role: faint when done (struck through unless Won't do), strong otherwise. */
    fun titleRole(row: RowModel): String = if (row.done) "faint" else if (row.waiting) "muted" else "textStrong"

    /** A fact's role by its tone. */
    fun factRole(fact: RowFact): String = when (fact.tone) {
        "danger" -> "danger"
        "accent" -> "accent"
        else -> "muted"
    }

    /** The row's minimum height by density (phone-row-density): 48, or 44 in compact. */
    fun minHeight(density: ShellDensity): Float = if (density == ShellDensity.COMPACT) Tokens.Size.PHONE_ROW_COMPACT else Tokens.Size.PHONE_ROW

    fun check(row: RowModel, pending: Boolean = false): CheckState = when {
        pending -> CheckState.PENDING
        row.done -> CheckState.DONE
        else -> CheckState.OPEN
    }
}

/**
 * The phone's task row (`PhoneRow`): the check in a 48 dp target, the title on up to two lines
 * and one quiet line of at most four facts; a Detailed row (native-row-details) adds two lines of its
 * notes and shows every fact, four to a line. A tap opens the task; the press shows the `selected`
 * fill once the tap is not a scroll; a hold calls [onHold] (Compose waits the platform's tap timeout inside a scrolling
 * list). Screen readers read the web app's name and get its actions.
 */
@Composable
fun TaskRow(
    row: RowModel,
    onCheck: (Check.Ask) -> Unit,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    onAction: (String) -> Unit = {},
    pending: Boolean = false,
    /** A hold on the row: its menu (native-today-android D3). */
    onHold: (() -> Unit)? = null,
    /** Drawn after the text: a parent's fold chevron (native-lists-polish D2). */
    trailing: (@Composable () -> Unit)? = null,
    /**
     * While its list selects (native-list-select): whether the row is ticked. Its mark stands in for
     * the check, and the row's tap ticks it ([onOpen]). Null: the list does not select.
     */
    ticked: Boolean? = null,
) {
    val kit = Kit.current
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val lines = RowLook.factLines(row)
    // No intrinsic measurement (native-lists-android D7): it measured every row twice while a
    // list scrolled. The check's target and the text keep the row's minimum height themselves.
    val minHeight = RowLook.minHeight(kit.density).dp
    Row(
        modifier.fillMaxWidth().heightIn(min = minHeight),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (ticked != null) SelectMark(ticked, Modifier.heightIn(min = minHeight))
        else PriorityCircle(row.priority, RowLook.check(row, pending), row.checkLabel, onCheck, Modifier.heightIn(min = minHeight), enabled = !row.readOnly, wontDo = row.wontDo)
        Column(
            Modifier
                .weight(1f)
                .heightIn(min = minHeight)
                .background(if (pressed) kit.color("selected") else kit.color("canvas").copy(alpha = 0f))
                .combinedClickable(interaction, indication = null, onLongClick = onHold, onClick = onOpen)
                .semantics(mergeDescendants = true) {
                    contentDescription = row.accessibleName
                    if (ticked != null) selected = ticked
                    else customActions = row.actions.map { a -> CustomAccessibilityAction(a.label) { onAction(a.id); true } }
                }
                .padding(top = 8.dp, bottom = 8.dp, end = 16.dp),
            verticalArrangement = Arrangement.Center,
        ) {
            BasicText(
                row.title,
                style = kit.text(Tokens.Type.PROSE, RowLook.titleRole(row)).copy(textDecoration = if (row.done && !row.wontDo) TextDecoration.LineThrough else null),
                maxLines = if (row.fullTitle) Int.MAX_VALUE else 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (row.detailed) row.notes?.let {
                BasicText(it, Modifier.padding(top = 2.dp), style = kit.text(Tokens.Type.META, "muted"), maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            for (facts in lines) {
                Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    facts.forEachIndexed { i, f ->
                        val shrinks = f.id == "project" || f.id == "labels" || facts.size == 1
                        Row(if (shrinks) Modifier.weight(1f, fill = false) else Modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            f.mark?.let { Box(Modifier.size(8.dp).background(markColor(it), CircleShape)) }
                            val style = kit.text(Tokens.Type.META, RowLook.factRole(f))
                            RowLook.glyph(f)?.let { GlyphIcon(it, style.color, Modifier.size(12.dp)) }
                            BasicText(f.text, style = style, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
        trailing?.invoke()
    }
}
