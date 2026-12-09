package app.opentodo

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** What a quick action on the app icon (res/xml/shortcuts.xml) may hand to MainActivity. */
object Shortcut {
    /** `opentodo-open:<path>` (Add task, Today) and Change server; anything else is dropped. */
    fun forwards(action: String?, scheme: String?): Boolean =
        (action == Intent.ACTION_VIEW && scheme == "opentodo-open") || action == MainActivity.ACTION_CHANGE_SERVER
}

/**
 * The icon's quick actions, with no window of its own (Theme.NoDisplay). The system starts a
 * static shortcut with a cleared task, which would recreate a running app and lose an open sheet
 * or a sign-in in progress; this activity takes that start in its own task and hands the action
 * to the singleTask MainActivity, which gets it in onNewIntent when it runs. Not exported: the
 * launcher starts shortcuts as this app.
 */
class ShortcutActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val i = intent
        if (Shortcut.forwards(i?.action, i?.data?.scheme)) {
            val target = if (i?.action == Intent.ACTION_VIEW) WidgetStore.openIntent(this, i.data?.schemeSpecificPart.orEmpty())
                else Intent(this, MainActivity::class.java).setAction(i?.action)
            startActivity(target.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        finish()
    }
}

/** The exported name saved by older gesture launchers accepts only their capture intents. */
class LegacyQuickAddShortcutActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        capturePath(intent)?.let { path ->
            startActivity(WidgetStore.openIntent(this, path).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
        finish()
    }

    companion object {
        private val presetParameters = setOf("add", "workspace", "project", "label", "priority", "due")

        internal fun capturePath(intent: Intent?): String? {
            val data = intent?.data ?: return null
            if (intent.action != Intent.ACTION_VIEW || data.scheme != "opentodo-open" || data.fragment != null) return null
            val path = data.schemeSpecificPart ?: return null
            if (!QuickAddPanelActivity.accepts(path)) return null
            val link = Uri.parse(path)
            return path.takeIf { link.fragment == null && presetParameters.containsAll(link.queryParameterNames) }
        }
    }
}
