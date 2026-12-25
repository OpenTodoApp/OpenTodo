package app.opentodo.kit.gallery

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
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
import app.opentodo.kit.EmptyState
import app.opentodo.kit.PageGlow
import app.opentodo.kit.PageHeader
import app.opentodo.kit.PageTitle
import app.opentodo.kit.PullToSync
import app.opentodo.kit.Sheet
import app.opentodo.kit.SectionHeader
import app.opentodo.kit.UndoToast
import app.opentodo.kit.Kit
import app.opentodo.kit.PriorityCircle
import app.opentodo.kit.RowAction
import app.opentodo.kit.RowFact
import app.opentodo.kit.RowModel
import app.opentodo.kit.TaskRow
import app.opentodo.kit.Tokens
import app.opentodo.contract.ShellBarIcon
import app.opentodo.contract.ShellBarItem
import app.opentodo.contract.ShellTab
import app.opentodo.frame.FrameTabBar
import app.opentodo.frame.FrameTabletRail
import app.opentodo.surfaces.list.WeekStrip
import app.opentodo.contract.ShellListStripDay
import app.opentodo.frame.FrameUi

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
    GalleryState("task-row") {
        Column {
            GALLERY_ROWS.forEach { TaskRow(it, {}, {}) }
        }
    },
    GalleryState("page-header") {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Label("top: clear, the accent light behind the title")
            Box(Modifier.fillMaxWidth().height(220.dp)) {
                PageGlow()
                Column {
                    PageHeader("Today", shown = false)
                    PageTitle("Today", lead = "Friday 5 December · 4 open")
                }
            }
            Label("scrolled: frosted, the title in the bar")
            Box(Modifier.fillMaxWidth().height(160.dp)) {
                Column(Modifier.padding(top = 24.dp)) { GALLERY_ROWS.take(2).forEach { TaskRow(it, {}, {}) } }
                PageHeader("Today", shown = true)
            }
        }
    },
    GalleryState("sheet") {
        Box(Modifier.fillMaxWidth().height(320.dp)) {
            Sheet({}, header = { SectionHeader("Reschedule 3 tasks") }) {
                Column(Modifier.padding(horizontal = 8.dp, vertical = 8.dp)) {
                    listOf("Today", "Tomorrow", "Next week", "Pick a date").forEach { BasicText(it, Modifier.padding(12.dp), style = Kit.current.text(Tokens.Type.PROSE, "textStrong")) }
                }
            }
        }
    },
    GalleryState("pull-to-sync") {
        Box(Modifier.fillMaxWidth().height(200.dp)) {
            PullToSync(syncing = true, onSync = {}, syncingLabel = "Syncing") {
                Column(Modifier.padding(top = 56.dp)) { GALLERY_ROWS.take(2).forEach { TaskRow(it, {}, {}) } }
            }
        }
    },
    GalleryState("section-header") {
        Column {
            SectionHeader("Earlier", count = 3, countLabel = "3 open tasks", action = "Reschedule")
            SectionHeader("Morning", count = 12, countLabel = "12 open tasks")
            SectionHeader("A project with a name long enough to be cut at the end of the line", count = 128, countLabel = "128 open tasks")
            SectionHeader("No count")
        }
    },
    GalleryState("empty-state") {
        Column {
            EmptyState("All clear", detail = "Nothing is due today.", action = "Show completed")
            EmptyState("No tasks")
        }
    },
    GalleryState("undo-toast") {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            UndoToast("Completed “Call the dentist”", "Undo", {}, {}, durationMs = Long.MAX_VALUE)
            UndoToast("Moved 12 tasks to Tomorrow, the day after the long weekend, before the holidays", "Undo", {}, {}, durationMs = Long.MAX_VALUE)
        }
    },
    // native-chrome-android 2.2: the native tab bar on Today with counts and the add button, minimised, and in the person's order without the button.
    GalleryState("frame-tab-bar") {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            FrameTabBar(galleryBar(), reduceMotion = false, onTap = {}, onHold = {}, onAdd = {})
            FrameTabBar(galleryBar().apply { minimised = true }, reduceMotion = false, onTap = {}, onHold = {}, onAdd = {})
            FrameTabBar(galleryBar().apply { add = false; current = ShellTab.UPCOMING; tabs = listOf(ShellTab.UPCOMING, ShellTab.TODAY, ShellTab.INBOX) }, reduceMotion = false, onTap = {}, onHold = {}, onAdd = {})
            // tab-bar-places: the person's places, a saved view open.
            FrameTabBar(galleryBar().apply {
                bar = listOf(
                    ShellBarItem(id = "today", icon = ShellBarIcon.TODAY, name = "Today"),
                    ShellBarItem(id = "calendar", icon = ShellBarIcon.CALENDAR, name = "Calendar"),
                    ShellBarItem(id = "view:v1", icon = ShellBarIcon.VIEW, name = "Next few days"),
                    ShellBarItem(id = "notes", icon = ShellBarIcon.NOTES, name = "Notes"),
                )
                barItem = "view:v1"
            }, reduceMotion = false, onTap = {}, onHold = {}, onAdd = {})
        }
    },
    // calm-mobile 4.2: the tablet's rail, Today current with counts, and an older web app's (Search among the tabs).
    GalleryState("frame-tablet-rail") {
        Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            FrameTabletRail(galleryBar().apply { add = false }, onMenu = {}, onTap = {}, onAdd = {})
            FrameTabletRail(galleryBar().apply { current = ShellTab.PROJECTS }, onMenu = {}, onTap = {}, onAdd = {})
            FrameTabletRail(galleryBar().apply { current = ShellTab.INBOX; projects = false }, onMenu = {}, onTap = {}, onAdd = {})
        }
    },
    // calm-mobile 4.3: Upcoming's week, nothing chosen, a busy day chosen, an empty day chosen (pinned), an older web app's.
    GalleryState("week-strip") {
        Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            WeekStrip(GALLERY_WEEK, Modifier, nothing = "Nothing planned") {}
            WeekStrip(GALLERY_WEEK, Modifier, picked = "d1", nothing = "Nothing planned") {}
            WeekStrip(GALLERY_WEEK, Modifier, picked = "d2", nothing = "Nothing planned", pinned = true) {}
            WeekStrip(GALLERY_WEEK, Modifier) {}
        }
    },
)

