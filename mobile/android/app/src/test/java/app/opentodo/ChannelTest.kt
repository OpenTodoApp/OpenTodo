package app.opentodo

import app.opentodo.contract.Contract
import app.opentodo.contract.ShellChannelErrorCode
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** bridge-contract task 3.4: the shell's side of the version 2 channel, on the JVM. */
class ChannelTest {
    private var n = 0
    private val sent = mutableListOf<JSONObject>()
    private val ch = SurfaceChannel { "m${++n}" }.also { it.connect { json -> sent += JSONObject(json) } }

    private fun page(json: String) = ch.receive(json)

    @Test fun subscribeAnswerAndPushesRoundTrip() {
        val values = mutableListOf<Long>()
        val id = ch.subscribe("counts") { values += it.getLong("today") }!!
        val first = sent.single()
        assertEquals(listOf(2L, "m1", "subscribe", "counts"), listOf(first.getLong("v"), first.getString("id"), first.getString("kind"), first.getString("name")))
        page("""{"v":2,"id":"$id","kind":"answer","seq":0,"data":{"inbox":1,"today":2,"locked":false}}""")
        page("""{"v":2,"id":"$id","kind":"push","name":"counts","seq":1,"data":{"inbox":1,"today":3,"locked":false}}""")
        // A repeat or an older push changes nothing; a field this build does not know is ignored.
        page("""{"v":2,"id":"$id","kind":"push","name":"counts","seq":1,"data":{"inbox":1,"today":9,"locked":false}}""")
        page("""{"v":2,"id":"$id","kind":"push","name":"counts","seq":2,"data":{"inbox":1,"today":4,"locked":false},"later":true}""")
        assertEquals(listOf(2L, 3L, 4L), values)
        assertEquals(mapOf("stale" to 1), ch.dropped)
        ch.unsubscribe(id)
        assertEquals("unsubscribe", sent.last().getString("kind"))
        assertEquals(id, sent.last().getString("id"))
        page("""{"v":2,"id":"$id","kind":"push","name":"counts","seq":3,"data":{"inbox":1,"today":5,"locked":false}}""")
        assertEquals(listOf(2L, 3L, 4L), values)
    }

    @Test fun invalidMessagesAreDroppedAndCounted() {
        page("not json")
        page("""{"v":1,"id":"x","kind":"answer"}""")
        page("""{"v":2,"id":"x","kind":"shout"}""")
        page("""{"v":2,"id":"x","kind":"query","name":"counts"}""")
        page("""{"v":2,"id":"nobody","kind":"answer","data":{}}""")
        page("x".repeat(SurfaceChannel.MAX_MESSAGE + 1))
        assertEquals(mapOf("invalid" to 2, "version" to 1, "kind" to 1, "unknown-id" to 1, "size" to 1), ch.dropped)
        assertTrue(sent.isEmpty())
    }

    @Test fun queriesAndIntentsGetTheirAnswer() {
        var counts: SurfaceChannel.Answer? = null
        var refused: SurfaceChannel.Answer? = null
        ch.query("counts") { counts = it }
        ch.intent("complete", JSONObject().put("id", "t")) { refused = it }
        page("""{"v":2,"id":"m1","kind":"answer","data":{"inbox":0,"today":0,"locked":true}}""")
        page("""{"v":2,"id":"m2","kind":"answer","error":{"code":"teapot","message":"no"}}""")
        assertEquals(true, (counts as SurfaceChannel.Answer.Data).data!!.getBoolean("locked"))
        assertEquals(SurfaceChannel.Answer.Failed(null, "no"), refused)
        val failed = mutableListOf<SurfaceChannel.Answer.Failed>()
        ch.subscribe("counts", onFailed = { failed += it }) {}
        page("""{"v":2,"id":"m3","kind":"answer","error":{"code":"limit"}}""")
        assertEquals(listOf(SurfaceChannel.Answer.Failed(ShellChannelErrorCode.LIMIT, null)), failed)
        assertEquals(0, ch.subscriptions)
    }

