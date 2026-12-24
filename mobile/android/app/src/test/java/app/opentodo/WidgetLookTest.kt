package app.opentodo

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** The widgets wear the account's theme (glow-and-widget-colours D2), over the shared theme fixtures. */
class WidgetLookTest {
    private fun theme(name: String): String =
        JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data")

    private fun argb(hex: String): Int = (0xFF000000L or hex.removePrefix("#").substring(0, 6).toLong(16)).toInt()

    @Test fun withoutAThemeTheWidgetsKeepTheirOwnColours() {
        assertNull(WidgetTheme.appColours(null))
        assertNull(WidgetTheme.appColours("not json"))
    }

    @Test fun openTodosOwnThemeKeepsTheWidgetsAsTheyWere() {
        assertNull(WidgetTheme.appColours(theme("theme-default.json")))
    }

    @Test fun aThemeOfItsOwnColoursBothSides() {
        val json = theme("theme-palette.json")
        val c = WidgetTheme.appColours(json)!!
        val t = JSONObject(json)
        for ((side, palette) in listOf("light" to c.light, "dark" to c.dark)) {
            val roles = t.getJSONObject(side)
            assertEquals(side, argb(roles.getString("surface")), palette.background)
            assertEquals(side, argb(roles.getString("text")), palette.text)
            assertEquals(side, argb(roles.getString("accent")), palette.accent)
            // The ring's track is the text, faint.
            assertEquals(side, palette.text and 0xFFFFFF, palette.track and 0xFFFFFF)
        }
        // Each side keeps its own shape (and so its alpha) and its priority colours.
        assertEquals(WidgetTheme.LIGHT_PALETTE.backgroundRes, c.light.backgroundRes)
        assertEquals(WidgetTheme.DARK_PALETTE.priority1, c.dark.priority1)
    }

    @Test fun oneSideOfItsOwnIsEnough() {
        // A dark theme of the user's own beside OpenTodo Light still dresses the widgets.
        assertNotNull(WidgetTheme.appColours(theme("theme-user.json")))
    }
}
