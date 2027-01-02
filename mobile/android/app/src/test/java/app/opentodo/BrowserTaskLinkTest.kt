package app.opentodo

import java.net.URLEncoder
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BrowserTaskLinkTest {
    private val server = "https://todo.example.com"
    private fun link(url: String) = "opentodo://open?url=" + URLEncoder.encode(url, "UTF-8").replace("+", "%20")
    private fun path(url: String) = BrowserTaskLink.path(link(url), server)

    @Test fun onlyTheConfiguredOriginIncludingItsEffectivePort() {
        assertEquals("/task/abc", BrowserTaskLink.path("opentodo://open?url=https%3A%2F%2Ftodo.example.com%2Ftask%2Fabc", server))
        assertEquals("/task/abc", path("HTTPS://TODO.example.com:443/task/abc"))
        for (base in listOf("https://work.example.org:8443", "http://192.168.1.5:8080", "https://[::1]:444")) {
            val address = link("$base/task/abc")
            assertEquals("/task/abc", BrowserTaskLink.path(address, base))
            assertNull(BrowserTaskLink.path(address, server))
            assertNull(BrowserTaskLink.path(link("$server/task/abc"), base))
        }
        assertEquals("/task/a", BrowserTaskLink.path(link("http://localhost:80/task/a"), "http://localhost"))
        assertNull(BrowserTaskLink.path(link("$server/task/abc"), null))
        for (origin in listOf(
            "http://todo.example.com", "$server:8443", "$server:", "$server:bad", "$server:65536",
            "$server.evil.example", "https://elsewhere.org", "https://user:pass@todo.example.com",
            "https://@todo.example.com", "$server@evil.example", "https://evil.example@todo.example.com",
            "javascript://todo.example.com", "https:////todo.example.com", " $server",
        )) assertNull(origin, path("$origin/task/abc"))
    }

    @Test fun handsOnlyTheBareCompletionQuestionToTheVisiblePage() {
        for (query in listOf("complete", "complete=0", "x=y&complete=other&complete", "%63omplete&action=done")) {
            assertEquals(query, "/task/t-1.x_y~z?complete", path("$server/task/t-1.x_y~z?$query"))
        }
        for (query in listOf("completed", "x=complete", "other=%26complete", "add=x", "reminder=r&action=done", "habit=h&background=1")) {
            assertEquals(query, "/task/abc", path("$server/task/abc?$query"))
        }
        assertEquals("/task/a%20b%3Fc%2Cd?complete", path("$server/task/a%20b%3Fc%2Cd?complete=1"))
        assertEquals("/task/%C3%A4%26x%3D%23", path("$server/task/%C3%A4%26x%3D%23"))
        assertEquals("/task/a", path("$server/task/%61"))
    }

    @Test fun noOtherRouteOrAmbiguousSegment() {
        for (route in listOf(
            "/", "/task", "/task/", "/task/a/", "/task/a/b", "/task//a", "/%74ask/a", "/t/a", "/share/a",
            "/task/a%2Fb", "/task/%5ca", "/task/a%252fb", "/task/.", "/task/%2E.", "/task/..%2fother",
            "/task/%00", "/task/a%0d%0ab", "/task/%", "/task/%ff", "/task/a#fragment", "/task/a?%zz",
            "/task/" + "a".repeat(65), "/task/" + "ä".repeat(33),
            "/?complete=a", "/?add=t", "/focus?action=pause", "/habits/h", "/today?task=a", "//elsewhere/task/a",
        )) assertNull(route, path(server + route))
    }

    @Test fun exactPublicEnvelopeNoExtrasOrCallbacks() {
        val valid = link("$server/task/abc")
        for (value in listOf(
            valid.replace("open?", "sso?"), valid.replace("open?", "open/?"), valid.replace("open?", "open:123?"),
            valid.replace("open?", "user@open?"), valid.replace("opentodo:", "https:"), "opentodo://open",
            "opentodo://open?url=$server/task/abc", "opentodo://open?url=%zz", "$valid#ignored",
            "$valid&url=" + valid.substringAfter('='), "$valid&complete", "$valid&add=x", valid.replace("url=", "other="),
        )) assertNull(value, BrowserTaskLink.path(value, server))
    }
}
