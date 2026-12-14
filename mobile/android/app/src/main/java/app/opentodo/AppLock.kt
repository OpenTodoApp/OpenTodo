package app.opentodo

import android.app.KeyguardManager
import android.content.Context

/**
 * The app lock (android-app-lock): a per-phone switch, off by default and kept only in the
 * app's private settings. With it on, the app asks for a fingerprint, face or the phone's
 * screen lock when it opens and when it comes back after [GRACE_MS] away (D2). It guards
 * the screen only: nothing is encrypted by it, and reminders, widgets and background runs
 * work as before (D3). The rules are here, without Android classes, so they are unit-tested.
 */
object AppLock {
    /** Away this long or more, the app locks when it comes back. */
    const val GRACE_MS = 60_000L

    const val ON = "on"
    const val OFF = "off"

    /**
     * Whether the app locks now: the switch is on, the phone can check who holds it
     * ([secure]: a PIN, pattern or password is set, without which nobody could unlock), and
     * the app was not seen since the process started ([awayAt] null) or for [GRACE_MS].
     * Times are `elapsedRealtime`, which a change of the clock does not move.
     */
    fun locks(on: Boolean, secure: Boolean, awayAt: Long?, now: Long): Boolean =
        on && secure && (awayAt == null || now - awayAt >= GRACE_MS)

    /**
     * What to remember as [locks]'s `awayAt` when the app leaves the screen at [now]. Left while
     * [locked], it was never seen: the grace would let in whoever makes the system recreate the
     * activity, for example with another font size.
     */
    fun left(locked: Boolean, now: Long): Long? = if (locked) null else now

    /** The argument of `appLock`: `on` or `off` sets the switch, anything else only reads it. */
    fun request(arg: String?): Boolean? = when (arg) {
        ON -> true
        OFF -> false
        else -> null
    }

    fun answer(on: Boolean): String = if (on) ON else OFF

    /** A PIN, pattern or password is set: the prompt's fallback, and what a fingerprint needs. */
    fun secure(context: Context): Boolean =
        context.getSystemService(KeyguardManager::class.java)?.isDeviceSecure == true
}
