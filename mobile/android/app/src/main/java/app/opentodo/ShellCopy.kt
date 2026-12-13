package app.opentodo

import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream

/** The phone's copy of the web app (ShellCache) answering the web view: the visible app's and the background run's. */
object ShellCopy {
    /** The copy's answer to a request of the server, or null for the network. */
    fun answer(store: ShellStore, request: WebResourceRequest): WebResourceResponse? {
        val path = request.url.path ?: return null
        return when (ShellCache.serve(request.method, path, store.paths())) {
            ShellCache.Serve.PASS -> null
            ShellCache.Serve.SHELL -> response(store, "index.html", document = true)
            ShellCache.Serve.FILE -> ShellCache.relative(path)?.let { response(store, it, document = false) }
        }
    }

    /** A saved copy of one file. A document (the app shell) also gets the page's content security policy. */
    private fun response(store: ShellStore, path: String, document: Boolean): WebResourceResponse? {
        val bytes = store.read(path) ?: return null
        val headers = HashMap<String, String>()
        headers["Cache-Control"] = "no-store"
        if (document) store.csp()?.replace("\n", " ")?.let { headers["Content-Security-Policy"] = it }
        return WebResourceResponse(ShellCache.mime(path), ShellCache.charset(path), 200, "OK", headers, ByteArrayInputStream(bytes))
    }
}
