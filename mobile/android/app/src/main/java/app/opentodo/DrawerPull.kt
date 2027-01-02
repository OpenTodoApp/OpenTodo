package app.opentodo

import org.json.JSONObject

/**
 * A finger that pulls the page's phone drawer in (drawer-follows-finger), told to the page as it
 * moves: the touches of the left strip, of the native lists over the page, and of the system's
 * left-edge gesture, which takes a touch over half way. The page draws the drawer, and refuses
 * where it has none to move or a dialog is open.
 */
class DrawerPull(
    /** Runs a script in the server's page and says whether it answered `true`. */
    private val ask: (String, (Boolean) -> Unit) -> Unit,
    /** A place in the window as CSS pixels of the page. */
    private val toCss: (Float) -> Float,
    private val later: (Long, Runnable) -> Unit,
    private val never: (Runnable) -> Unit,
) {
    /** One drag, and what the page still has to answer about it. */
    private class Run(val from: Float?) {
        var asking = false
        var next: Float? = null
    }

    private var on: Run? = null
    private var page = 0
    private val drop = Runnable { cancel() }

    /** A drag is on, as far as the app knows: started, and not refused. */
    val active: Boolean get() = on != null

    /** The page on screen knows the drag; an older server's does not, and the app's edge does what it did before. */
    var follows = false
        private set

    /** The page is there, or shows another screen: asks whether it knows the drag. */
    fun pageReady() {
        val mine = page
        ask(KNOWS_SCRIPT) { if (mine == page) follows = it }
    }

    /** Another document, or none: the drag went with the old one, and the new one is told nothing of it. */
    fun pageGone() {
        page++
        follows = false
        finish()
    }

    /** At [x]; a drag already on goes on from there. With [from] the drawer moves as far as the finger, else its edge is at it. */
    fun start(x: Float, from: Float? = null) {
        never(drop)
        if (active) return move(x)
        val run = Run(from)
        on = run
        send(run, "start", x) { taken -> if (!taken && on === run) on = null }
    }

    /** One move at a time is with the page; the latest waits. */
    fun move(x: Float) {
        val run = on ?: return
        if (run.asking) run.next = x else send(run, "move", x)
    }

    /** Let go at [x] with [velocity] in window pixels per second. */
    fun end(x: Float, velocity: Float) {
        val run = on ?: return
        finish()
        ask(script("end", x, run.from, (toCss(velocity) - toCss(0f)) / 1000f)) {}
    }

    /** The script that ends the system's gesture at [x] with the drawer open, and answers whether the page had the drag. */
    fun committed(x: Float): String {
        val from = on?.from
        finish()
        return script("end", x, from)
    }

    fun cancel() {
        val run = on ?: return
        finish()
        ask(script("cancel", 0f, run.from)) {}
    }

    /** The touch was taken away: by the system's edge gesture, which then goes on with the drag, or for good. */
    fun cancelSoon() {
        if (active) later(HANDOVER_MS, drop)
    }

    private fun finish() {
        never(drop)
        on = null
    }

    private fun send(run: Run, phase: String, x: Float, answered: (Boolean) -> Unit = {}) {
        run.asking = true
        ask(script(phase, x, run.from)) { taken ->
            run.asking = false
            answered(taken)
            val next = run.next
            run.next = null
            if (next != null && on === run) send(run, "move", next)
        }
    }

    private fun script(phase: String, x: Float, from: Float?, velocity: Float? = null): String {
        val said = JSONObject().put("phase", phase).put("x", number(toCss(x)))
        from?.let { said.put("from", number(toCss(it))) }
        velocity?.let { said.put("velocity", number(it)) }
        return "!window.dispatchEvent(new CustomEvent('opentodo:drawer-drag', { cancelable: true, detail: $said }))"
    }

    /** JSON has no NaN and no infinity. */
    private fun number(v: Float): Double = if (v.isNaN() || v.isInfinite()) 0.0 else v.toDouble()

    companion object {
        /** The web app marks its document where it listens (drawerFollow.ts). */
        const val KNOWS_SCRIPT = "document.documentElement.hasAttribute('data-drawer-drag') && document.documentElement.dir !== 'rtl'"

        /** How long a touch the system took away may still come back as its edge gesture (also drawerDrag.ts). */
        const val HANDOVER_MS = 150L
    }
}