private val GALLERY_WEEK = listOf("Fri" to 2L, "Sat" to 0L, "Sun" to 1L, "Mon" to 0L, "Tue" to 4L, "Wed" to 0L, "Thu" to 0L).mapIndexed { i, (d, n) ->
    ShellListStripDay(id = "d$i", label = d, day = (23 + i).toString(), count = n, a11y = "$d ${23 + i}")
}

private fun galleryBar() = FrameUi().apply { shown = true; add = true; inbox = 3; today = 5; current = ShellTab.TODAY }

/** The task rows of the gallery: long titles, every tone and mark, overdue, done, read-only. */
val GALLERY_ROWS = listOf(
    RowModel("1", "Call the dentist", 1, facts = listOf(RowFact("date", "Yesterday", "danger"), RowFact("project", "Health", mark = "hueRedSolid")), checkLabel = "Complete task", actions = listOf(RowAction("reschedule", "Reschedule"))),
    RowModel("2", "Write the quarterly report for the board, with the numbers from finance and the notes from the offsite in Lisbon", 2, facts = listOf(RowFact("time", "14:30", "accent"), RowFact("project", "Work", mark = "hueBlueSolid"), RowFact("labels", "writing, deep work")), checkLabel = "Complete task"),
    RowModel("3", "Water the plants", 3, facts = listOf(RowFact("repeat", "Every 3 days")), checkLabel = "Complete task"),
    RowModel("4", "Buy oat milk", 4, checkLabel = "Complete task"),
    RowModel("5", "Book the train to Turin", 2, done = true, facts = listOf(RowFact("date", "Today")), checkLabel = "Reopen task"),
    RowModel("6", "A task shared read-only", 1, facts = listOf(RowFact("project", "Family", mark = "hueGreenSolid"), RowFact("date", "Fri"), RowFact("time", "9:00"), RowFact("labels", "home"), RowFact("extra", "hidden: fifth fact")), checkLabel = "Complete task", readOnly = true),
)

/** A state on the side's canvas, with its name above it. */
@Composable
fun GalleryFrame(state: GalleryState, modifier: Modifier = Modifier) {
    Column(modifier.background(Kit.current.color("canvas")).padding(Tokens.Space.PAGE_GUTTER.dp)) {
        BasicText(state.name, Modifier.padding(bottom = 8.dp), style = Kit.current.text(Tokens.Type.META, "muted").copy(fontSize = 12.sp))
        state.content()
    }
}
