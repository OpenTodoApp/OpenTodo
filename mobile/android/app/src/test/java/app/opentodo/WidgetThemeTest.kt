package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class WidgetThemeTest {
    @Test fun parseDefaultsToSystem() {
        assertEquals(WidgetTheme.SYSTEM, WidgetTheme.parse(null))
        assertEquals(WidgetTheme.SYSTEM, WidgetTheme.parse(""))
        assertEquals(WidgetTheme.SYSTEM, WidgetTheme.parse("unknown"))
        assertEquals(WidgetTheme.SYSTEM, WidgetTheme.parse("system"))
        assertEquals(WidgetTheme.LIGHT, WidgetTheme.parse("light"))
        assertEquals(WidgetTheme.DARK, WidgetTheme.parse("dark"))
    }

    @Test fun systemHasNullPaletteAndLightDarkDiffer() {
        assertNull(WidgetTheme.SYSTEM.palette())
        val light = WidgetTheme.LIGHT.palette()
        val dark = WidgetTheme.DARK.palette()
        assertNotNull(light)
        assertNotNull(dark)
        assertNotEquals(light!!.backgroundRes, dark!!.backgroundRes)
        assertNotEquals(light.text, dark.text)
        assertNotEquals(light.muted, dark.muted)
        assertNotEquals(light.accent, dark.accent)
    }

    /** calendar-widget-titles D4: the background's alpha scales, the colour stays. */
    @Test fun opacityScalesTheAlphaOnly() {
        assertEquals(0x7FFFFFFF, WidgetTheme.withOpacity(0xFFFFFFFF.toInt(), 50))
        assertEquals(0x001E2226, WidgetTheme.withOpacity(0xFF1E2226.toInt(), 0))
        assertEquals(0xFF1E2226.toInt(), WidgetTheme.withOpacity(0xFF1E2226.toInt(), 100))
    }
}
