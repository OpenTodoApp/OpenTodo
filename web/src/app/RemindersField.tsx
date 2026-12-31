import { Button, ErrorText, Icon, Menu, NumberInput, Select } from '../ui'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { lazy } from '../lib/lazy'
import { useReminderRows, useReminderSource } from '../lib/localData'
import { addDaysISO, localDueOf, todayISO } from '../lib/dates'
import { addReminder, deleteReminder, dismissReminder, rearmReminder, setReminderUrgent, snoozeReminder, sortReminders, updateReminder, type ReminderInput } from '../lib/reminders'
import { isLocationKind, radiusOf, reminderPoint, useGeofencesHere, type LocationKind } from '../lib/geofences'
import { locationLabel, shownLocation, usePlaceRows } from '../lib/locations'
import { FiresOnPhone, LocationMenuGroup, locationReminderName, radiusText } from './LocationReminders'
import { allowUrgentAlarms } from '../lib/shell'

// The radius form loads with its first use (location-reminders: keep the first load small).
const LocationReminderEditor = lazy(() => import('./LocationReminderEditor').then((m) => ({ default: m.LocationReminderEditor })))
import { DEADLINE_PRESETS, deadlineOffsetLabel, DEFAULT_REMINDER_TIME, fromLocalParts, isDelivered, isDismissed, offsetLabel, RELATIVE_PRESETS, toLocalParts } from '../lib/reminderTime'
import type { Reminder, Task } from '../lib/types'
import type { OffsetKind } from '../lib/reminderSource'
import { MenuGroup, MenuItem, MenuSeparator } from '../ui'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { DateField } from './datetime/DateField'
import { TimeField } from './datetime/TimeField'
import { t } from '../lib/i18n'
import { messageOf } from '../lib/errorText'
import { useAction } from '../lib/useAction'
import { composing } from '../lib/composeKey'

/** A sensible default moment for a new absolute reminder: the due time, else tomorrow 09:00. */
function defaultMoment(task: Task): { date: string; time: string } {
  const due = localDueOf(task.due)
  if (due) return { date: due.date, time: due.time ?? DEFAULT_REMINDER_TIME }
  // Reminders are instants and keep the calendar date (day-boundary D2): tomorrow is the next calendar day.
  return { date: addDaysISO(todayISO(), 1), time: '09:00' }
}

/**
 * Reminders row of the task panel (OpenSpec change `reminders`; layout from
 * task-detail-redesign D8): each reminder is a chip with its own actions menu
 * (edit, snooze and dismiss once it has fired, delete), and "Add reminder" is a
 * menu of relative presets plus a custom offset or a set date and time. The
 * date and time editors are the date-time-preferences fields. Once the task has
 * a deadline the menu also offers deadline reminders (OpenSpec change `deadlines`).
 */
