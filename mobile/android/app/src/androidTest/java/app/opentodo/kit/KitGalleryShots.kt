package app.opentodo.kit

import android.graphics.Bitmap
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Modifier
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import app.opentodo.kit.gallery.GalleryFrame
import app.opentodo.kit.gallery.KIT_GALLERY
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.ByteArrayOutputStream

/**
 * The gallery's photographs (native-kit task 4.1): every state in light and dark, at font
 * scale 1.0 and 2.0, 390 dp wide, written as PNGs to /data/local/tmp/kit-gallery, which
 * the CI `android` job pulls and uploads.
 */
@RunWith(AndroidJUnit4::class)
class KitGalleryShots {
    @get:Rule
    val compose = createComposeRule()

    private val theme = KitTheme(object : ThemeStore {
        override fun load(): String? = null
        override fun save(json: String) {}
    })

    @Test
    fun everyStateInLightDarkAndTwoFontScales() {
        var dark by mutableStateOf(false)
        var scale by mutableStateOf(1f)
        var index by mutableStateOf(0)
        compose.setContent {
            val density = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(density.density, scale)) {
                ProvideKit(theme, systemDark = dark) { GalleryFrame(KIT_GALLERY[index], Modifier.width(390.dp)) }
            }
        }
        shell("mkdir -p $DIR")
        for (i in KIT_GALLERY.indices) for (d in listOf(false, true)) for (s in listOf(1f, 2f)) {
            index = i
            dark = d
            scale = s
            compose.waitForIdle()
            val bitmap = compose.onRoot().captureToImage().asAndroidBitmap()
            save("${KIT_GALLERY[i].name}-${if (d) "dark" else "light"}-${s}x.png", bitmap)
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
