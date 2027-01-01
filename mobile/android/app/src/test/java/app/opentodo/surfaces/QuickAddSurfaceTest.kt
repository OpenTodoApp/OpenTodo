package app.opentodo.surfaces

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import app.opentodo.SurfaceChannel
import app.opentodo.contract.ShellQuickAddLine
import app.opentodo.contract.ShellQuickAddRange
import app.opentodo.contract.ShellQuickAddToolId
import app.opentodo.surfaces.add.QuickAddSurface
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The native quick-add sheet's state on the JVM (native-quick-add 2.1), over the fixtures the web
 * app writes (mobile/contract/fixtures/quick-add-*.json): the line is read at most every 30 ms,
 * an older answer is dropped, a tool's option goes where it says, a dismiss keeps the words,
 * and send empties the field and sends the intent.
 */
class QuickAddSurfaceTest {
    private var n = 0
    private val sent = mutableListOf<JSONObject>()
    private val ch = SurfaceChannel { "m${++n}" }.also { it.connect { json -> sent += JSONObject(json) } }
    private var clock = 1_000L
    private val due = mutableListOf<Pair<Long, () -> Unit>>()
    private val s = QuickAddSurface(later = { ms, f -> due += (clock + ms) to f }, now = { clock }).apply { attach(ch) }

    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText())
    private fun data(name: String) = JSONObject(fixture(name).getString("data"))
    private fun queries() = sent.filter { it.getString("kind") == "query" }
    private fun intents() = sent.filter { it.getString("kind") == "intent" }
    private fun answer(id: String, data: JSONObject) = ch.receive(JSONObject().put("v", 2).put("id", id).put("kind", "answer").put("data", data).toString())
    private fun type(text: String) = s.edit(TextFieldValue(text, TextRange(text.length)))
    private fun advance(ms: Long) {
        clock += ms
        val ready = due.filter { it.first <= clock }
        due.removeAll(ready)
        ready.forEach { it.second() }
    }

    @Test fun typingAsksAtMostEveryThirtyMsAndDropsAnOlderAnswer() {
        s.open("/")
        assertEquals(1, queries().size)
        type("C")
        type("Ca")
        type("Cal")
        advance(10)
        assertEquals(1, queries().size)
        advance(25)
        assertEquals(2, queries().size)
        assertEquals("Cal", queries().last().getJSONObject("args").getString("text"))
        // The newer answer first, then the older one: the older is dropped.
        answer(queries()[1].getString("id"), data("quick-add-en.json"))
        answer(queries()[0].getString("id"), data("quick-add-plain.json"))
        assertEquals(3, s.preview!!.chips.size)
    }

    @Test fun aToolsOptionReplacesItsRangeAndADateGivesTheLine() {
        s.open("/")
        val text = "Call Sam tomorrow 9 p1 #Home"
        type(text)
        advance(30)
        answer(queries().last().getString("id"), data("quick-add-en.json"))
        val project = s.preview!!.tools.first { it.id == ShellQuickAddToolId.PROJECT }
        s.openTool(project)
        s.pick(project.options.first { it.label == "Work" })
        assertEquals("Call Sam tomorrow 9 p1 #Work", s.value.text)
        assertEquals(text.length, s.value.selection.end)
        assertNull(s.tool)

        // The reminder tool (quick-add-reminder): after the date, each preset the whole line with its words.
        val tools = s.preview!!.tools
        assertEquals(listOf(ShellQuickAddToolId.DATE, ShellQuickAddToolId.REMINDER), tools.take(2).map { it.id })
        s.openTool(tools[1])
        s.pick(tools[1].options.first { it.id == "offset-60" })
        assertEquals("$text remind me 1 hour before", s.value.text)
        assertEquals(s.value.text.length, s.value.selection.end)

        s.edit(TextFieldValue(""))
        type("Water the plants")
        advance(30)
        answer(queries().last().getString("id"), data("quick-add-plain.json"))
        s.date(s.preview!!.dates.first { it.id == "tomorrow" })
        assertEquals("Water the plants tomorrow", s.value.text)
        assertEquals(25, s.value.selection.end)
    }

    @Test fun aDismissKeepsTheWordsAndMovesWithEdits() {
        s.open("/")
        type("Call Sam tomorrow 9 p1 #Home")
        advance(30)
        answer(queries().last().getString("id"), data("quick-add-en.json"))
        s.dismiss(s.preview!!.chips.first { it.kind == "due" })
        assertEquals(listOf(ShellQuickAddRange(9, 17)), s.dismissed)
        val asked = queries().last().getJSONObject("args").getJSONArray("dismissed").getJSONObject(0)
        assertEquals(9, asked.getInt("start"))
        // Two words typed in front move it; an edit inside it lets it go.
        s.edit(TextFieldValue("Please Call Sam tomorrow 9 p1 #Home"))
        assertEquals(listOf(ShellQuickAddRange(16, 24)), s.dismissed)
        s.edit(TextFieldValue("Please Call Sam tomorow 9 p1 #Home"))
        assertTrue(s.dismissed.isEmpty())
    }

    @Test fun sendEmptiesTheFieldAndGivesTheLineBackIfTheAddFails() {
        s.open("/project/home")
        assertFalse(s.canSend)
        type("Buy stamps")
        s.send()
        assertEquals("", s.value.text)
        val add = intents().last()
        assertEquals("quick-add", add.getString("name"))
        assertEquals("Buy stamps", add.getJSONObject("args").getJSONObject("line").getString("text"))
        assertEquals("/project/home", add.getJSONObject("args").getJSONObject("line").getString("route"))
        answer(add.getString("id"), JSONObject().put("status", "applied").put("undo", "u1").put("message", "Added"))
        assertEquals("Added", s.toast!!.message)

        type("Milk")
        s.send()
        ch.receive("""{"v":2,"id":"${intents().last().getString("id")}","kind":"answer","error":{"code":"invalid"}}""")
        assertEquals("Milk", s.value.text)

        // Pasted lines go as lines.
        s.edit(TextFieldValue("Eggs\nBread\n"))
        s.send()
        assertEquals(listOf("Eggs", "Bread"), intents().last().getJSONObject("args").getJSONArray("lines").let { a -> List(a.length()) { a.getString(it) } })
    }

    @Test fun aLockedAccountGivesWayToTheWebSheet() {
        var web = 0
        s.fallback = { web++ }
        s.open("/")
        val locked = data("quick-add-plain.json").put("locked", true)
        answer(queries().last().getString("id"), locked)
        assertEquals(1, web)
        assertFalse(s.shown)
    }

    @Test fun moreOptionsHandsTheLineToTheWebSheet() {
        s.open("/")
        type("Plan the trip")
        s.more()
        val args = intents().last().getJSONObject("args")
        assertEquals(true, args.getBoolean("open"))
        assertEquals("Plan the trip", args.getJSONObject("line").getString("text"))
        assertFalse(s.shown)
        assertEquals("", s.value.text)
    }

    @Test fun launcherCaptureWaitsForLocalAckAndKeepsTheDraftOnFailure() {
        var saves = 0
        s.capture = object : QuickAddSurface.Capture {
            override fun saved() { saves++ }
            override fun openApp(line: ShellQuickAddLine) = error("Unexpected handoff")
        }
        s.open("/", prefill = "Buy milk")
        s.send()
        s.send()
        s.close()
        assertTrue(s.shown)
        assertFalse(s.canSend)
        assertEquals(1, intents().size)
        assertEquals("Buy milk", s.value.text)
        assertEquals(0, saves)
        ch.receive("""{"v":2,"id":"${intents().last().getString("id")}","kind":"answer","error":{"code":"invalid"}}""")
        assertTrue(s.canSend)
        assertEquals("Buy milk", s.value.text)
        s.send()
        answer(intents().last().getString("id"), JSONObject().put("message", "unrecognized response"))
        assertEquals(0, saves)
        assertTrue(s.canSend)
        assertEquals("Buy milk", s.value.text)
        s.send()
        answer(intents().last().getString("id"), JSONObject().put("status", "queued"))
        assertEquals(1, saves)
    }

    @Test fun launcherMoreOptionsHandsOffTheEditedLineAndDismissedSpans() {
        var editor: ShellQuickAddLine? = null
        s.capture = object : QuickAddSurface.Capture {
            override fun saved() = error("Unexpected save")
            override fun openApp(line: ShellQuickAddLine) { editor = line }
        }
        s.open("/", prefill = "Call Sam tomorrow 9 p1 #Home")
        answer(queries().last().getString("id"), data("quick-add-en.json"))
        s.dismiss(s.preview!!.chips.first { it.kind == "due" })
        s.more()
        assertEquals(s.value.text, editor?.text)
        assertEquals(listOf(ShellQuickAddRange(9, 17)), editor?.dismissed)
        assertTrue(intents().isEmpty())
    }

    @Test fun anEncryptedAccountsLineGoesWithTheSheet() {
        s.keepDraft = false
        s.open("/")
        type("Secret")
        s.close()
        assertEquals("", s.value.text)
        s.keepDraft = true
        s.open("/")
        type("Kept")
        s.close()
        s.open("/")
        assertEquals("Kept", s.value.text)
    }

    @Test fun aSectionsSheetSendsItsSectionAndTheAddButtonsDoesNot() {
        s.open("/project/home", "section:s-later")
        assertEquals("section:s-later", queries().last().getJSONObject("args").getString("section"))
        type("Buy stamps")
        s.send()
        assertEquals("section:s-later", intents().last().getJSONObject("args").getJSONObject("line").getString("section"))
        s.close()
        s.open("/project/home")
        type("Water")
        s.send()
        assertFalse(intents().last().getJSONObject("args").getJSONObject("line").has("section"))
    }

    @Test fun thePreviewsColoursAndPlaceholdersAndTheSameAnswerDrawsNothingNew() {
        s.open("/")
        type("Call Sam tomorrow 9 p1 #Home")
        advance(30)
        answer(queries().last().getString("id"), data("quick-add-en.json"))
        val p = s.preview!!
        assertTrue("each span has its colour", p.spans.all { it.color != null })
        assertEquals(listOf(ShellQuickAddToolId.LABEL), p.placeholders.orEmpty().map { it.tool })
        val spans = s.spans
        // The same answer again: the state keeps its values, so nothing redraws.
        answer(queries().last().getString("id"), data("quick-add-en.json"))
        assertTrue(p === s.preview)
        assertTrue(spans === s.spans)
    }
}
