package app.opentodo.kit

import android.content.Context
import android.graphics.Typeface
import app.opentodo.R

/**
 * Inter, bundled (native-kit D3): the web app's variable face and latin subset, weights 100 to
 * 900, written by scripts/fonts-native.sh. Its licence ships beside it as assets/licenses/Inter-OFL.txt.
 */
object Fonts {
    const val LICENCE_ASSET = "licenses/Inter-OFL.txt"

    fun inter(context: Context): Typeface = context.resources.getFont(R.font.inter)
}