export function RemindersField({ task, onAddLocation }: { task: Task; onAddLocation?: () => void }) {
  const rows = useReminderRows(task.id)
  // A subtask without the date counts from the nearest task above with it (subtask-reminders-follow-parent).
  const dueSource = useReminderSource(task, 'relative')
  const deadlineSource = useReminderSource(task, 'deadline')
  const reminders = useMemo(() => sortReminders(rows.filter((r) => !r.deleted_at)), [rows])
  const [adding, setAdding] = useState<'custom' | 'deadline' | 'absolute' | LocationKind | null>(null)
  // Location reminders (location-reminders D5): the task's point and the place's name.
  const placeRows = usePlaceRows()
  const places = useMemo(() => new Map(placeRows.map((p) => [p.id, p])), [placeRows])
  const point = reminderPoint(task, places)
  const shown = shownLocation(task, places)
  const place = shown && !shown.encrypted ? locationLabel(shown) : ''
  const firesHere = useGeofencesHere()
  const [editing, setEditing] = useState<string | null>(null)
  const { formatInstant } = useDateTimeFormat()
  const { error, run: attempt } = useAction({ describe: messageOf, concurrent: true })
  // A change that succeeds also closes the editor it came from.
  const run = (fn: () => Promise<unknown>) => attempt(async () => {
    await fn()
    setAdding(null)
    setEditing(null)
  })

  const now = Date.now()
  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5 empty:hidden" aria-label={t('Reminders')}>
        {reminders.map((r) => {
          if (isLocationKind(r.kind)) {
            const name = locationReminderName(r.kind, place)
            const dismissed = r.dismissed_at != null
            if (editing === r.id) {
              return (
                <li key={r.id} className="w-full" data-reminder-id={r.id}>
                  <Suspense fallback={null}><LocationReminderEditor kind={r.kind} place={place} point={point} initial={r} onCancel={() => setEditing(null)}
                    onSave={(input) => void run(() => updateReminder(r.id, input))} /></Suspense>
                </li>
              )
            }
            return (
              <li key={r.id} data-reminder-id={r.id} data-location-chip
                className={`inline-flex max-w-full items-center gap-1 rounded-full border border-default py-0.5 ps-2.5 pe-0.5 text-body ${dismissed ? 'text-faint' : 'text-default'}`}>
                <Icon name={r.kind === 'arrive' ? 'map-pin' : 'log-out'} className="shrink-0 text-faint" />
                <span className="min-w-0">
                  <span className="flex min-w-0 items-center gap-1">
                    <span className="truncate">{name}</span>
                    <span className="shrink-0 text-meta text-muted tabular-nums">· {radiusText(radiusOf(r))}</span>
                    {dismissed && <span className="shrink-0 text-meta text-muted">· {t('dismissed')}</span>}
                    {!point && <span className="shrink-0 text-meta text-muted">· {t('no point on the map')}</span>}
                    {!firesHere && <FiresOnPhone part="icon" />}
                  </span>
                  {!firesHere && <FiresOnPhone part="line" />}
                </span>
                <Menu kind="menu" label={t('Actions for reminder {name}', { name })} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm rounded-full px-1.5 py-1" width="sm:w-56">
                  <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(r.id)} />
                  {dismissed
                    ? <MenuItem label={t('Arm again')} icon="bell" onSelect={() => void run(() => rearmReminder(r.id))} />
                    : <MenuItem label={t('Dismiss')} icon="check" onSelect={() => void run(() => dismissReminder(r.id))} />}
                  <MenuSeparator />
                  <MenuItem label={t('Delete reminder')} icon="trash-2" danger onSelect={() => void run(() => deleteReminder(r.id))} />
                </Menu>
              </li>
            )
          }
          const fired = r.fire_at !== null && r.fire_at <= now
          const state = r.fire_at === null ? (r.kind === 'deadline' ? t('no deadline') : t('no due date')) : isDismissed(r) ? t('dismissed') : fired ? (isDelivered(r) ? t('sent') : t('fired')) : ''
          const when = r.fire_at !== null ? formatInstant(r.fire_at, 'long') : t('Not scheduled')
          // On a date-only due a relative reminder reads as its moment, not as hours after 09:00 (reminder-at-time D2).
          const asMoment = r.kind === 'relative' && !!task.due && !task.due.time && r.fire_at !== null
          const name = asMoment ? when : r.kind === 'relative' ? offsetLabel(r.offset_minutes) : r.kind === 'deadline' ? deadlineOffsetLabel(r.offset_minutes) : when
          if (editing === r.id) {
            return (
              <li key={r.id} className="w-full" data-reminder-id={r.id}>
                <ReminderEditor task={task} initial={r} onCancel={() => setEditing(null)} onSave={(input) => void run(() => updateReminder(r.id, input))} />
              </li>
            )
          }
          return (
            <li key={r.id} data-reminder-id={r.id}
              className={`inline-flex max-w-full items-center gap-1 rounded-full border border-default py-0.5 ps-2.5 pe-0.5 text-body ${isDismissed(r) ? 'text-faint' : 'text-default'}`}>
              <Icon name={r.urgent ? 'alarm-clock' : 'bell'} className={fired && !isDismissed(r) ? 'text-accent' : 'text-faint'} />
              <span className="min-w-0 truncate">
                {r.kind !== 'absolute' && !asMoment ? <>{name} <span className="text-meta text-muted" data-testid="reminder-time">{when}</span></> : <span data-testid="reminder-time">{when}</span>}
                {state && <span className="text-meta text-muted"> · {state}</span>}
              </span>
              {r.repeat_minutes != null && <Icon name="repeat" label={repeatLabel(r.repeat_minutes)} className="text-faint" />}
              <Menu kind="menu" label={t('Actions for reminder {name}', { name })} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm rounded-full px-1.5 py-1" width="sm:w-56">
                <MenuItem label={t('Edit')} icon="pencil" onSelect={() => setEditing(r.id)} />
                {fired && !isDismissed(r) && <MenuItem label={t('Snooze 10 minutes')} icon="clock" onSelect={() => void run(() => snoozeReminder(r.id, '10m'))} />}
                {fired && !isDismissed(r) && <MenuItem label={t('Dismiss')} icon="check" onSelect={() => void run(() => dismissReminder(r.id))} />}
                {/* ios-urgent-alarms D2: rings as an alarm in the phone apps, an ordinary reminder elsewhere.
                    android-urgent-alarms D4: turning it on lets the Android app ask for what an alarm needs. */}
                <MenuItem label={t('Urgent')} checked={r.urgent === true} onSelect={() => {
                  if (r.urgent !== true) allowUrgentAlarms()
                  void run(() => setReminderUrgent(r.id, r.urgent !== true))
                }} />
                <MenuSeparator />
                <MenuItem label={t('Delete reminder')} icon="trash-2" danger onSelect={() => void run(() => deleteReminder(r.id))} />
              </Menu>
            </li>
          )
        })}
      </ul>
      {adding === null ? (
        <Menu kind="menu" label={t('Add reminder')} align="start" width="sm:w-64"
          trigger={<><Icon name="plus" />{t('Add reminder')}</>} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm px-2 py-1 text-body text-accent">
          <MenuGroup label={t('Before the due time')}>
            {RELATIVE_PRESETS.map((p) => (
              <MenuItem key={p.minutes} label={p.label} icon="bell" description={dueSource ? undefined : t('Fires once the task has a due date')}
                onSelect={() => void run(() => addReminder(task.id, { kind: 'relative', offset_minutes: p.minutes }))} />
            ))}
          </MenuGroup>
          {deadlineSource && (
            <>
              <MenuSeparator />
              <MenuGroup label={t('Before the deadline')}>
                {DEADLINE_PRESETS.map((p) => (
                  <MenuItem key={p.minutes} label={p.label} icon="hourglass"
                    onSelect={() => void run(() => addReminder(task.id, { kind: 'deadline', offset_minutes: p.minutes }))} />
                ))}
                <MenuItem label={t('Custom before the deadline…')} icon="pencil" onSelect={() => setAdding('deadline')} />
              </MenuGroup>
            </>
          )}
          <MenuSeparator />
          <MenuItem label={t('Custom…')} icon="pencil" onSelect={() => setAdding('custom')} />
          <MenuItem label={t('At a time…')} icon="calendar-days" onSelect={() => setAdding('absolute')} />
          <MenuSeparator />
          <LocationMenuGroup place={place} hasPoint={!!point} onPick={setAdding} onAddLocation={onAddLocation} />
        </Menu>
      ) : adding === 'arrive' || adding === 'leave' ? (
        <Suspense fallback={null}><LocationReminderEditor kind={adding} place={place} point={point} onCancel={() => setAdding(null)}
          onSave={(input) => void run(() => addReminder(task.id, input))} /></Suspense>
      ) : (
        <ReminderEditor
          task={task}
          initial={null}
          mode={adding === 'custom' ? 'relative' : adding}
          onCancel={() => setAdding(null)}
          onSave={(input) => void run(() => addReminder(task.id, input))}
        />
      )}
      {reminders.some((r) => r.kind === 'relative') && <SourceNote kind="relative" task={task} source={dueSource} />}
      {reminders.some((r) => r.kind === 'deadline') && <SourceNote kind="deadline" task={task} source={deadlineSource} />}
      {error && <ErrorText>{error}</ErrorText>}
    </div>
  )
}

