package app.opentodo

import android.content.Context

/** No-op Wear transport for the pure-AndroidX F-Droid / GitHub release APK. */
object WearTransport {
    fun pushSnapshot(context: Context, json: String) {}
    fun clearSnapshot(context: Context) {}
}
