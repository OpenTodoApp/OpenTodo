package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The app's side of a drag on the page's drawer (drawer-follows-finger). */
class DrawerPullTest {
    private val asked = mutableListOf<Pair<String, (Boolean) -> Unit>>()
    private var due: Runnable? = null
    private val pull = DrawerPull({ s, a -> asked.add(s to a) }, { it / 2 }, { _, r -> due = r }, { due = null })

    private fun phases() = asked.map { Regex("\"phase\":\"(\\w+)\"").find(it.first)!!.groupValues[1] }

    @Test fun `one move at a time, the latest waits`() {
        pull.start(20f)
        pull.move(30f)
        pull.move(40f)
        assertEquals(listOf("start"), phases())
        asked[0].second(true)
        assertEquals(listOf("start", "move"), phases())
        assertTrue(asked[1].first.contains("\"x\":20"))
        pull.end(50f, 2000f)
        assertTrue(asked.last().first.contains("\"velocity\":1"))
    }

    @Test fun `a page that refuses is told nothing more`() {
        pull.start(20f)
        asked[0].second(false)
        assertFalse(pull.active)
        pull.move(30f)
        pull.end(30f, 0f)
        assertEquals(listOf("start"), phases())
    }

    @Test fun `an answer to an old drag does not touch the next`() {
        pull.start(20f)
        pull.end(30f, 0f)
        pull.start(40f)
        pull.move(50f)
        asked[0].second(false)
        assertTrue(pull.active)
        assertEquals(listOf("start", "end", "start"), phases())
        asked[2].second(true)
        assertEquals(listOf("start", "end", "start", "move"), phases())
    }

    @Test fun `a new document hears nothing of the old drag`() {
        pull.pageReady()
        asked[0].second(true)
        assertTrue(pull.follows)
        pull.pageReady()
        pull.start(20f)
        pull.cancelSoon()
        pull.pageGone()
        assertEquals(null, due)
        assertFalse(pull.active)
        assertFalse(pull.follows)
        asked[1].second(true)
        assertFalse(pull.follows)
        asked[2].second(true)
        pull.move(30f)
        pull.end(30f, 0f)
        assertEquals(3, asked.size)
    }

    @Test fun `a number that is none does not break the script`() {
        pull.start(Float.NaN)
        assertTrue(asked[0].first.contains("\"x\":0"))
    }

    @Test fun `the system's gesture goes on with the touch it took`() {
        pull.start(20f)
        asked[0].second(true)
        pull.cancelSoon()
        assertTrue(due != null)
        pull.start(30f)
        assertEquals(null, due)
        assertEquals(listOf("start", "move"), phases())
        pull.cancelSoon()
        due!!.run()
        assertEquals("cancel", phases().last())
    }
}
