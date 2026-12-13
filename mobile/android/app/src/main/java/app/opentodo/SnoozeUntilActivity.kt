package app.opentodo

import android.app.DatePickerDialog
import android.app.Dialog
import android.app.TimePickerDialog
import android.os.Bundle
import android.text.format.DateFormat
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.opentodo.kit.Glyph
import app.opentodo.kit.GlyphIcon
import app.opentodo.kit.Kit
import app.opentodo.kit.Sheet
import app.opentodo.kit.Tokens
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/** Only the notification's immutable activity intent can open this picker. */
class SnoozeUntilActivity : ComponentActivity() {
    private var editor: Dialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.getStringExtra("id")
        val fireAt = intent.getLongExtra("fireAt", 0)
        if (id == null || !Notifier.isActive(this, id, fireAt)) {
            finish()
            return
        }
        setNotificationContent {
            SnoozeSheet(fireAt) { until ->
                ReminderActions.run(this, id, ReminderNotificationAction.SNOOZE_UNTIL.wire, fireAt, until)
                finish()
            }
        }
    }

    override fun onDestroy() {
        editor?.dismiss()
        super.onDestroy()
    }

    @Composable
    private fun SnoozeSheet(fireAt: Long, confirm: (Long) -> Unit) {
        val kit = Kit.current
        var now by remember { mutableStateOf(System.currentTimeMillis()) }
        LaunchedEffect(Unit) {
            while (true) {
                delay(60_000L - now % 60_000L)
                now = System.currentTimeMillis()
            }
        }
        val zone = ZoneId.systemDefault()
        val today = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        var choice by rememberSaveable { mutableStateOf(LocalDateTime.now().plusMinutes(10).withSecond(0).withNano(0)) }
        val locale = resources.configuration.locales[0]
        val date = remember(locale) { DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(locale, "EEEMMMd"), locale) }
        val clock = DateTimeFormatter.ofPattern(if (DateFormat.is24HourFormat(this)) "HH:mm" else "h:mm a", locale)
        fun target(at: Long) = NotificationActions.pickedTarget(choice, zone, at, fireAt)

        Sheet(onDismiss = { finish() }, header = {
            NotificationHeader(stringResource(R.string.action_snooze_until), enabled = target(now) != null) {
                now = System.currentTimeMillis()
                target(now)?.let(confirm)
            }
        }) {
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
                for (local in NotificationActions.suggestedTimes(today)) {
                    if (NotificationActions.pickedTarget(local, zone, now, fireAt) == null) continue
                    val active = local == choice
                    val label = when (local.toLocalDate()) {
                        today -> stringResource(R.string.widget_today)
                        today.plusDays(1) -> stringResource(R.string.widget_tomorrow)
                        else -> date.format(local)
                    }
                    val icon = when (local.toLocalDate()) {
                        today -> Glyph.MOON
                        today.plusDays(1) -> Glyph.SUN
                        else -> Glyph.CALENDAR
                    }
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(Tokens.Radius.CARD.dp))
                            .background(kit.color(if (active) "accentSoft" else "surface"))
                            .semantics { selected = active }
                            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button) { choice = local }
                            .heightIn(min = 48.dp).padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        GlyphIcon(icon, kit.color(if (active) "accentSoftText" else "muted"), Modifier.size(19.dp))
                        BasicText(label, Modifier.weight(1f), style = kit.text(Tokens.Type.PROSE, if (active) "accentSoftText" else "textStrong"))
                        BasicText(clock.format(local), style = kit.text(Tokens.Type.H3, if (active) "accentSoftText" else "muted"))
                    }
                }
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    val fullDate = if (choice.year == today.year) date.format(choice) else DateFormat.getDateFormat(this@SnoozeUntilActivity)
                        .format(choice.toLocalDate().atStartOfDay(zone).toInstant().toEpochMilli())
                    EditField(fullDate, Modifier.weight(1.5f).testTag("snooze-date")) {
                        editor = DatePickerDialog(this@SnoozeUntilActivity, { _, year, month, day ->
                            choice = LocalDate.of(year, month + 1, day).atTime(choice.toLocalTime())
                        }, choice.year, choice.monthValue - 1, choice.dayOfMonth).apply {
                            datePicker.minDate = System.currentTimeMillis()
                            show()
                        }
                    }
                    EditField(clock.format(choice), Modifier.weight(1f).testTag("snooze-time")) {
                        editor = TimePickerDialog(this@SnoozeUntilActivity, { _, hour, minute ->
                            choice = choice.withHour(hour).withMinute(minute)
                        }, choice.hour, choice.minute, DateFormat.is24HourFormat(this@SnoozeUntilActivity)).apply { show() }
                    }
                }
            }
        }
    }
}

@Composable
private fun EditField(value: String, modifier: Modifier, edit: () -> Unit) {
    val kit = Kit.current
    val shape = RoundedCornerShape(Tokens.Radius.SURFACE.dp)
    Row(
        modifier.clip(shape).background(kit.color("raised")).border(1.dp, kit.color("borderInput"), shape)
            .clickable(remember { MutableInteractionSource() }, kit.ripple, role = Role.Button, onClick = edit)
            .heightIn(min = 48.dp).padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BasicText(value, Modifier.weight(1f), style = kit.text(Tokens.Type.H3, "accentText"))
        BasicText("›", style = kit.text(Tokens.Type.TITLE, "muted"))
    }
}
