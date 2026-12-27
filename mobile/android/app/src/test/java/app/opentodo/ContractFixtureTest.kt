package app.opentodo

import app.opentodo.contract.Contract
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellChannelKind
import app.opentodo.contract.ShellChannelMessage
import app.opentodo.contract.ShellCounts
import app.opentodo.contract.ShellChrome
import app.opentodo.contract.ShellFrame
import app.opentodo.contract.ShellFrameSetting
import app.opentodo.contract.ShellIntentResult
import app.opentodo.contract.ShellNavStep
import app.opentodo.contract.ShellNavigate
import app.opentodo.contract.ShellNavigated
import app.opentodo.contract.ShellTab
import app.opentodo.contract.ShellTabPress
import app.opentodo.contract.ShellBarPress
import app.opentodo.contract.ShellFileChunk
import app.opentodo.contract.ShellFocus
import app.opentodo.contract.ShellGeofencePayload
import app.opentodo.contract.ShellHaptic
import app.opentodo.contract.ShellQuickAddRequest
import app.opentodo.contract.ShellSystemBars
import app.opentodo.contract.ShellTheme
import app.opentodo.kit.FallbackRoles
import app.opentodo.contract.ShellWidgetData
import app.opentodo.contract.parseShellReminderSchedule
import app.opentodo.contract.parseShellReminderWithdrawals
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
import org.junit.Test

/**
 * The generated contract classes (bridge-contract D2) read every payload of the shared
 * fixtures (mobile/contract/fixtures), write it back unchanged, and refuse the payloads
 * the fixtures list as refused.
 */
