package app.opentodo

import java.net.URI
import java.net.URISyntaxException
import java.net.URLDecoder
import java.net.URLEncoder

/** The browser may ask to open one task on this server. Never pass its URL to the web view. */
internal object BrowserTaskLink {
    private const val PREFIX = "opentodo://open?url="
    private val encoded = Regex("[a-zA-Z0-9._~%+-]+")

    fun path(link: String, server: String?): String? {
        if (server == null || link.length > 4096 || !link.startsWith(PREFIX)) return null
        val argument = link.substring(PREFIX.length)
        if (!encoded.matches(argument)) return null
        val url = try {
            URI(URLDecoder.decode(argument, "UTF-8"))
        } catch (_: IllegalArgumentException) {
            return null
        } catch (_: URISyntaxException) {
            return null
        }
        if (url.rawUserInfo != null || url.rawAuthority?.endsWith(':') != false || url.rawFragment != null ||
            SignInFlow.originOf(url.toString()) != server || !url.rawPath.startsWith("/task/")) return null

        // Check after decoding too. A separator or a dot segment must never change the route.
        val id = url.path.removePrefix("/task/")
        if (id.isEmpty() || id == "." || id == ".." || id.toByteArray().size > 64 ||
            id.any { it in "/\\%\uFFFD" || it.isISOControl() }) return null
        val escaped = URLEncoder.encode(id, "UTF-8").replace("+", "%20").replace("*", "%2A").replace("%7E", "~")
        // Split before decoding so an escaped '&complete' in another value stays in that value.
        val complete = url.rawQuery?.split('&')?.any { URLDecoder.decode(it.substringBefore('='), "UTF-8") == "complete" } == true
        return "/task/$escaped" + if (complete) "?complete" else ""
    }
}
