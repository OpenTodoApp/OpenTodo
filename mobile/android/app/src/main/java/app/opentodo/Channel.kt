package app.opentodo

import app.opentodo.contract.Contract
import app.opentodo.contract.ContractException
import app.opentodo.contract.ShellChannelErrorCode
import app.opentodo.contract.ShellChannelKind
import app.opentodo.contract.ShellChannelMessage
import org.json.JSONObject
import java.util.UUID

/**
 * The version 2 channel, the shell's side (bridge-contract D4 to D7): native surfaces ask the
 * web app for views, subscribe to them, send intents and exchange events, as JSON envelopes
 * read with the generated contract classes. No task semantics here: the web app computes every
 * view and applies every intent.
 *
 * One thread (the main thread): [receive] takes the page's messages, [connect] the way to
 * send to the page (the reply proxy of the top frame). Messages sent before the page has
 * spoken wait, at most [MAX_QUEUED]. When the page says `ready` (a reload, another sign-in)
 * the open subscriptions are sent again, so a surface keeps its view across reloads.
 */
class SurfaceChannel(private val newId: () -> String = { UUID.randomUUID().toString() }) {
    /** The end of a query or an intent. */
    sealed interface Answer {
        data class Data(val data: JSONObject?) : Answer
        /** A failure; [code] is null for one this build does not know. */
        data class Failed(val code: ShellChannelErrorCode?, val message: String?) : Answer
    }

    private class Sub(val name: String, val args: JSONObject?, val onValue: (JSONObject) -> Unit, val onFailed: (Answer.Failed) -> Unit) {
        var seq = -1L
    }

    private var send: ((String) -> Unit)? = null
    /** Messages waiting for the page, with the id of a query's or an intent's answer. */
    private val queued = ArrayDeque<Pair<String?, String>>()
    private val pending = HashMap<String, (Answer) -> Unit>()
    /** Queries and intents the page has, whose answers have not come yet. */
    private val asked = HashSet<String>()
    private val subs = LinkedHashMap<String, Sub>()
    private val listeners = HashMap<String, MutableList<(JSONObject?) -> Unit>>()
    private val drops = LinkedHashMap<String, Int>()

    /** Messages dropped so far, by reason (D4: logged locally, shown in Diagnostics). */
    val dropped: Map<String, Int> get() = drops.toMap()

    /** Subscriptions open now. */
    val subscriptions: Int get() = subs.size

    /** Whether the page has spoken since the web view loaded it. */
    val connected: Boolean get() = send != null

    /** The way to the page; sends what waited. Called with each page message's reply proxy. */
    fun connect(to: (String) -> Unit) {
        send = to
        while (queued.isNotEmpty()) {
            val (answer, json) = queued.removeFirst()
            if (answer != null) asked += answer
            to(json)
        }
    }

    /**
     * The page went away (a new document, or its process ended); messages wait for the next one.
     * What the old page was asked will never be answered: each ends as failed, so a pull to
     * refresh stops spinning and a row hidden for its intent comes back, instead of waiting forever.
     */
    fun disconnect() {
        send = null
        val unanswered = asked.toList()
        asked.clear()
        for (id in unanswered) pending.remove(id)?.invoke(Answer.Failed(null, "page gone"))
    }

    /** A one-off read of view [name]. */
    fun query(name: String, args: JSONObject? = null, done: (Answer) -> Unit) {
        val id = newId()
        pending[id] = done
        post(ShellChannelMessage(id = id, kind = ShellChannelKind.QUERY, name = name, args = args))
    }

    /**
     * Subscribes to view [name]: [onValue] gets its first value and every later one. Returns the
     * subscription's id, or null over [MAX_SUBSCRIPTIONS].
     */
    fun subscribe(name: String, args: JSONObject? = null, onFailed: (Answer.Failed) -> Unit = {}, onValue: (JSONObject) -> Unit): String? {
        if (subs.size >= MAX_SUBSCRIPTIONS) return null
        val id = newId()
        subs[id] = Sub(name, args, onValue, onFailed)
        post(ShellChannelMessage(id = id, kind = ShellChannelKind.SUBSCRIBE, name = name, args = args))
        return id
    }

    fun unsubscribe(id: String) {
        if (subs.remove(id) != null) post(ShellChannelMessage(id = id, kind = ShellChannelKind.UNSUBSCRIBE))
    }

