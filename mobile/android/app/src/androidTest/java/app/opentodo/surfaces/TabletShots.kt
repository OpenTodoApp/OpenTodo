package app.opentodo.surfaces

import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import app.opentodo.contract.ShellTab
import app.opentodo.frame.Frame
import app.opentodo.frame.FrameTabletRail
import app.opentodo.frame.FrameUi
import app.opentodo.frame.RAIL_ROOM_DP
import app.opentodo.kit.Tokens
import app.opentodo.surfaces.sidebar.FULL_DP
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore
import app.opentodo.surfaces.list.ListScreen
import app.opentodo.surfaces.list.ListSurface
import app.opentodo.surfaces.sidebar.SidebarScreen
import app.opentodo.surfaces.sidebar.SidebarSurface
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The tablet frame's photographs (native-tablet-android 2.2, calm-mobile 4.2): the rail beside
 * Today on a Pixel Tablet (1280 × 800 dp landscape, 800 × 1280 dp portrait) and an open Pixel
 * Fold (673 × 841 dp), light and dark, from the seeded fixtures; in landscape the task's panel
 * (the web view on a device) is drawn empty, and the sidebar is shown once as the drawer. The emulator is a phone, so each window is drawn at the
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
    fun theRailBesideTodayOnATabletAndAFold() {
        val today = ListSurface().also { it.received(JSONObject(data("today-seeded.json"))) }
        val sidebar = SidebarSurface().also { it.received(JSONObject(data("sidebar-seeded.json"))) }
        var window by mutableStateOf(WINDOWS.first())
        var dark by mutableStateOf(false)
        var drawer by mutableStateOf(false)
        val rail = FrameUi().apply { current = ShellTab.TODAY; inbox = 3 }
        compose.setContent {
            // Drawn in software, so the emulator's graphics get one picture: its emulated GPU stopped the
            // whole emulator, about one run in thirty, on these windows shrunk to a phone's screen.
            val view = LocalView.current
            DisposableEffect(view) { view.setLayerType(View.LAYER_TYPE_SOFTWARE, null); onDispose {} }
            BoxWithConstraints {
                val (_, w, h) = window
                val fit = minOf(constraints.maxWidth.toFloat() / w, constraints.maxHeight.toFloat() / h)
                CompositionLocalProvider(LocalDensity provides Density(fit, 1f)) {
                    ProvideKit(theme, systemDark = dark) {
                        // calm-mobile: the rail floats on the leading edge over the list; from the
                        // landscape window a task shows in the panel that floats over the end (the
                        // web view on a device, drawn empty here).
                        Box(Modifier.testTag("window").size(w.dp, h.dp).background(Kit.current.color("canvas"))) {
                            ListScreen(today, 0.dp, Modifier.padding(start = RAIL_ROOM_DP.dp).fillMaxSize())
                            FrameTabletRail(rail, onMenu = {}, onTap = {}, onAdd = {}, Modifier.align(Alignment.CenterStart).padding(start = 12.dp))
                            if (w >= 1000) Box(
                                Modifier.align(Alignment.CenterEnd).padding(Frame.PANEL_INSET_DP.dp).width(minOf(Frame.PANEL_DP, w - RAIL_ROOM_DP - Frame.PANEL_ROOM_DP).dp).fillMaxHeight()
                                    .border(1.dp, Kit.current.color("border"), RoundedCornerShape(Tokens.Radius.SURFACE.dp)).background(Kit.current.color("surface"), RoundedCornerShape(Tokens.Radius.SURFACE.dp)),
                            )
                            if (drawer) SidebarScreen(sidebar, rail = false, addLabel = "Add task", onAdd = {}, modifier = Modifier.width(FULL_DP.dp).fillMaxHeight().border(1.dp, Kit.current.color("border")))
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
        // The sidebar as a drawer from the rail's menu.
        window = WINDOWS.first()
        drawer = true
        for (dk in listOf(false, true)) {
            dark = dk
            compose.waitForIdle()
            save("tablet-drawer-${if (dk) "dark" else "light"}.png", compose.onNodeWithTag("window").captureToImage().asAndroidBitmap())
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
