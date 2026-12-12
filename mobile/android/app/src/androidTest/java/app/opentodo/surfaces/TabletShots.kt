package app.opentodo.surfaces

import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.frame.NavStack
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import app.opentodo.surfaces.sidebar.RAIL_DP
import app.opentodo.surfaces.sidebar.SidebarScreen
import app.opentodo.surfaces.sidebar.SidebarSurface
import app.opentodo.surfaces.sidebar.sidebarWidthDp
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The tablet frame's photographs (native-tablet-android 2.2): the native sidebar beside Today on a
 * Pixel Tablet (1280 × 800 dp landscape, 800 × 1280 dp portrait) and an open Pixel Fold
 * (673 × 841 dp), light and dark, from the seeded fixtures. From 900 dp the detail pane (the web
 * view on a device) is drawn empty. The emulator is a phone, so each window is drawn at the
 * density that fits it on the screen: the layout is the tablet's, the pixels fewer.
 */
@RunWith(AndroidJUnit4::class)
class TabletShots {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    private fun data(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name")!!.readText()).getString("data")

    @Test
    fun theSidebarBesideTodayOnATabletAndAFold() {
        val today = ListSurface().also { it.received(JSONObject(data("today-seeded.json"))) }
        val sidebar = SidebarSurface().also { it.received(JSONObject(data("sidebar-seeded.json"))) }
        var window by mutableStateOf(WINDOWS.first())
        var dark by mutableStateOf(false)
        compose.setContent {
            BoxWithConstraints {
                val (_, w, h) = window
                val fit = minOf(constraints.maxWidth.toFloat() / w, constraints.maxHeight.toFloat() / h)
                CompositionLocalProvider(LocalDensity provides Density(fit, 1f)) {
                    ProvideKit(theme, systemDark = dark) {
                        Row(Modifier.testTag("window").size(w.dp, h.dp)) {
                            val side = sidebarWidthDp(w)
                            val content = w - side
                            SidebarScreen(sidebar, rail = side == RAIL_DP, addLabel = "Add task", onAdd = {}, modifier = Modifier.width(side.dp).fillMaxHeight())
                            if (content >= NavStack.DETAIL_DP) {
                                ListScreen(today, 0.dp, Modifier.width(NavStack.listWidthDp(content).dp).fillMaxHeight())
                                Box(Modifier.weight(1f).fillMaxHeight().background(Kit.current.color("canvas")))
                            } else {
                                ListScreen(today, 0.dp, Modifier.weight(1f).fillMaxHeight())
                            }
                        }
                    }
                }
            }
        }
        shell("mkdir -p $DIR")
        for (win in WINDOWS) for (dk in listOf(false, true)) {
            window = win
            dark = dk
            compose.waitForIdle()
            save("tablet-${win.first}-${if (dk) "dark" else "light"}.png", compose.onNodeWithTag("window").captureToImage().asAndroidBitmap())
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
        val WINDOWS = listOf(Triple("landscape-1280", 1280, 800), Triple("portrait-800", 800, 1280), Triple("fold-673", 673, 841))
    }
}
