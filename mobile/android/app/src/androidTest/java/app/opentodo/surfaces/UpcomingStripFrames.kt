package app.opentodo.surfaces

import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * Upcoming's week strip frame by frame (#4088): taps on its days, with the clock stepped by hand,
 * each frame saved for a look (kit-gallery artifact, strip-frames/).
 */
@RunWith(AndroidJUnit4::class)
class UpcomingStripFrames {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    @Test
    fun tapsOnTheWeekStripFrameByFrame() {
        val data = JSONObject(JSONObject(javaClass.classLoader!!.getResource("fixtures/list-upcoming.json")!!.readText()).getString("data"))
        data.put("subtitle", "3 tasks in the next seven days.")
        // A longer list, so the strip can scroll away and pin: one more task on each later day.
        val sections = data.getJSONArray("sections")
        val strip = data.getJSONArray("strip")
        val first = sections.getJSONObject(0)
        val more = JSONArray()
        for (i in 0 until sections.length()) more.put(sections.getJSONObject(i))
        for (n in 26..40) {
            val s = JSONObject(first.toString())
            val id = "2026-10-$n".let { if (n > 31) "2026-11-0${n - 31}" else it }
            s.put("id", id)
            if (s.has("title")) s.put("title", "Day $n")
            val rows = s.getJSONArray("rows")
            for (r in 0 until rows.length()) rows.getJSONObject(r).put("id", "r$n-$r")
            more.put(s)
        }
        data.put("sections", more)
        for (i in 0 until strip.length()) strip.getJSONObject(i).let { d ->
            val day = d.getString("day")
            if (day.toInt() >= 26) d.put("count", 1)
            d.put("a11y", "Day $day")
        }
        val surface = ListSurface("/upcoming").also { it.received(data) }
        compose.setContent { ProvideKit(theme, systemDark = false) { Box(Modifier.width(390.dp).height(760.dp)) { ListScreen(surface, 64.dp) } } }
        compose.waitForIdle()
        shell("mkdir -p $DIR")
        compose.mainClock.autoAdvance = false
        var frame = 0
        fun frames(tag: String, count: Int) {
            for (i in 0 until count) {
                save("%03d-%s.png".format(frame++, tag), compose.onRoot().captureToImage().asAndroidBitmap())
                compose.mainClock.advanceTimeBy(32)
            }
        }
        frames("rest", 2)
        for (day in listOf("23", "26", "23", "25", "24", "29", "23")) {
            // The pinned strip, when it shows, is drawn last.
            compose.onAllNodesWithContentDescription("Day $day").let { it[it.fetchSemanticsNodes().size - 1] }.performClick()
            frames("tap$day", 22)
        }
    }

    private fun save(name: String, bitmap: Bitmap) {
        val png = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        val (out, input) = InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommandRw("dd of=$DIR/$name")
        ParcelFileDescriptor.AutoCloseOutputStream(input).use { it.write(png) }
        ParcelFileDescriptor.AutoCloseInputStream(out).use { it.readBytes() }
    }

    private fun shell(cmd: String) {
        ParcelFileDescriptor.AutoCloseInputStream(InstrumentationRegistry.getInstrumentation().uiAutomation.executeShellCommand(cmd)).use { it.readBytes() }
    }

    private companion object {
        const val DIR = "/data/local/tmp/kit-gallery/strip-frames"
    }
}
