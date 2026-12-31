package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The New note widget's address and the templates it reads from the publication (android-note-widget). */
class WidgetNoteTest {
    private val model = WidgetModel.parse(
        """
        {
          "updatedAt": 1792670400000,
          "locked": false,
          "count": 0,
          "overdue": 0,
          "tasks": [],
          "noteTemplates": [
            {"id": "n-meeting", "title": "Meeting"},
            {"id": "builtin:daily", "title": "Daily"},
            {"id": "n-untitled"},
            {"id": ""}
          ]
        }
        """.trimIndent()
    )!!

    @Test fun `the address opens the notes page creating a note`() {
        assertEquals("/notes?new=1", NoteWidget.path(null))
        assertEquals("/notes?new=1", NoteWidget.path(""))
        assertEquals("/notes?new=1", NoteWidget.path("  "))
        assertEquals("/notes?new=1&template=n-meeting", NoteWidget.path("n-meeting"))
        assertEquals("/notes?new=1&template=builtin%3Adaily", NoteWidget.path("builtin:daily"))
    }

    @Test fun `a template is builtin when its id says so`() {
        assertTrue(NoteWidget.isBuiltin("builtin:daily"))
        assertEquals(false, NoteWidget.isBuiltin("n-meeting"))
    }

    @Test fun `the publication gives the templates, the user's first`() {
        assertEquals(listOf("n-meeting", "builtin:daily", "n-untitled"), model.noteTemplates?.map { it.id })
        assertEquals("Meeting", model.noteTemplate("n-meeting")?.title)
        assertEquals("Daily", model.noteTemplate("builtin:daily")?.title)
        assertNull(model.noteTemplate("n-nowhere"))
        assertNull(model.noteTemplate(null))
        // A template without a title is not offered by the settings.
        assertEquals(listOf("n-meeting", "builtin:daily"), model.pickableNoteTemplates().map { it.id })
    }

    @Test fun `locked - user templates lose their titles, built-ins keep theirs`() {
        val locked = WidgetModel.parse(
            """
            {
              "updatedAt": 1792670400000, "locked": true, "count": 0, "overdue": 0, "tasks": [],
              "noteTemplates": [
                {"id": "n-meeting", "title": "Meeting"},
                {"id": "builtin:daily", "title": "Daily"}
              ]
            }
            """.trimIndent()
        )!!
        assertNull(locked.noteTemplate("n-meeting")?.title)
        assertEquals("Daily", locked.noteTemplate("builtin:daily")?.title)
        assertEquals(listOf("builtin:daily"), locked.pickableNoteTemplates().map { it.id })
    }

    @Test fun `an older web app publishes no templates`() {
        val old = WidgetModel.parse("""{"updatedAt": 1, "locked": false, "count": 0, "overdue": 0, "tasks": []}""")!!
        assertNull(old.noteTemplates)
        assertNull(old.noteTemplate("n-meeting"))
        assertEquals(emptyList<WidgetModel.NoteTemplate>(), old.pickableNoteTemplates())
    }
}
