package app.opentodo

import android.app.Activity
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.security.KeyChain
import android.webkit.ClientCertRequest
import android.webkit.WebView
import org.json.JSONObject
import java.net.Socket
import java.net.URL
import java.net.URLConnection
import java.security.Principal
import java.security.PrivateKey
import java.security.cert.X509Certificate
import java.util.Locale
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import javax.net.ssl.X509ExtendedKeyManager

/**
 * Client certificates for a server behind mutual TLS (android-client-certificates, #2715). The
 * certificate is one the person installed in Android's credential store; the app keeps only its
 * alias, per host and port, on this phone (kept through sign-out, gone with Change server or
 * "Forget certificate"), and asks Android for the key each time it is used. The key never
 * leaves Android's store and the app never sees a password.
 */
object ClientCerts {
    private const val PREFS = "opentodo-device"
    private const val KEY = "clientCerts"

    /** A remembered alias's key: the host, lower-cased, and its port (443 when absent). */
    fun key(host: String, port: Int): String =
        host.lowercase(Locale.ROOT).trimEnd('.') + ":" + (if (port in 1..65535) port else 443)

    fun key(url: URL): String = key(url.host, if (url.port > 0) url.port else url.defaultPort)

    /** The key of a server address (`https://host[:port]`); null when it is not one. */
    fun keyOf(origin: String): String? = try { URL(origin).takeIf { it.protocol == "https" }?.let { key(it) } } catch (e: Exception) { null }

    /** `{"host:port": "alias"}`; anything unreadable reads as none. */
    fun parse(json: String?): Map<String, String> {
        if (json.isNullOrEmpty()) return emptyMap()
        val o = try { JSONObject(json) } catch (e: Exception) { return emptyMap() }
        return o.keys().asSequence().associateWith { o.optString(it) }.filterValues { it.isNotEmpty() && it.length <= 256 }
    }

    fun toJson(aliases: Map<String, String>): String = JSONObject().apply { aliases.forEach { (k, v) -> put(k, v) } }.toString()

    private fun prefs(context: Context) = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun all(context: Context): Map<String, String> = parse(prefs(context).getString(KEY, null))

    fun alias(context: Context, key: String): String? = all(context)[key]

    fun remember(context: Context, key: String, alias: String) {
        prefs(context).edit().putString(KEY, toJson(all(context) + (key to alias))).apply()
    }

    /**
     * Forgets the alias of [key], or every one when null, and the web view's answers for this run
     * of the app, so the next request for a certificate asks again.
     */
    fun forget(context: Context, key: String? = null) {
        val left = if (key == null) emptyMap() else all(context) - key
        prefs(context).edit().apply { if (left.isEmpty()) remove(KEY) else putString(KEY, toJson(left)) }.apply()
        Handler(Looper.getMainLooper()).post { try { WebView.clearClientCertPreferences(null) } catch (e: Exception) { /* no web view */ } }
    }

    /** A certificate ready to offer: its alias, its key and its chain. */
    class Offer(val alias: String, val key: PrivateKey, val chain: Array<X509Certificate>)

    /**
     * The remembered certificate of [key] with its key and chain, or null when none is remembered
     * or Android no longer has it (removed, or the app's access withdrawn). Blocking: never on the main thread.
     */
    fun offer(context: Context, key: String): Offer? {
        val alias = alias(context, key) ?: return null
        return try {
            val pk = KeyChain.getPrivateKey(context, alias)
            val chain = KeyChain.getCertificateChain(context, alias)
            if (pk != null && !chain.isNullOrEmpty()) Offer(alias, pk, chain) else null
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            null
        } catch (e: Exception) {
            null
        }
    }

    /**
     * The app's own requests to the server (the first-run check, the offline copy, downloads,
     * the sign-in question): with the certificate remembered for its host, offered when the
     * server asks; without one, the connection is left as it was. Blocking.
     */
    fun secure(context: Context, conn: URLConnection) {
        if (conn !is HttpsURLConnection) return
        val offer = offer(context, key(conn.url)) ?: return
        conn.sslSocketFactory = Offering(offer).socketFactory()
    }

    /** Android's certificate picker for [host], with the types and authorities the server asked for; [done] gets the alias or null. */
    fun choose(activity: Activity, host: String, port: Int, keyTypes: Array<String>?, issuers: Array<Principal>?, done: (String?) -> Unit) {
        try {
            KeyChain.choosePrivateKeyAlias(activity, { alias -> done(alias) }, keyTypes, issuers, host, if (port > 0) port else 443, null)
        } catch (e: Exception) {
            done(null)
        }
    }

    private val io by lazy { Executors.newSingleThreadExecutor() }
    private val main by lazy { Handler(Looper.getMainLooper()) }
    /** The requests waiting for the picker, per key: the web view can ask several times at once. */
    private val waiting = HashMap<String, MutableList<ClientCertRequest>>()

    /**
     * The web view asks for a client certificate: the one remembered for its host, else, when
     * [activity] can show it, Android's picker, remembering the choice; cancelled otherwise
     * (a hidden run never asks the person). The web view keeps the answer until the app restarts
     * or [forget] clears it.
     */
    fun answer(context: Context, activity: Activity?, request: ClientCertRequest) {
        val app = context.applicationContext
        val key = key(request.host, request.port)
        io.execute {
            val offer = offer(app, key)
            if (offer != null) return@execute request.proceed(offer.key, offer.chain)
            if (alias(app, key) != null) forget(app, key)
            if (activity == null || activity.isFinishing) return@execute request.cancel()
            main.post {
                val list = waiting[key]
                if (list != null) { list += request; return@post }
                waiting[key] = mutableListOf(request)
                choose(activity, request.host, request.port, request.keyTypes, request.principals) { alias ->
                    io.execute {
                        val chosen = alias?.let { remember(app, key, it); offer(app, key) }
                        main.post {
                            val all = waiting.remove(key).orEmpty()
                            for (r in all) if (chosen != null) r.proceed(chosen.key, chosen.chain) else r.cancel()
                        }
                    }
                }
            }
        }
    }
}

/**
 * A key manager that offers one certificate when the server asks (android-client-certificates D3);
 * trust stays the system's, the user's authorities included.
 */
internal class Offering(private val offer: ClientCerts.Offer) : X509ExtendedKeyManager() {
    fun socketFactory(): javax.net.ssl.SSLSocketFactory =
        SSLContext.getInstance("TLS").apply { init(arrayOf(this@Offering), null, null) }.socketFactory

    override fun chooseClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?): String = offer.alias
    override fun chooseEngineClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, engine: SSLEngine?): String = offer.alias
    override fun getClientAliases(keyType: String?, issuers: Array<out Principal>?): Array<String> = arrayOf(offer.alias)
    override fun getServerAliases(keyType: String?, issuers: Array<out Principal>?): Array<String>? = null
    override fun chooseServerAlias(keyType: String?, issuers: Array<out Principal>?, socket: Socket?): String? = null
    override fun getCertificateChain(alias: String?): Array<X509Certificate>? = if (alias == offer.alias) offer.chain else null
    override fun getPrivateKey(alias: String?): PrivateKey? = if (alias == offer.alias) offer.key else null
}
