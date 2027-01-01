package app.opentodo.kit

/**
 * The completion check (native-kit D4, `PriorityCircle`): the phone row's check as the web
 * app draws it (`PhoneRow`). The same model as the iOS app's `Check`.
 */
enum class CheckState {
    /** Not done: a ring in the priority's colour. */
    OPEN,

    /** Tapped, waiting for the engine: drawn done; another tap does nothing. */
    PENDING,

    /** Done: filled, with the mark. */
    DONE,
}

object Check {
    /** What a tap asks the engine for; the engine decides, the shell only sends the intent. */
    enum class Ask { COMPLETE, REOPEN }

    /** A tap's outcome: the state drawn at once, the haptic kind to play, and what to ask. */
    data class Tap(val next: CheckState, val haptic: String?, val ask: Ask)

    /** A tap on the check; null when it does nothing (pending, or a task the person may not change). */
    fun tap(state: CheckState, enabled: Boolean = true): Tap? = if (!enabled) null else when (state) {
        CheckState.OPEN -> Tap(CheckState.PENDING, "success", Ask.COMPLETE)
        CheckState.DONE -> Tap(CheckState.OPEN, null, Ask.REOPEN)
        CheckState.PENDING -> null
    }

    /** The ring's role: P1 to P3 in their colours, P4 (and anything else) neutral. */
    fun ring(priority: Int): String = when (priority) {
        1 -> "p1"
        2 -> "p2"
        3 -> "p3"
        else -> "borderInput"
    }

    /** An open check's fill under its ring when priority circles are filled (#4109), as the web row's `bg-p1/55` and `bg-p2/25`; null for none. */
    fun ringFill(priority: Int): Float? = when (priority) {
        1 -> 0.55f
        2 -> 0.25f
        else -> null
    }

    /** The fill's role and the mark's: done is the faint fill with the on-accent mark. */
    const val FILL = "faint"
    const val MARK = "onAccent"

    fun filled(state: CheckState): Boolean = state != CheckState.OPEN

    /** Whether going from [from] to [to] pops (`row-check-pop`): only when the check fills. */
    fun pops(from: CheckState, to: CheckState): Boolean = !filled(from) && filled(to)

    /** The pop's keyframes: the scale at the start, at [POP_PEAK_AT] of the time and at the end, over Tokens.Duration.EMPHASIS. */
    const val POP_FROM = 0.8f
    const val POP_PEAK = 1.15f
    const val POP_PEAK_AT = 0.6f

    /** The check's sizes in dp: the circle, its ring, the pressed circle and the target's width (the row is its height). */
    const val CIRCLE = 24f
    const val RING_WIDTH = 2f
    const val PRESSED = 32f
    const val TARGET_WIDTH = 48f
}
