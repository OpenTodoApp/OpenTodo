package app.opentodo

import android.content.Intent
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.ImageButton
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.net.URLDecoder
import java.util.UUID

/** Pure helpers for [QuickAddOverlayActivity], unit-tested on the JVM. */
object QuickAddOverlay {
    /** Whether a task submitted from the overlay can be saved in a background run without opening MainActivity. */
    fun canBackgroundSave(quickAddReply: Boolean, locked: Boolean): Boolean = quickAddReply && !locked

    /** Extracts initial quick-add text from an `opentodo-open:/?add=<text>` path, or empty string. */
    fun prefill(path: String?): String {
        if (path.isNullOrEmpty()) return ""
        val q = path.indexOf('?')
        if (q < 0) return ""
        for (pair in path.substring(q + 1).split('&')) {
            val eq = pair.indexOf('=')
            val key = if (eq >= 0) pair.substring(0, eq) else pair
            if (key != "add") continue
            val raw = if (eq >= 0) pair.substring(eq + 1) else ""
            return try {
                URLDecoder.decode(raw, "UTF-8").take(QuickAddNotification.MAX_TEXT)
            } catch (e: Exception) {
                ""
            }
        }
        return ""
    }
}

/**
 * Floating translucent quick-add overlay over the Home Screen (android-quick-add-overlay):
 * opened from the app-icon "Add task" shortcut without launching MainActivity behind it.
 * On submit, saves via [HiddenRun.enqueueQuickAdd] (non-encrypted accounts) and dismisses
 * immediately; encrypted accounts hand the typed text to MainActivity so nothing is lost.
 */
class QuickAddOverlayActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = Prefs(this)
        if (prefs.server == null) {
            startActivity(Intent(this, MainActivity::class.java).setAction(intent?.action).setData(intent?.data).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            finish()
            return
        }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_quick_add_overlay)

        val backdrop = findViewById<View>(R.id.overlay_backdrop)
        val input = findViewById<EditText>(R.id.overlay_input)
        val send = findViewById<ImageButton>(R.id.overlay_send)

        // Keep the floating card seated cleanly right above the keyboard and navigation bar.
        ViewCompat.setOnApplyWindowInsetsListener(backdrop) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        backdrop.setOnClickListener { finish() }

        val initial = QuickAddOverlay.prefill(intent?.data?.schemeSpecificPart)
        if (initial.isNotEmpty()) {
            input.setText(initial)
            input.setSelection(initial.length)
        }

        fun updateSendState() {
            val hasText = QuickAddNotification.replyText(input.text) != null
            send.isEnabled = hasText
            send.alpha = if (hasText) 1f else 0.35f
        }

        fun submit() {
            val text = QuickAddNotification.replyText(input.text) ?: return
            val locked = WidgetModel.parse(prefs.widget)?.locked == true
            if (QuickAddOverlay.canBackgroundSave(prefs.quickAddReply, locked)) {
                HiddenRun.enqueueQuickAdd(this, text, UUID.randomUUID().toString())
                Toast.makeText(this, R.string.quick_add_overlay_added, Toast.LENGTH_SHORT).show()
            } else {
                startActivity(WidgetStore.openIntent(this, QuickAddNotification.addPath(text)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            finish()
        }

        input.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = updateSendState()
            override fun afterTextChanged(s: Editable?) {}
        })
        input.setOnEditorActionListener { _, actionId, event ->
            if (actionId == EditorInfo.IME_ACTION_SEND || actionId == EditorInfo.IME_ACTION_DONE ||
                (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            ) {
                submit()
                true
            } else false
        }
        send.setOnClickListener { submit() }
        updateSendState()

        input.requestFocus()
        input.post {
            WindowInsetsControllerCompat(window, input).show(WindowInsetsCompat.Type.ime())
        }
    }
}
