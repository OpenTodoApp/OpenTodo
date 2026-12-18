// The reminder tool's presets (OpenSpec change quick-add-reminder, D1, D2), loaded with the
// first open: one row, one tap each. A pick writes the reminder's words at the end of the line
// and closes the row; a preset already on the line is marked and does nothing; Custom… starts
// the reminder word. Taps keep the focus in the line, so the keyboard stays up.
import type { MouseEvent } from 'react'
import { logicalToday } from '../../lib/dates'
import { t } from '../../lib/i18n'
import type { ReminderPhrase } from '../../lib/nlp'
import { reminderWord, sameReminder, withReminder } from '../../lib/nlp/lineReminder'
import { FloatingPanel } from '../../ui'
import { useDateTimeFormat } from '../DateTimePrefsProvider'
import type { LineReminder } from './LineReminder'
import { lineOption } from './LineDatePicker'
import { customLabel, reminderChoices } from './reminderChoices'

export default function LineReminderPanel({ reminder, floating }: { reminder: LineReminder; floating: boolean }) {
  const { resolved } = useDateTimeFormat()
  const { input, value, chips, context, change } = reminder.line
  const existing = chips.filter((c) => c.kind === 'reminder').map((c) => c.value as ReminderPhrase)
  const choices = reminderChoices(chips.some((c) => c.kind === 'due'), logicalToday(), resolved)
  const write = (next: string, caretAtEnd: boolean) => {
    change(next)
    reminder.hide()
    requestAnimationFrame(() => {
      const el = input.current
      if (!el) return
      el.focus()
      const at = caretAtEnd ? next.length : 0
      el.setSelectionRange(at, at)
    })
  }
  const pick = (r: ReminderPhrase) => {
    const ctx = context()
    if (!ctx) return
    // On a line with nothing but the reminder, the caret goes before it, so the title is typed in front.
    write(withReminder(value, existing, r, ctx), !!value.trim())
  }
  const custom = () => {
    const ctx = context()
    if (!ctx) return
    const rest = value.trimEnd()
    write(`${rest}${rest ? ' ' : ''}${reminderWord(ctx)} `, true)
  }
  const keep = (e: MouseEvent) => e.preventDefault()
  const row = (
    <div id={reminder.id} role="group" aria-label={t('Reminder')} onMouseDown={keep} onKeyDown={reminder.escape} data-line-reminder-picker
      className={`flex flex-wrap gap-0.5 ${floating ? 'p-2' : 'border-t border-default px-3 py-2'}`}>
      {choices.map((c) => {
        const on = existing.some((e) => sameReminder(e, c.reminder))
        return <button key={c.id} type="button" aria-pressed={on} data-reminder-choice={c.id} className={lineOption(on)} onClick={() => pick(c.reminder)}>{c.label}</button>
      })}
      <button type="button" data-reminder-choice="custom" className={lineOption(false)} onClick={custom}>{customLabel()}</button>
    </div>
  )
  if (!floating) return row
  // A list's line counts as inside, so pressing in its field keeps the row open; the focus stays in the line.
  return (
    <FloatingPanel anchor={reminder.button} scope="form[data-quick-add-layout]" returnFocus={input} onClose={reminder.hide} className="w-[21rem]">
      {row}
    </FloatingPanel>
  )
}
