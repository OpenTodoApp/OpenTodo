package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Back on the first screen with a page that opens its menu before the app leaves (drawer-follows-finger). */
class MenuBackTest {
    private val back = MenuBack()

    @Test fun `the Back that closes the menu Back opened leaves the app`() {
        back.asked(held = true)
        assertTrue(back.leaves())
        assertFalse(back.leaves())
    }

    @Test fun `a menu opened by hand is only closed`() {
        assertFalse(back.leaves())
        back.asked(held = false)
        assertFalse(back.leaves())
    }

    @Test fun `after a touch the menu is no longer the one Back opened`() {
        back.asked(held = true)
        back.touchDown()
        back.touchUp()
        assertFalse(back.leaves())
    }

    @Test fun `the touch of the Back gesture itself changes nothing`() {
        back.asked(held = true)
        back.touchDown()
        back.backStarted()
        back.touchUp()
        assertTrue(back.leaves())
        back.asked(held = true)
        back.touchDown()
        back.touchUp()
        assertFalse(back.leaves())
    }

    @Test fun `another page forgets the menu Back opened`() {
        back.asked(held = true)
        back.pageChanged()
        assertFalse(back.leaves())
    }

    @Test fun `a script asks the document for its origin first`() {
        assertEquals(
            "location.origin === \"https:\\/\\/todo.example\" && (a || b)".replace("\\/", "/"),
            Bridge.onlyOn("https://todo.example", "a || b").replace("\\/", "/"),
        )
    }
}
