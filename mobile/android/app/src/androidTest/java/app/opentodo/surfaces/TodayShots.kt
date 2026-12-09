package app.opentodo.surfaces

import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.Box
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The native lists' photographs (native-today-android 2.1, native-lists-android 2.2) and the quick-add
 * sheet's (native-quick-add 2.3): the seeded day in light and dark,
 * at font scale 1.0 and 2.0, 390 dp wide, written beside the kit gallery's so the CI contact
 * sheet shows them.
 */
@RunWith(AndroidJUnit4::class)
class TodayShots {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    @Test
    fun theSeededDayInLightDarkAndTwoFontScales() {
        val seeded = JSONObject(javaClass.classLoader!!.getResource("fixtures/today-seeded.json")!!.readText()).getString("data")
        val surface = ListSurface()
        surface.received(JSONObject(seeded))
        var dark by mutableStateOf(false)
        var scale by mutableStateOf(1f)
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, scale)) {
                ProvideKit(theme, systemDark = dark) { Box(Modifier.width(390.dp)) { ListScreen(surface, 64.dp) } }
            }
        }
        shell("mkdir -p $DIR")
        for (dk in listOf(false, true)) for (s in listOf(1f, 2f)) {
            dark = dk
            scale = s
            compose.waitForIdle()
            save("today-${if (dk) "dark" else "light"}-${s}x.png", compose.onRoot().captureToImage().asAndroidBitmap())
        }
    }

    /** The other native lists (native-lists-android 2.2): Upcoming and a project, light and dark, at 1.0 and 2.0. */
    @Test
    fun upcomingAndAProjectInLightDarkAndTwoFontScales() {
        // One content for the whole test (a rule takes setContent once): the list shown is state.
        val surfaces = listOf("list-upcoming" to "/upcoming", "list-project" to "/project/home", "list-inbox" to "/inbox").map { (name, route) ->
            val data = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name.json")!!.readText()).getString("data")
            name to ListSurface(route).also { it.received(JSONObject(data)) }
        }
        var shown by mutableStateOf(surfaces.first().second)
        var dark by mutableStateOf(false)
        var scale by mutableStateOf(1f)
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, scale)) {
                ProvideKit(theme, systemDark = dark) { Box(Modifier.width(390.dp)) { androidx.compose.runtime.key(shown) { ListScreen(shown, 64.dp) } } }
            }
        }
        shell("mkdir -p $DIR")
        for ((name, surface) in surfaces) {
            shown = surface
            for (dk in listOf(false, true)) for (s in listOf(1f, 2f)) {
                dark = dk
                scale = s
                compose.waitForIdle()
                save("$name-${if (dk) "dark" else "light"}-${s}x.png", compose.onRoot().captureToImage().asAndroidBitmap())
            }
        }
    }

    /** The native quick-add sheet (native-quick-add 2.3): a line with chips, light and dark, at 1.0 and 2.0. */
    @Test
    fun theQuickAddSheetWithChipsInLightDarkAndTwoFontScales() {
        val data = JSONObject(javaClass.classLoader!!.getResource("fixtures/quick-add-en.json")!!.readText())
        val line = JSONObject(data.getString("line"))
        var n = 0
        val channel = app.opentodo.SurfaceChannel { "s${++n}" }
        val sent = mutableListOf<JSONObject>()
        channel.connect { sent += JSONObject(it) }
        val surface = app.opentodo.surfaces.add.QuickAddSurface(later = { _, f -> f() }).apply { attach(channel) }
        var dark by mutableStateOf(false)
        var scale by mutableStateOf(1f)
        compose.setContent {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, scale)) {
                ProvideKit(theme, systemDark = dark) {
                    Box(Modifier.width(390.dp).height(720.dp)) { app.opentodo.surfaces.add.QuickAddSheet(surface) }
                }
            }
        }
        compose.runOnIdle {
            surface.open("/")
            val text = line.getString("text")
            surface.edit(androidx.compose.ui.text.input.TextFieldValue(text, androidx.compose.ui.text.TextRange(text.length)))
            val id = sent.last { it.getString("kind") == "query" }.getString("id")
            channel.receive(JSONObject().put("v", 2).put("id", id).put("kind", "answer").put("data", JSONObject(data.getString("data"))).toString())
        }
        shell("mkdir -p $DIR")
        for (dk in listOf(false, true)) for (s in listOf(1f, 2f)) {
            dark = dk
            scale = s
            compose.waitForIdle()
            save("quick-add-${if (dk) "dark" else "light"}-${s}x.png", compose.onRoot().captureToImage().asAndroidBitmap())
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
        const val DIR = "/data/local/tmp/kit-gallery"
    }
}
