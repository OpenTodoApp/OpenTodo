package app.opentodo

import android.webkit.WebChromeClient.FileChooserParams

/**
 * The picker the web view opens for an `<input type="file">`. We build the intent
 * ourselves instead of [FileChooserParams.createIntent], whose type filter (derived
 * from the input's `accept` list) greys out `.csv` and `.sqlite` on devices that do
 * not map those extensions to a MIME type, so an import cannot reach them. Offering
 * every openable file keeps it reachable; the web page validates what it accepts.
 */
object FilePick {
    /** Any openable file, so no extension is greyed out. */
    const val TYPE = "*/*"

    /** Whether the input allows choosing several files at once. */
    fun allowMultiple(mode: Int): Boolean = mode == FileChooserParams.MODE_OPEN_MULTIPLE

    private val PHOTO_EXTENSIONS = setOf(".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".gif")

    /**
     * android-camera-photo: whether the picker also offers the camera, as Chrome does. An input
     * without an accept list (a task's attachments) or one that accepts an image does; one that
     * names only other types (an import, a theme) opens the files alone.
     */
    fun offersCamera(accept: Array<String>?): Boolean {
        val types = accept.orEmpty().flatMap { it.split(',') }.map { it.trim().lowercase() }.filter { it.isNotEmpty() }
        return types.isEmpty() || types.any { it == "*/*" || it.startsWith("image/") || it in PHOTO_EXTENSIONS }
    }

    /**
     * What the page gets back: nothing when the picker was cancelled, else the files picked,
     * else the photo when the camera wrote one (a camera app answers with no address of its own).
     */
    fun <T> answer(ok: Boolean, picked: List<T>?, photo: T?, photoBytes: Long): List<T>? = when {
        !ok -> null
        !picked.isNullOrEmpty() -> picked
        photo != null && photoBytes > 0 -> listOf(photo)
        else -> null
    }
}
