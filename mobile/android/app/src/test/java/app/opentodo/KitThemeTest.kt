package app.opentodo

import app.opentodo.contract.ShellDensity
import app.opentodo.contract.ShellTypeface
import app.opentodo.kit.FallbackRoles
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ThemeStore
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The kit's theme (native-kit task 1.4) over the shared fixtures: it keeps the web app's
 * roles, persists the last theme, picks the side and falls back to the generated table.
 */
class KitThemeTest {
    private class Memory(var json: String? = null) : ThemeStore {
        var saves = 0
        override fun load() = json
        override fun save(json: String) {
            this.json = json
            saves++
        }
    }

    private fun event(name: String): JSONObject =
        JSONObject(JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data"))

    @Test
    fun beforeAnyThemeTheSurfacesDrawOpenTodo() {
        val t = KitTheme(Memory())
        assertNull(t.current)
        assertEquals(FallbackRoles.LIGHT["accent"], t.roles(systemDark = false)["accent"])
        assertEquals(FallbackRoles.DARK["canvas"], t.roles(systemDark = true)["canvas"])
        assertEquals(KitTheme.DEFAULT_RADIUS, t.radius)
        assertEquals(ShellDensity.COMFORTABLE, t.density)
        assertEquals(ShellTypeface.INTER, t.typeface)
    }

    @Test
    fun theDefaultThemeEqualsTheTableOnBothSides() {
        val t = KitTheme(Memory())
        assertTrue(t.receive(event("theme-default.json")))
        for ((dark, table) in listOf(false to FallbackRoles.LIGHT, true to FallbackRoles.DARK)) {
            val roles = t.roles(dark)
            for ((k, v) in table) assertEquals(k, v, roles[k])
        }
    }

    @Test
    fun aPaletteThemesItsSidesAndKeepsTheSystemsChoice() {
        val t = KitTheme(Memory())
        val sent = event("theme-palette.json")
        t.receive(sent)
        assertEquals(KitTheme.argb(sent.getJSONObject("light").getString("canvas")), t.roles(false)["canvas"])
        assertEquals(KitTheme.argb(sent.getJSONObject("dark").getString("canvas")), t.roles(true)["canvas"])
        assertFalse(t.isDark(false))
        assertTrue(t.isDark(true))
    }

    @Test
    fun aUserThemeForcesItsSideAndSetsShapeAndType() {
        val t = KitTheme(Memory())
        val sent = event("theme-user.json")
        t.receive(sent)
        assertTrue(t.isDark(systemDark = false))
        assertEquals(KitTheme.argb(sent.getJSONObject("dark").getString("accent")), t.roles(systemDark = false)["accent"])
        assertEquals(4.0, t.radius.card, 0.0)
        assertEquals(ShellDensity.COMPACT, t.density)
        assertEquals(ShellTypeface.SERIF, t.typeface)
        assertEquals(1.5f, t.textScale!!, 0f)
    }

    @Test
    fun withoutATextSizeTheSystemsFontScaleStays() {
        val t = KitTheme(Memory())
        assertNull(t.textScale)
        t.receive(event("theme-default.json"))
        assertNull(t.textScale)
    }

    @Test
    fun priorityCirclesAreFilledUnlessThePageSaysOutline() {
        // #4109: the web app's default is filled; an older page sends nothing and gets the same.
        val t = KitTheme(Memory())
        assertTrue(t.priorityFilled)
        t.receive(event("theme-default.json"))
        assertTrue(t.priorityFilled)
    }

    @Test
    fun theLastThemeIsKeptAndARepeatChangesNothing() {
        val store = Memory()
        val t = KitTheme(store)
        var changes = 0
        val off = t.onChange { changes++ }
        val sent = event("theme-user.json")
        assertTrue(t.receive(sent))
        assertFalse(t.receive(JSONObject(sent.toString())))
        assertEquals(1, changes)
        assertEquals(1, store.saves)
        off()
        assertTrue(t.receive(event("theme-palette.json")))
        assertEquals(1, changes)
        assertEquals(2, store.saves)
        t.receive(sent)
        // The next cold start draws it before the page is ready.
        val next = KitTheme(Memory(store.json))
        assertEquals(t.current, next.current)
        assertTrue(next.isDark(systemDark = false))
    }

    @Test
    fun aMissingRoleFallsBackAndAWrongPayloadIsIgnored() {
        val store = Memory()
        val t = KitTheme(store)
        val sent = event("theme-palette.json")
        sent.getJSONObject("light").remove("accent")
        t.receive(sent)
        assertEquals(FallbackRoles.LIGHT["accent"], t.roles(false)["accent"])
        val id = t.current!!.id
        assertFalse(t.receive(JSONObject().put("id", "x")))
        assertFalse(t.receive(null))
        assertEquals(id, t.current!!.id)
        // A stored theme this build cannot read is no theme.
        assertNull(KitTheme(Memory("{\"id\":1}")).current)
        assertThrows(IllegalArgumentException::class.java) { t.roles(false)["noSuchRole"] }
    }

    @Test
    fun hexReadsAsArgb() {
        assertEquals(0xFF047857L, KitTheme.argb("#047857"))
        assertEquals(0x80000000L, KitTheme.argb("#00000080"))
        assertNull(KitTheme.argb("047857"))
        assertNull(KitTheme.argb("#04785"))
        assertNull(KitTheme.argb("#zzzzzz"))
    }
}
