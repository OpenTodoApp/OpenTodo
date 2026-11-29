package app.opentodo

/**
 * Whether the server answered the page the web view asked it for while the launch screen holds
 * (android-unreachable-server). Each page sent to the network gets a ticket; anything that comes
 * back, or a newer page, voids it, so only the deadline of a page nothing answered is [due].
 *
 * Answers carry no identity: a late answer of an older page (its error, its finished load) also
 * voids a newer ticket. That errs towards waiting for the network, as before, never towards
 * cutting a load short.
 */
class AnswerWatch {
    private var ticket = 0
    private var url: String? = null

    /** A page went to the network: its ticket, for the deadline. */
    fun asked(page: String): Int {
        url = page
        return ++ticket
    }

    /** Something came back (a page, a redirect, an error, a download): no deadline is due. */
    fun answered() {
        ticket++
        url = null
    }

    /** True when request [t] is still the latest and nothing answered it. */
    fun due(t: Int): Boolean = t == ticket && url != null

    /** The page still waiting for an answer, or null. */
    fun waiting(): String? = url
}
