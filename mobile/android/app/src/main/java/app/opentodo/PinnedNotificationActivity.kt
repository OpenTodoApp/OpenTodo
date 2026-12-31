package app.opentodo

import android.Manifest
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity

/** A list menu can suggest a key. Only the person confirming here may change what the phone shows. */
class PinnedNotificationActivity : AppCompatActivity() {
    private var requested: String? = null
    private var dialog: AlertDialog? = null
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
        if (requested != null) return // Wait for the permission result across rotation.
        val current = PinnedNotification.selected(this)
        val model = WidgetModel.parse(Prefs(this).widget)
        val preferred = intent.getStringExtra(LIST)
        val suggested = if (model != null && preferred != null) PinnedList.resolve(preferred, model, emptySet()) else null
        val builder = AlertDialog.Builder(this).setTitle(R.string.pinned_list)
            .setOnCancelListener { finish() }.setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
        when {
            model == null || model.locked -> {
                builder.setMessage(R.string.widget_project_unlock)
                if (current != null) builder.setPositiveButton(R.string.pinned_unpin) { _, _ -> removePin() }
            }
            suggested != null -> {
                builder.setMessage(PinnedNotification.title(this, suggested.key, suggested.name))
                if (suggested.key == current) builder.setPositiveButton(R.string.pinned_unpin) { _, _ -> removePin() }
                else builder.setPositiveButton(R.string.pinned_pin) { _, _ -> select(suggested.key) }
            }
            else -> {
                val keys = PinnedList.choices(model)
                val names = PinnedList.names(model)
                val titles = listOf(getString(R.string.quick_add_preset_none)) + keys.map { PinnedNotification.title(this, it, names[it]) }
                builder.setSingleChoiceItems(titles.toTypedArray(), keys.indexOf(current) + 1) { d, index ->
                    d.dismiss()
                    if (index == 0) removePin() else select(keys[index - 1])
                }
            }
        }
        dialog = builder.show()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(REQUESTED, requested)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        dialog?.dismiss()
        super.onDestroy()
    }

    private fun removePin() {
        PinnedNotification.clear(this)
        finish()
    }

    private fun select(key: String) {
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
            return
        }
        dialog = AlertDialog.Builder(this).setTitle(R.string.pinned_list).setMessage(R.string.pinned_allow)
            .setOnCancelListener { finish() }.setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
            .setPositiveButton(android.R.string.ok) { _, _ ->
                startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
                finish()
            }.show()
    }

    companion object {
        private const val LIST = "list"
        private const val REQUESTED = "requested"
        fun intent(context: Context, list: String? = null): Intent =
            Intent(context, PinnedNotificationActivity::class.java).putExtra(LIST, list)
    }
}
