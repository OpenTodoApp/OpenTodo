package app.opentodo

/**
 * Whether the server answered the page the web view asked it for while the launch screen holds
 * (android-unreachable-server). Each page sent to the network then gets a ticket; anything that
 * comes back, or a newer page, voids it, so only the deadline of a page nothing answered is [due].
 * The web view asks from its network thread and answers on the main thread, so every member is
 * synchronized: a ticket is taken at the request itself, before any answer to it can arrive.
 *
 * Answers carry no identity: a late answer of an older page (its error, its finished load, one of
 * its files) also voids a newer ticket. That errs towards waiting for the network, as before,
 * never towards cutting a load short.
 */
class AnswerWatch {
    private val lock = Any()
    private var ticket = 0
    private var url: String? = null

    /** A page went to the network: its ticket for the deadline, or null when the launch screen is not [holding]. */
    fun asked(page: String, holding: Boolean): Int? = synchronized(lock) {
        if (!holding) return null
        url = page
        ++ticket
    }

    /** Something came back (a page, one of its files, a redirect, an error, a download): no deadline is due. */
    fun answered() = synchronized(lock) {
        ticket++
        url = null
    }

    /** True when request [t] is still the latest and nothing answered it. */
    fun due(t: Int): Boolean = synchronized(lock) { t == ticket && url != null }

    /** The page still waiting for an answer, or null. */
    fun waiting(): String? = synchronized(lock) { url }
}
