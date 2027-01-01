package app.opentodo

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.LauncherApps
import android.content.pm.ShortcutManager
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class QuickAddShortcutTest {
    @get:Rule val compose = createEmptyComposeRule()

    @Suppress("DEPRECATION")
    @Test fun saveReturnsAPinRequestAndTheSamePresetForLegacyLaunchers() {
        val create = Intent(context, QuickAddConfigActivity::class.java).setAction(Intent.ACTION_CREATE_SHORTCUT)
        ActivityScenario.launchActivityForResult<QuickAddConfigActivity>(create).use { scenario ->
            compose.onNodeWithText(context.getString(R.string.widget_tomorrow)).performClick()
            compose.onNodeWithText(context.getString(R.string.quick_add_preset_save)).performClick()
            val result = scenario.result
            assertEquals(Activity.RESULT_OK, result.resultCode)
            val data = checkNotNull(result.resultData)
            val launch = checkNotNull(data.getParcelableExtra<Intent>(Intent.EXTRA_SHORTCUT_INTENT))
            assertEquals(ComponentName(context, MainActivity::class.java), launch.component)
            assertEquals(Intent.ACTION_VIEW, launch.action)
            assertEquals("/?add=&due=tomorrow", launch.data?.schemeSpecificPart)
            assertTrue(data.getStringExtra(Intent.EXTRA_SHORTCUT_NAME).orEmpty().isNotBlank())
            if (context.getSystemService(ShortcutManager::class.java).isRequestPinShortcutSupported) {
                val pin = context.getSystemService(LauncherApps::class.java).getPinItemRequest(data)
                assertNotNull("Launcher needs a system pin request", pin)
                assertEquals(LauncherApps.PinItemRequest.REQUEST_TYPE_SHORTCUT, pin.requestType)
                assertEquals(data.getStringExtra(Intent.EXTRA_SHORTCUT_NAME), pin.shortcutInfo?.shortLabel)
            }
        }
    }
}
