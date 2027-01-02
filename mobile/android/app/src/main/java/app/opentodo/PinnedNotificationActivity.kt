package app.opentodo

import android.Manifest
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import app.opentodo.kit.DIALOG_DP
import app.opentodo.kit.DIALOG_FROM_DP
import app.opentodo.kit.Kit
import app.opentodo.kit.KitTextButton
import app.opentodo.kit.KitTheme
import app.opentodo.kit.ProvideKit
import app.opentodo.kit.SectionHeader
import app.opentodo.kit.Sheet
import app.opentodo.kit.SidebarIconImage
import app.opentodo.kit.ThemeStore
import app.opentodo.kit.Tokens

/** A list menu can suggest a key. Only the person confirming here may change what the phone shows. */
class PinnedNotificationActivity : ComponentActivity() {
    private var publication by mutableStateOf<String?>(null)
    private var stopObserving: (() -> Unit)? = null
    private var requested: String? = null
    private var blocked by mutableStateOf(false)
    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val key = requested
        when {
            key == null -> finish()
            granted || !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) -> save(key)
            else -> finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (getSystemService(KeyguardManager::class.java).isDeviceLocked) return finish()
        requested = savedInstanceState?.getString(REQUESTED)
        blocked = savedInstanceState?.getBoolean(BLOCKED) == true
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val prefs = Prefs(this)
        val theme = KitTheme(object : ThemeStore {
            override fun load() = prefs.theme
            override fun save(json: String) { prefs.theme = json }
        })
        setContentView(ComposeView(this).apply {
            setContent {
                val model = remember(publication) { WidgetModel.parse(publication) }
                ProvideKit(theme) { Picker(model) }
            }
        })
    }

    override fun onStart() {
        super.onStart()
        stopObserving = Prefs(this).observeWidget { publication = it }
    }

    override fun onStop() {
        stopObserving?.invoke()
        stopObserving = null
        super.onStop()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(REQUESTED, requested)
        outState.putBoolean(BLOCKED, blocked)
        super.onSaveInstanceState(outState)
    }

    @Composable
    private fun Picker(model: WidgetModel?) {
        val kit = Kit.current
        val current = PinnedNotification.selected(this)
        val choices = remember(model) { model?.let(PinnedList::choices).orEmpty() }
        val names = remember(model) { model?.let(PinnedList::names).orEmpty() }
        val suggested = intent.getStringExtra(LIST)?.takeIf { it in choices }
        val screen = LocalConfiguration.current
        val wide = screen.screenWidthDp >= DIALOG_FROM_DP
        Sheet(
            onDismiss = { finish() },
            modifier = if (wide) Modifier.navigationBarsPadding()
                else Modifier.statusBarsPadding().heightIn(max = screen.screenHeightDp.dp * 0.9f),
            dialogWidth = if (wide) DIALOG_DP else null,
            header = {
                Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    BasicText(
                        stringResource(R.string.pinned_list),
                        Modifier.weight(1f).semantics { heading() },
                        style = kit.text(Tokens.Type.TITLE, "textStrong"),
                    )
                    KitTextButton(stringResource(android.R.string.cancel), { finish() }, role = "muted")
                }
            },
        ) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 12.dp)) {
                Column(Modifier.weight(1f, fill = false).heightIn(max = 500.dp).verticalScroll(rememberScrollState())) {
                    when {
                        blocked -> Unit
                        choices.isEmpty() -> BasicText(
                            stringResource(R.string.widget_project_unlock),
                            Modifier.padding(vertical = 12.dp),
                            style = kit.text(Tokens.Type.PROSE, "muted"),
                        )
                        suggested != null -> Row(
                            Modifier.fillMaxWidth().padding(vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            SidebarIconImage(listIcon(suggested), kit.color("muted"), Modifier.size(18.dp))
                            BasicText(
                                PinnedNotification.title(this@PinnedNotificationActivity, suggested, names[suggested]),
                                Modifier.padding(start = 10.dp),
                                style = kit.text(Tokens.Type.PROSE),
                            )
                        }
                        else -> ListOptions(choices, names, current)
                    }
                }
                val button = Modifier.align(Alignment.CenterHorizontally).padding(top = 6.dp)
                when {
                    blocked -> KitTextButton(stringResource(R.string.pinned_allow), ::openSettings, button, "accentText")
                    suggested != null && suggested != current ->
                        KitTextButton(stringResource(R.string.pinned_pin), { select(suggested) }, button, "accentText")
                    current != null -> KitTextButton(stringResource(R.string.pinned_unpin), ::removePin, button, "accentText")
                    else -> Unit
                }
            }
        }
    }

    @Composable
    private fun ListOptions(choices: List<String>, names: Map<String, String>, current: String?) {
        val sections = remember(choices, names) {
            choices.groupBy { key ->
                when {
                    key.startsWith(WidgetModel.VIEW_PREFIX) -> R.string.widget_project_views
                    key in names -> R.string.frame_projects
                    else -> null
                }
            }
        }
        for ((heading, keys) in sections) {
            if (heading != null) SectionHeader(stringResource(heading), Modifier.padding(top = 6.dp))
            OptionCard {
                keys.forEachIndexed { index, key ->
                    if (index > 0) Hairline()
                    SelectOptionRow(
                        label = PinnedNotification.title(this@PinnedNotificationActivity, key, names[key]),
                        selected = key == current,
                        icon = listIcon(key),
                        maxLines = 2,
                        onClick = { select(key) },
                    )
                }
            }
        }
    }

    private fun listIcon(key: String) = when (key) {
        PinnedList.TODAY -> "calendar-check"
        PinnedList.UPCOMING -> "calendar-days"
        PinnedList.INBOX -> "inbox"
        else -> if (key.startsWith(WidgetModel.VIEW_PREFIX)) "filter" else "folder"
    }

    private fun openSettings() {
        startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        finish()
    }

    private fun removePin() {
        PinnedNotification.clear(this)
        finish()
    }

    private fun select(key: String) {
        if (requested != null) return
        if (Build.VERSION.SDK_INT >= 33 && !Scheduler.notificationsAllowed(this)) {
            requested = key
            permission.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else save(key)
    }

    private fun save(key: String) {
        requested = null
        if (getSystemService(KeyguardManager::class.java).isDeviceLocked) return finish()
        if (PinnedNotification.allowed(this)) {
            PinnedNotification.pin(this, key)
            finish()
        } else blocked = true
    }

    companion object {
        private const val LIST = "list"
        private const val REQUESTED = "requested"
        private const val BLOCKED = "blocked"
        fun intent(context: Context, list: String? = null): Intent =
            Intent(context, PinnedNotificationActivity::class.java).putExtra(LIST, list)
    }
}
