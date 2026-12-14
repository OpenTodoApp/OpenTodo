package app.opentodo

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LegacyQuickAddShortcutTest {
    private fun launch(path: String) = Intent(Intent.ACTION_VIEW, Uri.parse("opentodo-open:" + Uri.encode(path)))

    @Test fun previousComponentIsAValidatedTrampolineToThePrivatePanel() {
        val pm = context.packageManager
        val alias = pm.getActivityInfo(ComponentName(context, "app.opentodo.QuickAddOverlayActivity"), 0)
        assertTrue(alias.exported)
        assertEquals(LegacyQuickAddShortcutActivity::class.java.name, alias.targetActivity)
        assertFalse(pm.getActivityInfo(ComponentName(context, QuickAddPanelActivity::class.java), 0).exported)
        val preset = "/?add=Plan%20trip&project=work&label=errands&label=due"
        assertEquals(QuickAddPanelActivity::class.java.name, WidgetStore.openIntent(context, preset).component?.className)
        assertEquals(preset, WidgetStore.openIntent(context, preset).data?.schemeSpecificPart)
        assertEquals(QuickAddPanelActivity::class.java.name, WidgetStore.openIntent(context, "/?add=Plan%20trip").component?.className)
        assertEquals(preset, LegacyQuickAddShortcutActivity.capturePath(launch(preset)))
        assertEquals("/?add=", LegacyQuickAddShortcutActivity.capturePath(launch("/?add=")))
        for (path in listOf("/today", "//example.com/?add=", "/?add=&complete=t", "/?add=#anything")) {
            assertNull(LegacyQuickAddShortcutActivity.capturePath(launch(path)))
        }
        assertNull(LegacyQuickAddShortcutActivity.capturePath(launch("/?add=").setAction(Intent.ACTION_SEND)))
        assertNull(LegacyQuickAddShortcutActivity.capturePath(Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/?add="))))
    }
}
