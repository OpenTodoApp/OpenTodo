package app.opentodo

import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellFileChunk
import app.opentodo.contract.ShellFocus
import app.opentodo.contract.ShellGeofencePayload
import app.opentodo.contract.ShellHaptic
import app.opentodo.contract.ShellQuickAddRequest
import app.opentodo.contract.ShellSystemBars
import app.opentodo.contract.ShellWidgetData
import app.opentodo.contract.parseShellReminderSchedule
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
}
