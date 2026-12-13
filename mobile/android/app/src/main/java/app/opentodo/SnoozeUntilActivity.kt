package app.opentodo

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.text.format.DateFormat
import android.widget.DatePicker
import android.widget.TimePicker
import java.time.LocalDateTime
import java.time.ZoneId

/** Only the notification's immutable activity intent can open this picker. */
class SnoozeUntilActivity : Activity() {
    private lateinit var date: DatePicker
    private lateinit var time: TimePicker
    private lateinit var dialog: AlertDialog

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.getStringExtra("id")
        val fireAt = intent.getLongExtra("fireAt", 0)
        if (id == null || !Notifier.isActive(this, id, fireAt)) {
            finish()
            return
        }

        val view = layoutInflater.inflate(R.layout.snooze_until, null)
        date = view.findViewById(R.id.snooze_date)
        time = view.findViewById(R.id.snooze_time)
        val initial = savedInstanceState?.getString("choice")?.let { LocalDateTime.parse(it) }
            ?: LocalDateTime.now().plusMinutes(10)
        time.setIs24HourView(DateFormat.is24HourFormat(this))
        time.hour = initial.hour
        time.minute = initial.minute
        date.minDate = System.currentTimeMillis()
        date.init(initial.year, initial.monthValue - 1, initial.dayOfMonth, null)

        dialog = AlertDialog.Builder(this)
            .setTitle(R.string.action_snooze_until)
            .setView(view)
            .setNegativeButton(android.R.string.cancel) { _, _ -> finish() }
            .setOnCancelListener { finish() }
            .setPositiveButton(android.R.string.ok, null)
            .show()
        val ok = dialog.getButton(AlertDialog.BUTTON_POSITIVE)
        fun target() = NotificationActions.pickedTarget(choice(), ZoneId.systemDefault(), System.currentTimeMillis(), fireAt)
        fun validate() { ok.isEnabled = target() != null }
        date.setOnDateChangedListener { _, _, _, _ -> validate() }
        time.setOnTimeChangedListener { _, _, _ -> validate() }
        validate()
        ok.setOnClickListener {
            view.clearFocus()
            val until = target() ?: return@setOnClickListener validate()
            ReminderActions.run(this, id, ReminderNotificationAction.SNOOZE_UNTIL.wire, fireAt, until)
            finish()
        }
    }

    private fun choice() = LocalDateTime.of(date.year, date.month + 1, date.dayOfMonth, time.hour, time.minute)

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (::dialog.isInitialized) outState.putString("choice", choice().toString())
    }

    override fun onDestroy() {
        if (::dialog.isInitialized) dialog.dismiss()
        super.onDestroy()
    }
}
