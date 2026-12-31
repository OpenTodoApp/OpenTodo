package app.opentodo

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DetailNavigationTest {
    private var next = 0
    private val routes = mutableListOf<String>()
    private val channel = SurfaceChannel { "m${++next}" }.also { ch ->
        ch.connect { routes += JSONObject(it).getJSONObject("args").getString("route") }
    }
    private val links = DetailNavigation(channel)
    private var loads = 0
    private fun open(path: String) = links.open(path) { loads++ }
    private fun event(name: String) = channel.receive("""{"v":2,"id":"e","kind":"event","name":"$name"}""")
    private fun answer(id: Int) = channel.receive("""{"v":2,"id":"m$id","kind":"answer","data":{"status":"applied"}}""")
    private fun refuse(id: Int, code: String = "invalid") = channel.receive("""{"v":2,"id":"m$id","kind":"answer","error":{"code":"$code"}}""")

    @Test fun waitsForReadyAndStopsAtPrivacyAndPageBoundaries() {
        assertFalse(open("/habits"))
        for (event in listOf("locked", "signed-out")) {
            event("ready")
            assertTrue(open("/today?task=t"))
            event(event)
            answer(next)
            assertFalse(open("/habits"))
        }
        event("ready")
        assertFalse(open("/?add="))
        assertTrue(open("/?task=t"))
        channel.disconnect()
        assertFalse(open("/habits"))
        assertEquals(listOf("/today", "/today", "/"), routes)
        assertEquals(0, loads)
    }

    @Test fun noLoadOrSecondStepAfterRefusalOrAChangeOfPage() {
        event("ready")
        for (code in listOf("locked", "forbidden", "not-found")) {
            assertTrue(open("/today?task=a"))
            refuse(next, code)
        }
        assertTrue(open("/?task=b"))
        links.reset()
        event("ready")
        refuse(next)
        assertTrue(open("/habits/read"))
        answer(next)
        assertEquals("/habits/read", links.opened)
        event("signed-out")
        assertEquals(null, links.opened)
        assertEquals(listOf("/today", "/today", "/today", "/", "/habits/read"), routes)
        assertEquals(0, loads)
    }

    @Test fun onlyTheCurrentLinkCanContinueOrFallBack() {
        event("ready")
        assertTrue(open("/today?task=a"))
        assertTrue(open("/?task=b"))
        answer(1)
        answer(2)
        assertEquals(listOf("/today", "/", "/task/b"), routes)
        assertTrue(open("/habits/read"))
        refuse(3)
        assertEquals(0, loads)
        refuse(4)
        assertEquals(1, loads)
    }
}
