package app.opentodo.kit

import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * The phone's gesture rules, with the web app's numbers (native-kit D4), shared by the kit's
 * components and tested on their own. The same as the iOS app's `Gestures`.
 */
object Gestures {
    /** A bottom sheet dragged away (web-app "A bottom sheet is dragged away", `sheetDrag.ts`). */
    object Sheet {
        /** Released further down than this (dp), the sheet closes. */
        const val CLOSE_DISTANCE = 80f
        /** A flick: at least this fast (dp per ms) at release, after at least [FLICK_DISTANCE]. */
        const val FLICK_SPEED = 0.5f
        const val FLICK_DISTANCE = 24f
        /** A finger that rested this long (ms) before lifting did not flick. */
        const val REST_MS = 100L

        /** The sheet's offset for a drag: it follows down and never goes above its place. */
        fun offset(dy: Float): Float = max(0f, dy)

        /** Whether a release closes the sheet: past the distance, or a downward flick. */
        fun closes(dy: Float, speed: Float, restedMs: Long): Boolean =
            dy > CLOSE_DISTANCE || (restedMs < REST_MS && speed > FLICK_SPEED && dy > FLICK_DISTANCE)
    }

    /** Pull down to sync (app-shell "Pull down to sync on a touch device", `pullToSync.ts`). */
    object Pull {
        /** Downward finger travel (dp) that takes the gesture. */
        const val LOCK = 12f
        /** Sideways travel that leaves the move to the row swipes. */
        const val LOCK_X = 12f
        /** The mark moves this much per dp of finger travel. */
        const val RESISTANCE = 0.5f
        /** Mark travel from which a release syncs (the row swipes' reveal distance). */
        const val THRESHOLD = 64f
        /** The mark never travels further. */
        const val MAX = 96f

        enum class Lock { PULL, LEAVE }

        /** Whether the move so far is a pull, someone else's, or undecided (null). */
        fun lock(dx: Float, dy: Float): Lock? = when {
            abs(dx) >= LOCK_X -> Lock.LEAVE
            dy < LOCK -> null
            dy >= 2 * abs(dx) -> Lock.PULL
            else -> Lock.LEAVE
        }

        /** The mark's travel for a finger travel: damped, never negative, clamped. */
        fun offset(dy: Float): Float = max(0f, min(MAX, dy * RESISTANCE))

        fun fires(offset: Float): Boolean = offset >= THRESHOLD
    }

    /** The page header (phone-ui "The look of the phone lists"). */
    object Header {
        /** The bar is frosted and shows the title once the large title has scrolled away. */
        fun barShown(scrolled: Float, largeTitleBottom: Float): Boolean = scrolled >= largeTitleBottom

        /** The accent light behind the title: two washes, the accent at 20 % and info at 12 %, 352 dp tall. */
        const val GLOW_HEIGHT = 352f
        const val GLOW_ACCENT = 0.20f
        const val GLOW_INFO = 0.12f

        /**
         * Where the light shows, as fractions of its height (glow-and-widget-colours D1): nothing under the
         * status bar, rising to full by the title, full to the middle, gone at the bottom. So its top edge
         * is the canvas and no line shows where the status bar ends.
         */
        val GLOW_MASK = floatArrayOf(0.10f, 0.33f, 0.60f, 1f)
    }
}
