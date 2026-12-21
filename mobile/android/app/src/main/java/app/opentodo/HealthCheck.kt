package app.opentodo

import org.json.JSONObject
import java.io.IOException
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.NoRouteToHostException
import java.net.SocketTimeoutException
import java.net.URI
import java.net.URL
import java.net.Socket
import java.net.UnknownHostException
import java.security.Principal
import java.security.PrivateKey
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import javax.net.ssl.SSLException
import javax.net.ssl.SSLHandshakeException
import javax.net.ssl.X509ExtendedKeyManager

/**
 * The first-run check: `GET <origin>/api/v1/health` must answer `{"status":"ok","version":…}`;
 * when it does not, `/healthz` is asked too, the only route of servers before 1.0.1. Some proxies
 * answer `/healthz` themselves (Pomerium, Google Cloud Run), so it is never asked first.
 * A login wall in front of the server (Pangolin, Authelia, Authentik, Cloudflare Access,
 * oauth2-proxy…) answers with a redirect to its sign-in page or with a sign-in page itself;
 * that is told apart from an address that is simply not OpenTodo (android-sign-in-flows).
 */
object HealthCheck {
    /**
     * [LOGIN_WALL]: a redirect to a sign-in page, or a page refusing access (401/403);
     * [WEB_PAGE]: an ordinary web page, which may be a login wall's or simply another site;
     * [CLIENT_CERT]: the server asked for a client certificate (mutual TLS) and refused the connection: none
     * was chosen yet, or the one offered was not accepted (#2715, android-client-certificates).
     */
    enum class Outcome { OK, NO_NETWORK, NOT_OPENTODO, UNTRUSTED, LOGIN_WALL, WEB_PAGE, CLIENT_CERT }

    data class Answer(val outcome: Outcome, val version: String? = null)

    /** The health routes, in the order they are asked (health-route-alias). */
    val PATHS = listOf("/api/v1/health", "/healthz")

    /**
     * The check's answer from the first route's answer and, unless that one settles it, the
     * second's: a failed connection or a refused certificate fails the same on every path, and an
     * OpenTodo answer is final. Otherwise the second route decides when it answers OK (a server
     * before 1.0.1), and the first route's answer stands (a login wall, a web page).
     */
    fun combine(first: Answer, fallback: () -> Answer): Answer {
        if (first.outcome == Outcome.OK || first.outcome == Outcome.NO_NETWORK || first.outcome == Outcome.UNTRUSTED || first.outcome == Outcome.CLIENT_CERT) return first
        val second = fallback()
        return if (second.outcome == Outcome.OK) second else first
    }

    /** Classifies a failed connection: certificate problems apart from everything else. */
    fun classify(error: Throwable): Outcome {
        var e: Throwable? = error
        while (e != null) {
            if (e is SSLHandshakeException || e is CertificateException) return Outcome.UNTRUSTED
            if (e is SSLException) return Outcome.UNTRUSTED
            if (e is UnknownHostException || e is ConnectException || e is NoRouteToHostException || e is SocketTimeoutException) return Outcome.NO_NETWORK
            e = e.cause
        }
        return Outcome.NO_NETWORK
    }

    /** A failed connection, after the server asked for a client certificate or not ([ClientCertProbe]). */
    fun classify(error: Throwable, clientCertAsked: Boolean): Outcome =
        if (clientCertAsked) Outcome.CLIENT_CERT else classify(error)

    /**
     * Classifies a response to a health route. [location] is the redirect target as
     * sent, [contentType] the response's type. A redirect to a health route elsewhere (another
     * host, http to https) is a moved server, not a login wall: "not an OpenTodo server".
     */
    fun classify(status: Int, body: String?, location: String? = null, contentType: String? = null, origin: String? = null): Answer {
        val html = contentType?.lowercase()?.contains("text/html") == true || body?.trimStart()?.startsWith("<") == true
        if (status in 300..399) return Answer(if (location != null && redirectsToLogin(location, origin)) Outcome.LOGIN_WALL else Outcome.NOT_OPENTODO)
        if ((status == 401 || status == 403) && html) return Answer(Outcome.LOGIN_WALL)
        if (status != 200 || body == null) return Answer(Outcome.NOT_OPENTODO)
        return try {
            val json = JSONObject(body)
            if (json.optString("status") == "ok" && json.has("version")) Answer(Outcome.OK, json.optString("version"))
            else Answer(Outcome.NOT_OPENTODO)
        } catch (e: Exception) {
            Answer(if (html) Outcome.WEB_PAGE else Outcome.NOT_OPENTODO)
        }
    }

