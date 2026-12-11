package app.opentodo

import app.opentodo.SignInFlow.Decision.BROWSER
import app.opentodo.SignInFlow.Decision.STAY
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The navigation rule of the app's web view (android-sign-in-flows). */
class SignInFlowTest {
    private val server = "https://todo.example.com"
    private val now = 1_000_000L
    private val flow = SignInFlow(server) { now }

    private fun link(url: String) = flow.decide(url, isRedirect = false, hasGesture = true)

    /** The rules both shells share: sign-in/flows.json, which the iPhone app's SignInFlowTests read too. */
    @Test fun sharedCases() {
        val doc = JSONObject(javaClass.classLoader!!.getResource("sign-in/flows.json")!!.readText())
        val cases = doc.getJSONArray("cases")
        assertTrue("the fixture has cases", cases.length() > 0)
        for (i in 0 until cases.length()) {
            val case = cases.getJSONObject(i)
            var clock = 1_000_000L
            val f = SignInFlow(doc.getString("server")) { clock }
            val steps = case.getJSONArray("steps")
            assertTrue("${case.getString("name")} has steps", steps.length() > 0)
            for (j in 0 until steps.length()) {
                val step = steps.getJSONObject(j)
                val where = "${case.getString("name")}, step ${j + 1}: $step"
                when {
                    step.has("link") || step.has("redirect") || step.has("script") -> {
                        val kind = listOf("link", "redirect", "script").first { step.has(it) }
                        val got = f.decide(step.getString(kind), isRedirect = kind == "redirect", hasGesture = kind == "link")
                        val expected = when (step.getString("expect")) {
                            "stay" -> STAY
                            "browser" -> BROWSER
                            else -> throw AssertionError("$where: unknown expect")
                        }
                        assertEquals(where, expected, got)
                    }
                    step.has("started") -> f.started(step.getString("started"))
                    step.has("end") -> f.end()
                    step.has("inSignIn") -> assertEquals(where, step.getBoolean("inSignIn"), f.inSignIn)
                    step.has("wait") -> clock += when (step.getString("wait")) {
                        "almostTimeout" -> SignInFlow.TIMEOUT_MS - 1
                        "timeoutAndMore" -> SignInFlow.TIMEOUT_MS + 1
                        else -> throw AssertionError("$where: unknown wait")
                    }
                    else -> throw AssertionError("$where: unknown step")
                }
            }
        }
    }

    /** Plain http stays only on the home network, also inside a sign-in flow (iPhone: ATS). */
    @Test fun plainHttpToAPublicHostOpensOutside() {
        assertEquals(STAY, flow.decide("https://login.example.org/start", isRedirect = true, hasGesture = false))
        assertTrue(flow.inSignIn)
        assertEquals(BROWSER, flow.decide("http://login.example.org/form", isRedirect = true, hasGesture = false))
        assertEquals(BROWSER, flow.decide("http://203.0.113.9/form", isRedirect = false, hasGesture = false))
        assertEquals(STAY, flow.decide("http://192.168.1.4:8080/login", isRedirect = true, hasGesture = false))
        assertEquals(STAY, flow.decide("http://[fd00::1]/login", isRedirect = true, hasGesture = false))
        val home = SignInFlow("http://192.168.1.4:8080") { now }
        assertEquals(STAY, home.decide("http://192.168.1.4:8080/today", isRedirect = false, hasGesture = true))
        assertEquals(BROWSER, home.decide("http://sso.example.com/login", isRedirect = true, hasGesture = false))
        assertFalse(SignInFlow.secureEnough("http://todo.example.com"))
        assertTrue(SignInFlow.secureEnough("http://nas.local:8080"))
    }

    /** Android only: an intent link from the page is never followed in the web view. */
    @Test fun anIntentLinkOpensOutside() {
        assertEquals(BROWSER, link("intent://scan#Intent;end"))
        assertFalse(flow.inSignIn)
    }

    @Test fun theHiddenRunNeverLeaves() {
        assertTrue(SignInFlow.hiddenRunStays("https://todo.example.com/?reminder=1", server))
        assertFalse(SignInFlow.hiddenRunStays("https://auth.example.com/login", server))
    }

    /** This app's way of writing an origin: no default port, an IPv6 host in brackets. */
    @Test fun origins() {
        assertEquals("https://todo.example.com", SignInFlow.originOf("https://Todo.Example.com:443/a?b#c"))
        assertEquals("http://localhost:8080", SignInFlow.originOf("http://localhost:8080/"))
        assertEquals("http://[::1]:8080", SignInFlow.originOf("http://[::1]:8080/x"))
        assertNull(SignInFlow.originOf("about:blank"))
    }

    /** Which addresses are the server's own: origin/cases.json, which the iPhone app's OriginTests read too. */
    private val originCases: JSONObject by lazy { JSONObject(javaClass.classLoader!!.getResource("origin/cases.json")!!.readText()) }

    @Test fun theServersOwnAddressesFollowTheSharedCases() {
        val list = originCases.getJSONArray("same")
        assertTrue("the fixture has cases", list.length() > 0)
        for (i in 0 until list.length()) {
            val c = list.getJSONObject(i)
            val url = c.getString("url")
            val target = SignInFlow.originOf(url)
            assertEquals(url, c.getBoolean("same"), target != null && target == SignInFlow.originOf(c.getString("server")))
        }
    }

    @Test fun webAddressesAndTheirHostFollowTheSharedCases() {
        val list = originCases.getJSONArray("web")
        assertTrue("the fixture has cases", list.length() > 0)
        for (i in 0 until list.length()) {
            val c = list.getJSONObject(i)
            val url = c.getString("url")
            assertEquals(url, c.getBoolean("web"), SignInFlow.originOf(url) != null)
            assertEquals(url, c.getString("host"), SignInFlow.hostOf(url))
        }
    }
}
