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
 * locked: its pages leave no picture on the device. With the picture of a native list, its
 * view is kept too (`frame-list.json`, its route with the picture's), so the next launch draws the screen itself.
 */
class ColdStart(private val dir: File, private val store: Store, private val build: String, private val io: Executor) {
    /** Where the server, the app build and the counts of the picture are kept (`Prefs`). */
    interface Store {
        var server: String?
        var build: String?
        var counts: String?
        /** The route of the screen pictured, and the day for a picture of Today (native-today-android 3.2). */
        var route: String? get() = null; set(_) {}
        var day: String? get() = null; set(_) {}
    }

    /** The route of the screen pictured, if known. */
    val route: String? get() = store.route

    private val file get() = File(dir, FILE)
    private val viewFile get() = File(dir, VIEW_FILE)

    /**
     * Keeps the native Today's last view (native-today-android 2.4) under the same rules as the
     * picture: written off the main thread, read only for the same server and build. Null forgets it
     * (the screen left was not Today).
     */
    fun keepView(json: String?) {
        io.execute {
            if (json == null) { viewFile.delete(); return@execute }
            dir.mkdirs()
            val tmp = File(dir, "$VIEW_FILE.tmp")
            val ok = try { tmp.writeText(json); true } catch (e: java.io.IOException) { false }
            if (!ok || !tmp.renameTo(viewFile)) tmp.delete()
        }
    }

    /** The view kept for [server] with the picture, if the screen left was the native Today. */
    fun loadView(server: String): String? {
        if (store.server != server || store.build != build || !viewFile.exists()) return null
        return try { viewFile.readText() } catch (e: java.io.IOException) { null }
    }

    /**
     * Keeps [picture] of the list at [route] of [server] with its [counts], off the main thread.
     * A picture of Today carries its [day]: on another day it is not drawn.
     */
    fun keep(picture: Bitmap, server: String, counts: ShellCounts, route: String? = null, day: String? = null) {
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
                store.route = route
                store.day = day
            } else tmp.delete()
        }
    }

    /** The picture and counts kept for [server], if any, and not a Today of a day before [today]. */
    fun load(server: String, today: String? = null): Pair<Bitmap, ShellCounts?>? {
        if (store.server != server || store.build != build || !file.exists()) return null
        if (today != null && store.day != null && store.day != today) return null
        val b = BitmapFactory.decodeFile(file.path) ?: return null
        val counts = try { store.counts?.let { ShellCounts.parse(it) } } catch (e: Exception) { null }
        return b to counts
    }

    /** A lock, a sign-out, another server: the picture goes. */
    fun forget() {
        store.server = null
        store.build = null
        store.counts = null
        store.route = null
        store.day = null
        io.execute { file.delete(); File(dir, "$FILE.tmp").delete(); viewFile.delete() }
    }

    companion object {
        const val FILE = "frame-cold.jpg"
        const val VIEW_FILE = "frame-list.json"
        const val QUALITY = 85

        /** A picture may be kept of a list the frame drew, for an account neither locked nor encrypted. */
        fun mayKeep(hosted: Boolean, depth: Long?, counts: ShellCounts?): Boolean =
            hosted && depth == 0L && counts != null && !counts.locked && counts.encrypted != true
    }
}