    /** True when a redirect leads anywhere but a health route (a sign-in page, the wall's portal). */
    private fun redirectsToLogin(location: String, origin: String?): Boolean {
        val target = try {
            if (origin != null) URI("$origin/healthz").resolve(location.trim()) else URI(location.trim())
        } catch (e: Exception) {
            return false
        }
        return target.path?.trimEnd('/') !in PATHS
    }

    /**
     * Blocking; call off the main thread. Redirects are not followed (another origin is another
     * server). [cookies]: the web view's cookies for the server, so a login wall the person got
     * through in the app lets the check through too. [offer]: the client certificate chosen for
     * the server (android-client-certificates), offered when the server asks.
     */
    fun check(origin: String, cookies: String? = null, offer: ClientCerts.Offer? = null): Answer =
        combine(check(origin, PATHS[0], cookies, offer)) { check(origin, PATHS[1], cookies, offer) }

    private fun check(origin: String, path: String, cookies: String?, offer: ClientCerts.Offer?): Answer {
        val conn = try { URL("$origin$path").openConnection() as HttpURLConnection } catch (e: IOException) { return Answer(classify(e)) }
        val probe = ClientCertProbe(offer)
        return try {
            if (conn is HttpsURLConnection) conn.sslSocketFactory = probe.socketFactory()
            conn.instanceFollowRedirects = false
            conn.connectTimeout = 10_000
            conn.readTimeout = 10_000
            // text/html too: some login walls answer a client that takes no page with a bare 401.
            conn.setRequestProperty("Accept", "application/json, text/html;q=0.5")
            if (!cookies.isNullOrEmpty()) conn.setRequestProperty("Cookie", cookies)
            val status = conn.responseCode
            val body = if (status == 200) conn.inputStream.use { s -> s.readBytes().take(64 * 1024).toByteArray().toString(Charsets.UTF_8) } else null
            classify(status, body, conn.getHeaderField("Location"), conn.contentType, origin)
        } catch (e: IOException) {
            Answer(classify(e, probe.asked))
        } finally {
            conn.disconnect()
        }
    }
}

/**
 * The check's key manager (#2715): it offers the certificate chosen for the server, if any
 * (android-client-certificates), and records whether the server asked for one, so a server behind
 * mutual TLS is named rather than read as a refused certificate or no connection. Trust stays the
 * system's, the user's authorities included.
 */
internal class ClientCertProbe(private val offer: ClientCerts.Offer? = null) : X509ExtendedKeyManager() {
    @Volatile var asked = false
        private set

    fun socketFactory(): javax.net.ssl.SSLSocketFactory =
        SSLContext.getInstance("TLS").apply { init(arrayOf(this@ClientCertProbe), null, null) }.socketFactory

    override fun chooseClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?): String? {
        asked = true
        return offer?.alias
    }

    override fun chooseEngineClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, engine: SSLEngine?): String? {
        asked = true
        return offer?.alias
    }

    override fun getClientAliases(keyType: String?, issuers: Array<out Principal>?): Array<String>? = offer?.let { arrayOf(it.alias) }
    override fun getServerAliases(keyType: String?, issuers: Array<out Principal>?): Array<String>? = null
    override fun chooseServerAlias(keyType: String?, issuers: Array<out Principal>?, socket: Socket?): String? = null
    override fun getCertificateChain(alias: String?): Array<X509Certificate>? = offer?.takeIf { it.alias == alias }?.chain
    override fun getPrivateKey(alias: String?): PrivateKey? = offer?.takeIf { it.alias == alias }?.key
}
