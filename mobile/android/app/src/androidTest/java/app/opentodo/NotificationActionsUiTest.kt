package app.opentodo

import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.espresso.Espresso.onView
import androidx.test.espresso.action.ViewActions.click
import androidx.test.espresso.matcher.RootMatchers.isDialog
import androidx.test.espresso.matcher.ViewMatchers.withText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class NotificationActionsUiTest {
    @get:Rule val compose = createEmptyComposeRule()

    @After fun tearDown() = resetApp()

    @Test fun keepsDoneAndChangesBothOtherSlots() {
        resetApp()
        Prefs(context).widget = """{"snoozeUntil":true}"""
        ActivityScenario.launch(NotificationActionsActivity::class.java).use {
            compose.onNodeWithText(context.getString(R.string.action_snooze)).performClick()
            onView(withText(R.string.action_snooze_30m)).inRoot(isDialog()).perform(click())
            compose.onNodeWithText(context.getString(R.string.action_dismiss)).performClick()
            onView(withText(R.string.action_snooze_until)).inRoot(isDialog()).perform(click())
            compose.onNodeWithText(context.getString(android.R.string.ok)).performClick()
            assertEquals(
                listOf(ReminderNotificationAction.DONE, ReminderNotificationAction.SNOOZE_30M, ReminderNotificationAction.SNOOZE_UNTIL),
                NotificationActions.configured(context),
            )
        }
    }
}
