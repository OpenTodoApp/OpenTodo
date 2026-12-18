package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Test

// widget-ring-dial D1: the Today widget's ring is done today out of done plus open.
class WidgetRingTest {
    private val json = """{"updatedAt":1,"locked":false,"count":3,"overdue":1,"tasks":[""" +
        """{"id":"late","title":"Late","priority":4,"overdue":true},""" +
        """{"id":"a","title":"A","time":"09:30","priority":4,"overdue":false},""" +
        """{"id":"b","title":"B","priority":4,"overdue":false}],"actions":["complete"],""" +
        """"completed":{"today":2,"days":[]}}"""

    @Test fun theShareDone() {
        assertEquals(1f / 7, WidgetRing.fraction(1, 6), 1e-6f)
        assertEquals(1f, WidgetRing.fraction(0, 0), 0f)
        assertEquals(0f, WidgetRing.fraction(0, 4), 0f)
    }

    @Test fun aTickOnTheWidgetCountsAsDone() {
        val model = WidgetModel.parse(json)
        assertEquals(2, CompletedModel.parse(json)?.today)
        assertEquals(2, WidgetRing.done(2, model, emptySet()))
        assertEquals(3, WidgetRing.done(2, model, setOf("a")))
        // An overdue task ticked today was due another day, but it is done today too.
        assertEquals(3, WidgetRing.done(2, model, setOf("late")))
    }
}
