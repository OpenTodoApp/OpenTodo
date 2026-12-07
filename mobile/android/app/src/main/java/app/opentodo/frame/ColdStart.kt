package app.opentodo.frame

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import app.opentodo.contract.ShellCounts
import java.io.File
import java.util.concurrent.Executor

/**
 * The cold start's picture (native-chrome-android D5): the last list screen the frame showed and
 * its counts, kept when the app stops and drawn at the next launch until the live page has
 * painted. Only for the server and the app build it was taken on (an update's first launch
 * never shows the old build's page), and never for an encrypted account, which may start
 * locked: its pages leave no picture on the device.
 */
class ColdStart(private val dir: File, private val store: Store, private val build: String, private val io: Executor) {
    /** Where the server, the app build and the counts of the picture are kept (`Prefs`). */
    interface Store {
        var server: String?
        var build: String?
        var counts: String?
    }

    private val file get() = File(dir, FILE)

    /** Keeps [picture] of a list of [server] with its [counts], off the main thread. */
    fun keep(picture: Bitmap, server: String, counts: ShellCounts) {
        val json = counts.toJson().toString()
        io.execute {
            dir.mkdirs()
            val tmp = File(dir, "$FILE.tmp")
            val ok = try {
                tmp.outputStream().use { picture.compress(Bitmap.CompressFormat.JPEG, QUALITY, it) }
            } catch (e: java.io.IOException) { false }
            if (ok && tmp.renameTo(file)) {
                store.server = server
                store.build = build
                store.counts = json
            } else tmp.delete()
        }
    }

    /** The picture and counts kept for [server], if any. */
    fun load(server: String): Pair<Bitmap, ShellCounts?>? {
        if (store.server != server || store.build != build || !file.exists()) return null
        val b = BitmapFactory.decodeFile(file.path) ?: return null
        val counts = try { store.counts?.let { ShellCounts.parse(it) } } catch (e: Exception) { null }
        return b to counts
    }

    /** A lock, a sign-out, another server: the picture goes. */
    fun forget() {
        store.server = null
        store.build = null
        store.counts = null
        io.execute { file.delete(); File(dir, "$FILE.tmp").delete() }
    }

    companion object {
        const val FILE = "frame-cold.jpg"
        const val QUALITY = 85

        /** A picture may be kept of a list the frame drew, for an account neither locked nor encrypted. */
        fun mayKeep(hosted: Boolean, depth: Long?, counts: ShellCounts?): Boolean =
            hosted && depth == 0L && counts != null && !counts.locked && counts.encrypted != true
    }
}