    /** Sends intent [name]; [done] gets the web app's answer (applied, queued or why not). */
    fun intent(name: String, args: JSONObject? = null, done: (Answer) -> Unit) {
        val id = newId()
        pending[id] = done
        post(ShellChannelMessage(id = id, kind = ShellChannelKind.INTENT, name = name, args = args))
    }

    /** Sends one of the shell's events (`visible`, `hidden`, `memory-low`, `frame` with its [data]). */
    fun event(name: String, data: JSONObject? = null) {
        require(name in Contract.SHELL_EVENTS) { "not a shell event: $name" }
        post(ShellChannelMessage(id = newId(), kind = ShellChannelKind.EVENT, name = name, data = data))
    }

    /** Listens for one of the page's events. */
    fun on(name: String, fn: (JSONObject?) -> Unit): () -> Unit {
        val entries = listeners.getOrPut(name) { mutableListOf() }
        entries += fn
        return { entries.remove(fn) }
    }

    /** A message from the page. */
    fun receive(json: String) {
        if (json.length > MAX_MESSAGE || json.toByteArray().size > MAX_MESSAGE) return drop("size")
        val m = try {
            ShellChannelMessage.parse(json)
        } catch (e: ContractException) {
            return drop(if (e.message?.contains(".v:") == true) "version" else "invalid")
        }
        when (m.kind) {
            ShellChannelKind.ANSWER -> answer(m)
            ShellChannelKind.PUSH -> {
                val sub = subs[m.id] ?: return drop("unknown-id")
                val seq = m.seq ?: return drop("invalid")
                val data = m.data ?: return drop("invalid")
                // A push older than what the surface has, or a repeat, changes nothing.
                if (seq <= sub.seq) return drop("stale")
                sub.seq = seq
                sub.onValue(data)
            }
            ShellChannelKind.EVENT -> {
                val name = m.name ?: return drop("invalid")
                // An event this build does not know is ignored (D7).
                if (name !in Contract.PAGE_EVENTS) return
                if (name == "ready") resubscribe()
                listeners[name]?.toList()?.forEach { it(m.data) }
            }
            // The page sends answers, pushes and events only.
            else -> drop("kind")
        }
    }

    private fun answer(m: ShellChannelMessage) {
        val error = m.error
        pending.remove(m.id)?.let { done ->
            asked -= m.id
            done(if (error != null) Answer.Failed(error.code, error.message) else Answer.Data(m.data))
            return
        }
        val sub = subs[m.id] ?: return drop("unknown-id")
        if (error != null) {
            subs.remove(m.id)
            sub.onFailed(Answer.Failed(error.code, error.message))
            return
        }
        val data = m.data ?: return drop("invalid")
        sub.seq = m.seq ?: 0
        sub.onValue(data)
    }

    /** The page is new: it knows none of the subscriptions, so each is sent again. */
    private fun resubscribe() {
        for ((id, sub) in subs) {
            sub.seq = -1
            post(ShellChannelMessage(id = id, kind = ShellChannelKind.SUBSCRIBE, name = sub.name, args = sub.args))
        }
    }

    private fun post(m: ShellChannelMessage) {
        val json = m.toJson().toString()
        val answer = if (m.kind == ShellChannelKind.QUERY || m.kind == ShellChannelKind.INTENT) m.id else null
        if (json.toByteArray().size > MAX_MESSAGE) {
            answer?.let { pending.remove(it)?.invoke(Answer.Failed(null, "too large")) }
            return drop("size")
        }
        val to = send
        if (to != null) {
            if (answer != null) asked += answer
            return to(json)
        }
        if (queued.size >= MAX_QUEUED) {
            // The oldest message goes; a query or an intent among them is told so.
            queued.removeFirst().first?.let { pending.remove(it)?.invoke(Answer.Failed(null, "queue full")) }
            drop("queue")
        }
        queued.addLast(answer to json)
    }

    private fun drop(reason: String) {
        drops[reason] = (drops[reason] ?: 0) + 1
    }

    companion object {
        /** A message is at most 512 KB of UTF-8 (D4). */
        const val MAX_MESSAGE = 512 * 1024
        const val MAX_SUBSCRIPTIONS = 16
        const val MAX_QUEUED = 64
    }
}
