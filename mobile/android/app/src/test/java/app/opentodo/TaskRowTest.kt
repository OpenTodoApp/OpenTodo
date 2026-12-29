package app.opentodo

import app.opentodo.contract.ShellDensity
import app.opentodo.kit.CheckState
import app.opentodo.kit.FallbackRoles
import app.opentodo.kit.RowFact
import app.opentodo.kit.RowLook
import app.opentodo.kit.RowModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** How the kit's task row reads its view (native-kit task 3.2), the same cases as the iOS app's `TaskRowTests`. */
class TaskRowTest {
    private val row = RowModel(id = "t1", title = "Call the dentist", priority = 1, checkLabel = "Complete task")

    @Test
    fun atMostFourFactsShow() {
        val facts = (1..6).map { RowFact("f$it", "fact $it") }
        assertEquals(listOf("f1", "f2", "f3", "f4"), RowLook.facts(row.copy(facts = facts)).map { it.id })
    }

    @Test
    fun aDetailedRowShowsEveryFactFourToALine() {
        val facts = (1..6).map { RowFact("f$it", "fact $it") }
        assertEquals(listOf(listOf("f1", "f2", "f3", "f4")), RowLook.factLines(row.copy(facts = facts)).map { l -> l.map { it.id } })
        assertEquals(listOf(listOf("f1", "f2", "f3", "f4"), listOf("f5", "f6")), RowLook.factLines(row.copy(facts = facts, detailed = true)).map { l -> l.map { it.id } })
        assertEquals(0, RowLook.factLines(row.copy(detailed = true)).size)
    }

    @Test
    fun aDoneTitleIsFaintAndTonesColourTheirFacts() {
        assertEquals("textStrong", RowLook.titleRole(row))
        assertEquals("faint", RowLook.titleRole(row.copy(done = true)))
        assertEquals(listOf("danger", "accent", "muted"), listOf(RowFact("d", "Yesterday", "danger"), RowFact("a", "Today", "accent"), RowFact("p", "Home")).map(RowLook::factRole))
        for (role in listOf("textStrong", "faint", "danger", "accent", "muted", "selected")) assertTrue(role, FallbackRoles.LIGHT.containsKey(role))
    }

    @Test
    fun theRowIsAtLeast48Or44InCompact() {
        assertEquals(48f, RowLook.minHeight(ShellDensity.COMFORTABLE))
        assertEquals(44f, RowLook.minHeight(ShellDensity.COMPACT))
    }

    @Test
    fun theCheckFollowsTheTaskAndAPendingTap() {
        assertEquals(CheckState.OPEN, RowLook.check(row))
        assertEquals(CheckState.DONE, RowLook.check(row.copy(done = true)))
        assertEquals(CheckState.PENDING, RowLook.check(row, pending = true))
    }
}
