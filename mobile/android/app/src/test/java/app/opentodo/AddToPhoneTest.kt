package app.opentodo

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * fastest-capture D3: which app lists the capabilities, the places and answers of the shared
 * fixture add-to-phone.json, and how the wait for the widget ends.
 */
class AddToPhoneTest {
    private val fixture = JSONObject(javaClass.classLoader!!.getResource("fixtures/add-to-phone.json")!!.readText())

    private fun caps(screen: Boolean, sdk: Int, pin: Boolean) =
        Bridge.capabilityList(play = true, hasScreen = screen, background = !screen, sdkInt = sdk, biometric = false, pinWidget = pin)

    @Test fun olderAndroidAndTheBackgroundRunListNothing() {
        assertTrue(caps(screen = true, sdk = 33, pin = true).containsAll(listOf("add-tile", "add-widget")))
        assertFalse(caps(screen = true, sdk = 32, pin = true).contains("add-tile"))
        assertFalse(caps(screen = true, sdk = 36, pin = false).contains("add-widget"))
        val run = caps(screen = false, sdk = 36, pin = true)
        assertFalse(run.contains("add-tile") || run.contains("add-widget"))
    }

    @Test fun knowsThePlacesAndAnswersOfTheWebApp() {
        val calls = fixture.getJSONArray("calls")
        assertEquals(AddToPhone.Place.entries, (0 until calls.length()).map { AddToPhone.place(calls.getString(it)) })
        assertNull(AddToPhone.place("lock-screen"))
        assertNull(AddToPhone.place(""))
        val answers = fixture.getJSONArray("answers").let { a -> (0 until a.length()).map { a.getString(it) } }
        assertEquals(answers, listOf(AddToPhone.answer(true), AddToPhone.answer(false)))
        assertTrue(Bridge.script("1.0.0", emptyList()).contains("addToPhone: function (place) { return call('addToPhone', [String(place)]) }"))
    }

    /** StatusBarManager: 0 refused, 1 already there, 2 added, 1000 and up errors. */
    @Test fun theTileIsThereWhenAddedNowOrBefore() {
        assertTrue(AddToPhone.tileAdded(1))
        assertTrue(AddToPhone.tileAdded(2))
        for (result in listOf(0, 1000, 1001, 1005)) assertFalse("$result", AddToPhone.tileAdded(result))
    }

    @Test fun theWidgetsWaitEnds() {
        assertEquals(AddToPhone.Next.WAIT, AddToPhone.next(added = false, answered = false, gone = false, waited = 1_500))
        assertEquals(AddToPhone.Next.ADDED, AddToPhone.next(added = true, answered = false, gone = false, waited = 1_500))
        assertEquals(AddToPhone.Next.NOT_ADDED, AddToPhone.next(added = false, answered = true, gone = false, waited = 1_500))
        assertEquals(AddToPhone.Next.NOT_ADDED, AddToPhone.next(added = false, answered = false, gone = true, waited = 1_500))
        assertEquals(AddToPhone.Next.NOT_ADDED, AddToPhone.next(added = false, answered = false, gone = false, waited = AddToPhone.LIMIT_MS))
    }
}
