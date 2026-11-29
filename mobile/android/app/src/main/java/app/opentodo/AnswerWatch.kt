package app.opentodo

/**
 * Whether the server answered the page the web view asked it for (android-unreachable-server).
 * Each request to the network gets a ticket; anything that comes back, or a newer request,
 * voids it, so only the deadline of a request nothing answered is [due].
 */
class AnswerWatch {
    private var ticket = 0

    /** A page went to the network: its ticket, for the deadline. */
    fun asked(): Int = ++ticket

    /** Something came back (a page, a redirect, an error): no deadline is due. */
    fun answered() {
        ticket++
    }

    /** True when request [t] is still the latest and nothing answered it. */
    fun due(t: Int): Boolean = t == ticket
}
