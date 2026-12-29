package app.opentodo

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DetailLinkTest {
    @Test fun widgetAndReminderLinksKeepTheirList() {
        for (list in listOf("/", "/today", "/upcoming", "/inbox", "/day/2026-03-19", "/project/home", "/views/work")) {
            assertEquals(DetailLink("/task/task-1", list), DetailLink.parse(ReminderSchedule.taskPath("task-1", list)))
        }
        for (route in listOf("/task/one", "/habits", "/habits/read_1")) {
            assertEquals(DetailLink(route), DetailLink.parse(route))
        }
    }

    @Test fun commandsAndUnrecognisedAddressesStayOnTheNormalPath() {
        for (path in listOf(
            "/", "/today", "//example.org", "/../?task=t", "/task/a%2Fb", "/?task=t&add=", "/today?task=",
            "/?task=t#go", "/?reminder=r&action=done", "/?add=", "/habits?check=t", "/habits/../task/t",
            "/habits/with/p", "/habits/" + "a".repeat(65), "/workspace/id?task=t", "/project/../?task=t",
        )) assertNull(path, DetailLink.parse(path))
    }
}