/**
 * What an offset reminder counts from, under the reminders (subtask-reminders-follow-parent):
 * the task's own date says nothing unless the due has no time; a task above is named; and
 * with no date to count from anywhere, the note says so plainly.
 */
function SourceNote({ kind, task, source }: { kind: OffsetKind; task: Task; source: Task | null | undefined }) {
  if (source === undefined) return null
  const note = (text: string) => <p className="text-meta text-faint" data-testid={`reminder-source-${kind}`}>{text}</p>
  if (source === null) {
    if (kind === 'deadline') return note(task.parent_id ? t('Not scheduled: neither this task nor a task above it has a deadline.') : t('Deadline reminders fire once the task has a deadline.'))
    return note(task.parent_id ? t('Not scheduled: neither this task nor a task above it has a due date.') : t('Relative reminders fire once the task has a due date.'))
  }
  if (source.id !== task.id) {
    return note(kind === 'deadline' ? t('Counts from the deadline of “{title}”.', { title: source.title }) : t('Counts from the due date of “{title}”.', { title: source.title }))
  }
  if (kind === 'relative' && source.due && !source.due.time) return note(t('No due time: relative reminders count from {DEFAULT_REMINDER_TIME}.', { DEFAULT_REMINDER_TIME }))
  return null
}

/** The kinds the time editor sets. */
type TimeKind = 'relative' | 'absolute' | 'deadline'

/** The intervals the editor offers (repeating-reminders D3); another stored value is kept as its own choice. */
const REPEAT_CHOICES = [15, 30, 60, 120, 240]

/** "Every 15 minutes", "Every hour", "Every 2 hours". */
function repeatLabel(minutes: number): string {
  if (minutes === 60) return t('Every hour')
  return minutes % 60 === 0 ? t('Every {h} hours', { h: minutes / 60 }) : t('Every {m} minutes', { m: minutes })
}