    @Test fun atMostSixteenSubscriptions() {
        repeat(SurfaceChannel.MAX_SUBSCRIPTIONS) { ch.subscribe("counts") {} }
        assertNull(ch.subscribe("counts") {})
        assertEquals(SurfaceChannel.MAX_SUBSCRIPTIONS, sent.size)
    }

    @Test fun messagesWaitForThePageAndSubscriptionsFollowAReload() {
        val waiting = SurfaceChannel { "w${++n}" }
        waiting.subscribe("counts") {}
        waiting.event("visible")
        val out = mutableListOf<JSONObject>()
        waiting.connect { out += JSONObject(it) }
        assertEquals(listOf("subscribe", "event"), out.map { it.getString("kind") })
        // A new page says ready: it is sent the subscription again, under the same id.
        val events = mutableListOf<String>()
        waiting.on("ready") { events += "ready" }
        waiting.receive("""{"v":2,"id":"e1","kind":"event","name":"ready"}""")
        waiting.receive("""{"v":2,"id":"e2","kind":"event","name":"teleported"}""")
        assertEquals(listOf("ready"), events)
        assertEquals(out[0].toString(), out.last().toString())
    }

    /** native-today-android 2.3: a tap before the page is there is sent when it comes, in order, and once. */
    @Test fun intentsBeforeThePageAreSentInOrderAndOnce() {
        val ch = SurfaceChannel { "q${++n}" }
        ch.intent("task", JSONObject().put("action", "complete")) {}
        ch.intent("task", JSONObject().put("action", "delete")) {}
        val out = mutableListOf<JSONObject>()
        ch.connect { out += JSONObject(it) }
        ch.receive("""{"v":2,"id":"e1","kind":"event","name":"ready"}""")
        val sent = out.filter { it.getString("kind") == "intent" }.map { it.getJSONObject("args").getString("action") }
        assertEquals(listOf("complete", "delete"), sent)
    }

    /** A page that goes away never answers what it was asked: each ends as failed; what waits is kept for the next page. */
    @Test fun whatAGonePageWasAskedFails() {
        val answers = mutableListOf<SurfaceChannel.Answer>()
        ch.intent("sync") { answers += it }
        ch.disconnect()
        assertEquals(listOf(SurfaceChannel.Answer.Failed(null, "page gone")), answers)
        val later = mutableListOf<SurfaceChannel.Answer>()
        ch.intent("sync") { later += it }
        ch.disconnect()
        assertTrue(later.isEmpty())
        val out = mutableListOf<JSONObject>()
        ch.connect { out += JSONObject(it) }
        page("""{"v":2,"id":"${out.single().getString("id")}","kind":"answer","data":{"status":"applied"}}""")
        assertTrue(later.single() is SurfaceChannel.Answer.Data)
        ch.disconnect()
        assertEquals(1, later.size)
    }

    @Test fun pageEventsCarryTheirData() {
        var route: String? = null
        ch.on("navigated") { route = it?.getString("route") }
        page("""{"v":2,"id":"e1","kind":"event","name":"navigated","data":{"route":"/today","canGoBack":true}}""")
        assertEquals("/today", route)
    }

    @Test fun transientCaptureHasTheChannelWithoutScreenOrBackgroundCapabilities() {
        val caps = Bridge.capabilityList(play = true, hasScreen = false, background = false, sdkInt = 34, biometric = false, surfaces = true)
        assertTrue("surfaces" in caps)
        assertTrue(listOf("frame", "background", "biometric", "microphone").none { it in caps })
    }

    @Test fun onlyTheVisibleAppListsSurfacesWithItsSchema() {
        val caps = Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 34, biometric = false, surfaces = true)
        assertTrue("surfaces" in caps)
        assertTrue("drawer-drag" in caps)
        assertTrue("surfaces" !in Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 34, biometric = false, surfaces = true))
        assertTrue(Bridge.script("1.0", caps).contains("schema: ${Contract.VERSION},"))
        assertTrue(!Bridge.script("1.0", caps - "surfaces").contains("schema:"))
    }
}
