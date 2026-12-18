package app.opentodo

import android.webkit.WebView
import org.json.JSONObject

/** A sign-in provider can be showing, or navigation can occur before the script executes. */
internal fun WebView.evaluateForServer(origin: String, script: String) {
    if (SignInFlow.originOf(url.orEmpty()) != origin) return
    val expected = JSONObject.quote(origin)
    evaluateJavascript("if (window.location.origin === $expected) { $script }", null)
}
