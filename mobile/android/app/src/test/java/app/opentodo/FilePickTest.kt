package app.opentodo

import android.webkit.WebChromeClient.FileChooserParams
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class FilePickTest {
    @Test fun offersEveryOpenableFile() {
        // Not narrowed to the input's accept list, so .csv/.sqlite are never greyed out.
        assertEquals("*/*", FilePick.TYPE)
    }

    @Test fun multipleFollowsTheInputMode() {
        assertTrue(FilePick.allowMultiple(FileChooserParams.MODE_OPEN_MULTIPLE))
        assertFalse(FilePick.allowMultiple(FileChooserParams.MODE_OPEN))
    }

    @Test fun theCameraIsOfferedForAttachmentsAndPhotos() {
        // A task's attachments: no accept list (the web view may pass one empty string).
        assertTrue(FilePick.offersCamera(null))
        assertTrue(FilePick.offersCamera(arrayOf()))
        assertTrue(FilePick.offersCamera(arrayOf("")))
        // A note's image, the assistant's photo, a profile picture.
        assertTrue(FilePick.offersCamera(arrayOf("image/*")))
        assertTrue(FilePick.offersCamera(arrayOf("image/png", "image/jpeg")))
        assertTrue(FilePick.offersCamera(arrayOf(".PNG,.svg")))
    }

    @Test fun theCameraIsNotOfferedForOtherFiles() {
        // An import and a theme name only other types.
        assertFalse(FilePick.offersCamera(arrayOf(".json,.csv,.txt,.zip,.sqlite", "application/json", "text/csv")))
        assertFalse(FilePick.offersCamera(arrayOf(".json", ".jsonc", "application/json")))
    }

    @Test fun thePageGetsThePickedFilesOrThePhoto() {
        assertEquals(listOf("content://a", "content://b"), FilePick.answer(true, listOf("content://a", "content://b"), "content://photo", 0))
        // The camera answers with no address: the photo it wrote.
        assertEquals(listOf("content://photo"), FilePick.answer(true, null, "content://photo", 2048))
        assertEquals(listOf("content://photo"), FilePick.answer(true, emptyList(), "content://photo", 2048))
        // The camera wrote nothing, or there was no camera to offer.
        assertNull(FilePick.answer(true, null, "content://photo", 0))
        assertNull(FilePick.answer(true, null, null, 0))
        // Cancelled: nothing, even when a photo file exists.
        assertNull(FilePick.answer(false, null, "content://photo", 2048))
    }
}
