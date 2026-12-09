package app.opentodo

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

/** A configured-origin request for the cached web app. API requests pass through. */
internal fun ShellStore.response(request: WebResourceRequest): WebResourceResponse? {
    val path = request.url.path ?: return null
    return when (ShellCache.serve(request.method, path, paths())) {
        ShellCache.Serve.PASS -> null
        ShellCache.Serve.SHELL -> cachedResponse("index.html", document = true)
        ShellCache.Serve.FILE -> ShellCache.relative(path)?.let { cachedResponse(it, document = false) }
    }
}

/** A saved copy of one file. A document (the app shell) also gets the page's content security policy. */
private fun ShellStore.cachedResponse(path: String, document: Boolean): WebResourceResponse? {
    val bytes = read(path) ?: return null
    val headers = HashMap<String, String>()
    headers["Cache-Control"] = "no-store"
    if (document) csp()?.replace("\n", " ")?.let { headers["Content-Security-Policy"] = it }
    return WebResourceResponse(ShellCache.mime(path), ShellCache.charset(path), 200, "OK", headers, ByteArrayInputStream(bytes))
}
