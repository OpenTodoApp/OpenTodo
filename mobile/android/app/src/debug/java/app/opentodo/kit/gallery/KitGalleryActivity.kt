package app.opentodo.kit.gallery

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import app.opentodo.Prefs
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.ThemeStore

/**
 * The kit's gallery on a phone (debug builds): `adb shell am start -n app.opentodo/.kit.gallery.KitGalleryActivity`.
 * It draws with the theme the app last received, so the account's theme shows.
 */
class KitGalleryActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = Prefs(this)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })
        setContentView(
            ComposeView(this).apply {
                setContent {
                    ProvideKit(theme) {
                        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                            KIT_GALLERY.forEach { GalleryFrame(it) }
                        }
                    }
                }
            },
        )
    }
}