function ReminderEditor({ task, initial, mode, onSave, onCancel }: {
  task: Task
  initial: Reminder | null
  mode?: TimeKind
  onSave: (input: ReminderInput) => void
  onCancel: () => void
}) {
  const [kind, setKind] = useState<TimeKind>((initial && !isLocationKind(initial.kind) ? initial.kind : undefined) ?? mode ?? 'relative')
  const startOffset = initial?.offset_minutes ?? -30
  const [amount, setAmount] = useState<number | null>(Math.abs(startOffset))
  const [valid, setValid] = useState(true)
  const [unit, setUnit] = useState<'1' | '60' | '1440'>(Math.abs(startOffset) % 1440 === 0 && startOffset !== 0 ? '1440' : Math.abs(startOffset) % 60 === 0 && startOffset !== 0 ? '60' : '1')
  const [direction, setDirection] = useState<'before' | 'after'>(startOffset > 0 ? 'after' : 'before')
  const [moment, setMoment] = useState(initial?.fire_at ? toLocalParts(initial.fire_at) : defaultMoment(task))
  const [repeat, setRepeat] = useState(initial?.repeat_minutes ?? 0)
  const repeatChoices = repeat && !REPEAT_CHOICES.includes(repeat) ? [...REPEAT_CHOICES, repeat].sort((a, b) => a - b) : REPEAT_CHOICES
  const [error, setError] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  // The amount takes focus when the offset fields appear.
  const relative = kind !== 'absolute'
  useEffect(() => { if (relative) form.current?.querySelector<HTMLInputElement>('[data-number-input] input')?.focus() }, [relative])

  const save = () => {
    if (kind !== 'absolute') {
      if (!valid || amount === null) return setError(t('Enter a whole number.'))
      const minutes = amount * Number(unit)
      onSave({ kind, offset_minutes: direction === 'before' ? -minutes : minutes, repeat_minutes: repeat || null })
    } else {
      const at = fromLocalParts(moment.date, moment.time)
      if (at === null) return setError(t('Pick a date and time.'))
      onSave({ kind: 'absolute', fire_at: at, repeat_minutes: repeat || null })
    }
  }

  return (
    <form
      ref={form}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => { e.preventDefault(); save() }}
      onKeyDown={(e) => { if (composing(e)) return; if (e.key === 'Escape') { e.stopPropagation(); onCancel() } }}
    >
      {initial && (
        <Select className="w-auto py-1" aria-label={t('Reminder kind')} value={kind} onChange={(e) => setKind(e.target.value as TimeKind)}>
          <option value="relative">{t('Relative')}</option>
          {(task.deadline || initial.kind === 'deadline') && <option value="deadline">{t('Before the deadline')}</option>}
          <option value="absolute">{t('At a time')}</option>
        </Select>
      )}
      {kind !== 'absolute' ? (
        <>
          <NumberInput label={t('Offset amount')} hideLabel min={0} max={99999} value={amount} onChange={setAmount} onValidityChange={setValid} />
          <Select className="w-auto py-1" aria-label={t('Offset unit')} value={unit} onChange={(e) => setUnit(e.target.value as '1' | '60' | '1440')}>
            <option value="1">{t('minutes')}</option>
            <option value="60">{t('hours')}</option>
            <option value="1440">{t('days')}</option>
          </Select>
          <Select className="w-auto py-1" aria-label={t('Before or after')} value={direction} onChange={(e) => setDirection(e.target.value as 'before' | 'after')}>
            <option value="before">{t('before')}</option>
            <option value="after">{t('after')}</option>
          </Select>
          {kind === 'deadline' && <span className="text-body text-muted">{t('the deadline')}</span>}
        </>
      ) : (
        <>
          {/* The same controls as the due field, in the user's formats (date-time-preferences D4). */}
          <DateField label={t('Reminder date')} hideLabel autoFocus className="min-w-44 flex-1" value={moment.date} onChange={(date) => date && setMoment((m) => ({ ...m, date }))} />
          <TimeField label={t('Reminder time')} hideLabel value={moment.time} onChange={(time) => time && setMoment((m) => ({ ...m, time }))} />
        </>
      )}
      {/* repeating-reminders D3: fires again at this interval until the task is completed. */}
      <Select className="w-auto py-1" aria-label={t('Repeat')} value={String(repeat)} onChange={(e) => setRepeat(Number(e.target.value))}>
        <option value="0">{t('Doesn’t repeat')}</option>
        {repeatChoices.map((m) => <option key={m} value={String(m)}>{repeatLabel(m)}</option>)}
      </Select>
      <Button variant="primary" size="sm" type="submit" className="px-2 py-1 text-meta">{t('Save')}</Button>
      <Button variant="ghost" size="sm" className="px-2 py-1 text-meta" onClick={onCancel}>{t('Cancel')}</Button>
      {error && <ErrorText className="w-full">{error}</ErrorText>}
    </form>
  )
}
