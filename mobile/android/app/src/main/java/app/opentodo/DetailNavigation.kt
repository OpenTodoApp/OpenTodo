package app.opentodo

import app.opentodo.contract.ShellChannelErrorCode
import app.opentodo.contract.ShellNavigate

/** One foreground page. Only the latest tap may follow a list navigation or fall back to a load. */
internal class DetailNavigation(private val channel: SurfaceChannel) {
    private var ready = false
    private var request = 0
    var opened: String? = null
        private set

    init {
        channel.on("ready") { ready = true }
        channel.on("locked") { reset() }
        channel.on("signed-out") { reset() }
    }

    fun cancel() { request++ }

    fun reset() {
        cancel()
        ready = false
        opened = null
    }

    fun open(path: String, fallback: () -> Unit): Boolean {
        val token = ++request
        if (!ready || !channel.connected) return false
        val link = DetailLink.parse(path) ?: return false
        fun navigate(route: String, then: String? = null) {
            channel.intent("navigate", ShellNavigate(route).toJson()) { answer ->
                if (token != request || !channel.connected) return@intent
                when (answer) {
                    is SurfaceChannel.Answer.Data -> if (then != null) navigate(then) else opened = route
                    // An older frame may not speak navigate. Never retry a lock or permission refusal.
                    is SurfaceChannel.Answer.Failed -> if (answer.code == ShellChannelErrorCode.INVALID) fallback()
                }
            }
        }
        // Only a new document consumes ?task=. In a running one, open the list first so the
        // engine records the same Back destination as when the person taps its row.
        if (link.list == null) navigate(link.route) else navigate(link.list, link.route)
        return true
    }
}
