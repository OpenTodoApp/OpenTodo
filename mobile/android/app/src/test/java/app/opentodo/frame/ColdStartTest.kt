package app.opentodo.frame

import app.opentodo.contract.ShellCounts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/** native-chrome-android D5: which screens leave a picture for the next launch, and when it goes. */
class ColdStartTest {
    private val open = ShellCounts(inbox = 3, today = 5, locked = false)

    @Test
    fun onlyAListTheFrameDrewOfAnAccountNeitherLockedNorEncrypted() {
        assertTrue(ColdStart.mayKeep(hosted = true, depth = 0, counts = open))
        assertFalse(ColdStart.mayKeep(hosted = false, depth = 0, counts = open))
        // A task page or Settings: the launch opens on a list.
        assertFalse(ColdStart.mayKeep(hosted = true, depth = 2, counts = open))
        assertFalse(ColdStart.mayKeep(hosted = true, depth = 0, counts = null))
        assertFalse(ColdStart.mayKeep(hosted = true, depth = 0, counts = open.copy(locked = true)))
        // An encrypted account may start locked: none of its pages is kept, even unlocked.
        assertFalse(ColdStart.mayKeep(hosted = true, depth = 0, counts = open.copy(encrypted = true)))
    }

    @Test
    fun aPictureIsForItsServerAndGoesOnForget() {
        val dir = Files.createTempDirectory("cold").toFile()
        val store = object : ColdStart.Store { override var server: String? = "https://a.example"; override var build: String? = "7"; override var counts: String? = "{}" }
        File(dir, ColdStart.FILE).writeText("not read")
        val cold = ColdStart(dir, store, "7") { it.run() }
        // Another server's launch shows nothing.
        assertNull(cold.load("https://b.example"))
        // Nor does the first launch of an update: the old build's page is not this one's.
        assertNull(ColdStart(dir, store, "8") { it.run() }.load("https://a.example"))
        cold.forget()
        assertNull(store.server)
        assertNull(store.counts)
        assertFalse(File(dir, ColdStart.FILE).exists())
        assertNull(cold.load("https://a.example"))
    }

    @Test
    fun theNativeTodaysViewIsKeptWithThePictureAndGoesWithIt() {
        val dir = Files.createTempDirectory("cold").toFile()
        val store = object : ColdStart.Store { override var server: String? = "https://a.example"; override var build: String? = "7"; override var counts: String? = "{}" }
        val cold = ColdStart(dir, store, "7") { it.run() }
        cold.keepView("{\"view\":\"today\"}")
        assertEquals("{\"view\":\"today\"}", cold.loadView("https://a.example"))
        // Another server, another build: nothing.
        assertNull(cold.loadView("https://b.example"))
        assertNull(ColdStart(dir, store, "8") { it.run() }.loadView("https://a.example"))
        // The screen left was not Today: no view.
        cold.keepView(null)
        assertNull(cold.loadView("https://a.example"))
        // A lock, a sign-out, another server: it goes with the picture.
        cold.keepView("{}")
        cold.forget()
        assertFalse(File(dir, ColdStart.VIEW_FILE).exists())
    }

    @Test
    fun aPictureOfTodayIsForItsDayAndKnowsItsRoute() {
        val dir = Files.createTempDirectory("cold").toFile()
        val store = object : ColdStart.Store {
            override var server: String? = "https://a.example"; override var build: String? = "7"; override var counts: String? = "{}"
            override var route: String? = "/today"; override var day: String? = "2026-12-07"
        }
        File(dir, ColdStart.FILE).writeText("not read")
        val cold = ColdStart(dir, store, "7") { it.run() }
        assertEquals("/today", cold.route)
        // Yesterday's Today is not drawn the next morning (3.2, B).
        assertNull(cold.load("https://a.example", "2026-12-08"))
        // A list that is not a day's has no day, and stays.
        store.day = null
        cold.forget()
        assertNull(store.route)
        assertNull(store.day)
    }
}
