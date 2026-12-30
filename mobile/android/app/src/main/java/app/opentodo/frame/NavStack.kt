package app.opentodo.frame

import app.opentodo.contract.ShellNavStep

/** How the frame shows a route change (native-chrome-android D1). */
enum class Move { PUSH, POP, NONE }

/**
 * The frame's screens (native-chrome-android D1): one record per entry of the web history,
 * mirrored from `navigated` by its `step`, each with the picture its page left. There is one
 * web view, so a screen below the top is only its picture. At most [pictures] pictures are
 * kept: older ones are handed to [drop], and their screens redraw on return.
 */
class NavStack<P : Any>(private val pictures: Int = 8, private val drop: (P) -> Unit = {}) {
    class Screen<P>(val route: String, val depth: Long) {
        var picture: P? = null
            internal set
    }

    private val screens = ArrayList<Screen<P>>()

    val top: Screen<P>? get() = screens.lastOrNull()
    /** The screen Back returns to. */
    val below: Screen<P>? get() = screens.getOrNull(screens.size - 2)
    val size: Int get() = screens.size

    /** The web app reported [route] at [depth], reached by [step]: the stack follows, and says how to show it. */
    fun navigated(route: String, depth: Long, step: ShellNavStep?): Move {
        val from = top
        when (step) {
            ShellNavStep.PUSH -> if (from?.route != route) screens += Screen(route, depth)
            ShellNavStep.POP -> {
                // Back (or forward) through history: to the nearest screen below with that route, else in place.
                val at = screens.dropLast(1).indexOfLast { it.route == route }
                if (at >= 0) while (screens.size > at + 1) forget(screens.removeAt(screens.size - 1))
                else replaceTop(route, depth)
            }
            else -> replaceTop(route, depth)
        }
        // A long history keeps its records, not its pictures.
        if (screens.size > MAX_SCREENS) forget(screens.removeAt(0))
        return move(from?.depth, depth, step, sameScreen = from != null && top === from)
    }

    /** Keeps [picture] as what the top screen looks like now; the oldest pictures over the cap go. */
    fun keep(picture: P) {
        val t = top ?: return drop(picture)
        t.picture?.let { if (it !== picture) drop(it) }
        t.picture = picture
        val held = screens.filter { it.picture != null }
        for (s in held.take((held.size - pictures).coerceAtLeast(0))) forget(s)
    }

    /** Lets every picture go (`memory-low`, a lock, a sign-out). */
    fun forgetPictures() = screens.forEach { forget(it) }

    /** A place of the bar was chosen (android-back-tab-start-over): only the top screen stays, so Back leaves from it. */
    fun startOver() {
        while (screens.size > 1) forget(screens.removeAt(0))
    }

    /** Starts over (a new document): no screens, no pictures. */
    fun clear() {
        forgetPictures()
        screens.clear()
    }

    private fun replaceTop(route: String, depth: Long) {
        val t = top
        if (t != null && t.route == route && t.depth == depth) return
        if (t != null) forget(screens.removeAt(screens.size - 1))
        screens += Screen(route, depth)
    }

    private fun forget(s: Screen<P>) {
        s.picture?.let(drop)
        s.picture = null
    }

    companion object {
        const val MAX_SCREENS = 50

        /** A move between two lists is the tab bar's switch, not a push; the first page is shown as it is. */
        fun move(from: Long?, to: Long, step: ShellNavStep?, sameScreen: Boolean = false): Move = when {
            from == null || sameScreen -> Move.NONE
            from == 0L && to == 0L -> Move.NONE
            step == ShellNavStep.PUSH -> Move.PUSH
            step == ShellNavStep.POP -> Move.POP
            else -> Move.NONE
        }

        /** How long after a press of the bar its place's `navigated` still starts the history over. */
        const val START_OVER_MS = 1500L

        /**
         * Whether a screen reached after a press of the bar starts the history over (android-back-tab-start-over):
         * a new screen of a place of the bar, soon after a plain press. A hold, which can open a task, never does.
         */
        fun startsOver(pressedAt: Long?, now: Long, step: ShellNavStep?, depth: Long, barPlace: Boolean): Boolean =
            pressedAt != null && now - pressedAt in 0..START_OVER_MS && step == ShellNavStep.PUSH && depth == 0L && barPlace

        /** The frame draws the chrome with the setting on, in a window under 600 dp, on the server's own pages (D7). */
        fun framed(setting: Boolean, widthDp: Int, onServerPage: Boolean): Boolean = setting && widthDp in 1 until 600 && onServerPage

        /**
         * The tablet frame (native-tablet-android D1): from 600 dp with the setting on, on the server's
         * own pages. From [DETAIL_DP] a task opened from a native list shows beside it.
         */
        fun tablet(setting: Boolean, widthDp: Int, onServerPage: Boolean): Boolean = setting && widthDp >= 600 && onServerPage

        /** The list beside the detail pane: two fifths of the room right of the sidebar, at least 400 dp. */
        fun listWidthDp(contentDp: Int): Int = maxOf(LIST_MIN_DP, contentDp * 2 / 5)

        const val DETAIL_DP = 900
        const val LIST_MIN_DP = 400
    }
}
