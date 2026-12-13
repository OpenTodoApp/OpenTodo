package app.opentodo

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.text.format.DateFormat
import android.widget.Button
import android.widget.LinearLayout
import android.widget.DatePicker
import java.time.format.DateTimeFormatter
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

        val suggestions = view.findViewById<LinearLayout>(R.id.snooze_suggestions)
        val now = System.currentTimeMillis()
        val zone = ZoneId.systemDefault()
        val today = java.time.Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val locale = resources.configuration.locales[0]
        val weekday = DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(locale, "EEEMMMd"), locale)
        val clock = DateFormat.getTimeFormat(this)
        for (local in NotificationActions.suggestedTimes(today)) {
            val at = NotificationActions.pickedTarget(local, zone, now, fireAt) ?: continue
            val label = when (local.toLocalDate()) {
                today -> getString(R.string.widget_today)
                today.plusDays(1) -> getString(R.string.widget_tomorrow) + " · " + weekday.format(local)
                else -> weekday.format(local)
            }
            suggestions.addView(Button(this, null, android.R.attr.buttonBarButtonStyle).apply {
                isAllCaps = false
                text = "$label  ·  ${clock.format(at)}"
                setOnClickListener {
                    view.clearFocus()
                    date.updateDate(local.year, local.monthValue - 1, local.dayOfMonth)
                    time.hour = local.hour
                    time.minute = local.minute
                }
            })
        }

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