class ContractFixtureTest {
    private fun fixture(name: String): JSONObject =
        JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText())

    private val fixtures: List<String> =
        java.io.File(javaClass.classLoader!!.getResource("fixtures/widget.json")!!.toURI()).parentFile!!
            .list()!!.filter { it.endsWith(".json") }.sorted()

    /** Parses [payload] for [method] and writes it back as a JSON value. */
    private fun roundTrip(method: String, payload: String): Any = when (method) {
        "scheduleReminders" -> JSONArray().also { a -> parseShellReminderSchedule(payload).forEach { a.put(it.toJson()) } }
        "withdrawReminders" -> JSONArray().also { a -> parseShellReminderWithdrawals(payload).forEach { a.put(it.toJson()) } }
        "publishWidget" -> ShellWidgetData.parse(payload).toJson()
        "scheduleGeofences" -> ShellGeofencePayload.parse(payload).toJson()
        "publishFocus" -> ShellFocus.parse(payload).toJson()
        "setSystemBars" -> ShellSystemBars.parse(payload).toJson()
        "quickAddNotification" -> ShellQuickAddRequest.parse(payload).toJson()
        "saveFile" -> ShellFileChunk.parse(payload).toJson()
        else -> error("no contract class for $method")
    }

    private fun same(expected: String, actual: Any, label: String) {
        val e = org.json.JSONTokener(expected).nextValue()
        assertEquals(label, e.toString().let(::canonical), actual.toString().let(::canonical))
    }

    /** JSON text with object keys sorted, so field order does not matter. */
    private fun canonical(text: String): String {
        fun walk(v: Any?): Any? = when (v) {
            is JSONObject -> java.util.TreeMap<String, Any?>().also { m -> v.keys().forEach { k -> m[k] = walk(v.get(k)) } }
            is JSONArray -> List(v.length()) { walk(v.get(it)) }
            is Number -> v.toDouble()
            else -> v
        }
        return walk(org.json.JSONTokener(text).nextValue()).toString()
    }

    @Test
    fun everyPayloadReadsAndWritesBackUnchanged() {
        var seen = 0
        for (name in fixtures) {
            val f = fixture(name)
            val method = f.optString("method")
            if (f.has("payload")) { same(f.getString("payload"), roundTrip(method, f.getString("payload")), name); seen++ }
            if (method == "setSystemBars") f.optJSONArray("handed")?.let { a -> for (i in 0 until a.length()) { val p = a.getJSONObject(i).getString("payload"); same(p, roundTrip(method, p), name); seen++ } }
            val calls = f.optJSONArray("calls")
            if (calls != null && method in setOf("saveFile", "quickAddNotification")) for (i in 0 until calls.length()) {
                val c = calls.get(i)
                val p = if (c is JSONObject) c.getString("json") else c as String
                same(p, roundTrip(method, p), name); seen++
            }
        }
        assert(seen > 30) { "only $seen payloads read" }
    }

    @Test
    fun refusedPayloadsThrow() {
        for (name in listOf("system-bars.json", "save-file.json")) {
            val f = fixture(name)
            val refused = f.getJSONArray("refused")
            for (i in 0 until refused.length()) {
                val p = refused.getString(i)
                assertThrows("$name: $p", ContractException::class.java) { roundTrip(f.getString("method"), p) }
            }
        }
    }

    @Test
    fun unknownFieldsAreIgnoredAndUnknownValuesRefused() {
        val bars = ShellSystemBars.parse("""{"color":"#047857","dark":true,"later":1}""")
        assertEquals(ShellSystemBars("#047857", true), bars)
        assertThrows(ContractException::class.java) { ShellFocus.parse("""{"v":1,"state":"sleeping"}""") }
        assertThrows(ContractException::class.java) { ShellFocus.parse("""{"v":2,"state":"none"}""") }
        assertEquals(ShellHaptic.SUCCESS, ShellHaptic.fromWire("success"))
        // The additive rule: a value added by a newer web app reads as absent in an optional
        // field and is dropped from an array; only a required field refuses it.
        assertNull(ShellFocus.parse("""{"v":1,"state":"paused","mode":"zen"}""").mode)
        val w = ShellWidgetData.parse("""{"updatedAt":1,"locked":false,"count":0,"overdue":0,"tasks":[],"actions":["complete","later"]}""")
        assertEquals(listOf(app.opentodo.contract.ShellWidgetAction.COMPLETE), w.actions)
        assertNull(ShellHaptic.fromWire(fixture("haptics.json").getString("unknown")))
    }

    @Test
    fun countsViewsReadAsTheShellShowsThem() {
        for (name in fixtures.filter { it.startsWith("counts-") }) {
            val f = fixture(name)
            val c = ShellCounts.parse(f.getString("data"))
            val want = f.getJSONObject("expect")
            assertEquals(name, want.getLong("inbox"), c.inbox)
            assertEquals(name, want.getLong("today"), c.today)
            assertEquals(name, want.getBoolean("locked"), c.locked)
            assertEquals(name, want.getBoolean("encrypted"), c.encrypted ?: false)
            val next = want.optJSONObject("next")
            assertEquals(name, next?.getString("id"), c.nextTimedToday?.id)
            assertEquals(name, next?.getString("time"), c.nextTimedToday?.time)
            assertEquals(name, next?.optString("title")?.takeIf { next.opt("title") != JSONObject.NULL }, c.nextTimedToday?.title)
            val tabs = want.optJSONArray("tabs")?.let { a -> (0 until a.length()).map { a.getString(it) } }
            assertEquals(name, tabs, c.tabs?.map { it.wire })
            assertEquals(name, JSONObject(f.getString("data")).toString(), c.toJson().toString())
        }
    }

    /** native-kit 1.2: the theme events read as sent; OpenTodo's own roles are the generated fallback table. */
    @Test
    fun themeEventsReadAsSent() {
        for (name in fixtures.filter { it.startsWith("theme-") }) {
            val f = fixture(name)
            val t = ShellTheme.parse(f.getString("data"))
            val want = f.getJSONObject("expect")
            assertEquals(name, want.optString("side").takeIf { want.opt("side") != JSONObject.NULL }, t.side?.wire)
            assertEquals(name, want.getString("density"), t.density.wire)
            assertEquals(name, want.getString("typeface"), t.typeface.wire)
            assertEquals(name, want.optLong("listSize").takeIf { want.opt("listSize") != JSONObject.NULL }, t.listSize)
            assertEquals(name, want.getJSONObject("radius").getDouble("card"), t.radius.card, 0.0)
            assertEquals(name, want.getInt("roles"), t.light.size)
            for (side in listOf("light", "dark")) {
                val roles = if (side == "light") t.light else t.dark
                val picked = want.getJSONObject(side)
                for (k in picked.keys()) assertEquals("$name $side $k", picked.getString(k), roles[k])
            }
            // A map's keys keep no order, so the round trip is compared as values.
            assertEquals(name, t, ShellTheme.parse(t.toJson().toString()))
        }
        val default = ShellTheme.parse(fixture("theme-default.json").getString("data"))
        val hex = { argb: Long -> "#%06x".format(argb and 0xFFFFFF) + if (argb ushr 24 == 0xFFL) "" else "%02x".format(argb ushr 24) }
        assertEquals(default.light, FallbackRoles.LIGHT.mapValues { hex(it.value) })
        assertEquals(default.dark, FallbackRoles.DARK.mapValues { hex(it.value) })
    }

    @Test
    fun channelMessagesReadAndRefusedOnesThrow() {
        val messages = fixture("channel-messages.json")
        assertEquals(Contract.VERSION.toLong(), messages.getLong("version"))
        val list = messages.getJSONArray("messages")
        for (i in 0 until list.length()) {
            val raw = list.getJSONObject(i).getString("message")
            val m = ShellChannelMessage.parse(raw)
            when {
                m.kind == ShellChannelKind.ANSWER && m.error == null && m.id.startsWith("i-") -> ShellIntentResult.fromJson(m.data!!)
                m.kind == ShellChannelKind.PUSH || (m.kind == ShellChannelKind.ANSWER && m.error == null) -> ShellCounts.fromJson(m.data!!)
                m.kind == ShellChannelKind.EVENT && m.name == "navigated" -> ShellNavigated.fromJson(m.data!!).let { n ->
                    // A pushed page carries its depth and step; an older page sends neither.
                    assertEquals(raw, if (n.route == "/today") null else ShellNavStep.PUSH, n.step)
                    assertEquals(raw, if (n.route == "/today") null else 2L, n.depth)
                }
                m.kind == ShellChannelKind.EVENT && m.name == "frame" -> assertEquals(64L, ShellFrame.fromJson(m.data!!).insetBottom)
                m.kind == ShellChannelKind.EVENT && m.name == "chrome" -> ShellChrome.fromJson(m.data!!).let { assertTrue(it.shown && it.minimised && !it.add) }
                m.kind == ShellChannelKind.EVENT && m.name == "frame-setting" -> assertEquals(false, ShellFrameSetting.fromJson(m.data!!).on)
                m.kind == ShellChannelKind.INTENT -> {
                    assertTrue(raw, m.name in Contract.INTENTS)
                    when (m.name) {
                        "tab" -> ShellTabPress.fromJson(m.args!!).let { assertEquals(ShellTab.INBOX, it.tab); assertEquals(true, it.hold) }
                        "navigate" -> assertEquals("/upcoming", ShellNavigate.fromJson(m.args!!).route)
                        "item" -> assertEquals("view:v1", ShellBarPress.fromJson(m.args!!).id)
                    }
                }
                m.kind == ShellChannelKind.EVENT -> assertTrue(raw, m.name in Contract.PAGE_EVENTS + Contract.SHELL_EVENTS)
            }
            if (m.id == "q-3") { assertNotNull(m.error); assertNull(m.error!!.code) }
        }
        val refused = fixture("channel-refused.json").getJSONArray("refused")
        for (i in 0 until refused.length()) {
            val r = refused.getJSONObject(i)
            assertThrows(r.getString("why"), ContractException::class.java) { ShellChannelMessage.parse(r.getString("message")) }
        }
    }
}
