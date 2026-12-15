package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** android-app-lock: when the app locks, and what `appLock` reads and answers. */
class AppLockTest {
    @Test fun locksWhenOpenedAndAfterAMinuteAway() {
        // The first start of the process.
        assertTrue(AppLock.locks(on = true, secure = true, awayAt = null, now = 5L))
        // Back within the minute: a glance at another app, a rotation, the file picker.
        assertFalse(AppLock.locks(on = true, secure = true, awayAt = 1_000L, now = 1_000L + AppLock.GRACE_MS - 1))
        assertTrue(AppLock.locks(on = true, secure = true, awayAt = 1_000L, now = 1_000L + AppLock.GRACE_MS))
    }

    @Test fun leftWhileLockedItLocksAgainHoweverSoonItIsBack() {
        // A new font size or language recreates the activity, so the cover itself is gone.
        assertTrue(AppLock.locks(on = true, secure = true, awayAt = AppLock.left(locked = true, now = 1_000L), now = 1_001L))
        assertFalse(AppLock.locks(on = true, secure = true, awayAt = AppLock.left(locked = false, now = 1_000L), now = 1_001L))
    }

    @Test fun neverWhenOffOrWithoutAScreenLock() {
        assertFalse(AppLock.locks(on = false, secure = true, awayAt = null, now = 0L))
        // Without a PIN, pattern or password nothing could answer the prompt: nobody is locked out.
        assertFalse(AppLock.locks(on = true, secure = false, awayAt = null, now = 0L))
    }

    @Test fun theBridgeArgument() {
        assertEquals(true, AppLock.request("on"))
        assertEquals(false, AppLock.request("off"))
        for (other in listOf(null, "", "ON", "true")) assertNull(other, AppLock.request(other))
        assertEquals("on", AppLock.answer(true))
        assertEquals("off", AppLock.answer(false))
    }

    @Test fun listedOnlyByTheVisibleAppOfAPhoneWithAScreenLock() {
        assertTrue(Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 36, biometric = false, appLock = true).contains("app-lock"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = true, background = false, sdkInt = 36, biometric = false, appLock = false).contains("app-lock"))
        assertFalse(Bridge.capabilityList(play = false, hasScreen = false, background = true, sdkInt = 36, biometric = false, appLock = true).contains("app-lock"))
    }
}
