import { Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, Icon, IconButton, Kbd, Menu, MenuItem, ToastRegion, useMediaQuery } from '../ui'
import { lazy } from '../lib/lazy'
import { dismissReminder, snoozeReminder } from '../lib/reminders'
import type { DueReminder } from '../lib/reminderWatcher'
import type { SnoozeChoice } from '../lib/reminderTime'
import { applyReminderAction } from '../lib/shellActions'
import { openTaskInList } from './signals'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { tinyText } from '../lib/reminderBody'
import { COMPACT_REMINDER_QUERY, REMINDER_LINE_QUERY, keepFocus } from './ReminderToasts'

const SnoozeUntil = lazy(() => import('./SnoozeUntil'))

export default function ReminderCards({ due, refresh }: { due: DueReminder[]; refresh: () => void }) {
  const dt = useDateTimeFormat()
  const region = useRef<HTMLDivElement>(null)
  const seenCount = useRef(0)
  /** Where focus was when a reminder took it, to give it back after the last answer. */
  const returnTo = useRef<HTMLElement | null>(null)
  /** An answer was given from a card: the focus it held goes to the next card, or back. */
  const answered = useRef(false)
  const compact = useMediaQuery(COMPACT_REMINDER_QUERY)
  // From 768 px with a fine pointer the reminder is a line at the foot of the column (calm-precise-desktop D2).
  const lineUi = useMediaQuery(REMINDER_LINE_QUERY)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => { setSlot(lineUi ? document.querySelector<HTMLElement>('[data-reminder-slot]') : null) }, [lineUi])
  /** The reminder whose Snooze until… fields are open. */
  const [until, setUntil] = useState<string | null>(null)

  // Move focus to a newly arrived reminder, unless the user is typing somewhere
  // or working in an open dialog, menu or popover (the toast is still announced).
  // After an answer the focus the card held goes to the next card, else back where it was.
  useEffect(() => {
    const active = document.activeElement as HTMLElement | null
    const first = region.current?.querySelector<HTMLElement>('[data-reminder-first]')
    // Focus is nowhere, or in a card (also one that just left).
    const free = !active || active === document.body || !!region.current?.contains(active)
    if (due.length > seenCount.current && !keepFocus(active)) {
      if (!free) returnTo.current = active
      first?.focus()
    } else if (answered.current && free) (first ?? returnTo.current)?.focus()
    answered.current = false
    seenCount.current = due.length
  }, [due])

  if (due.length === 0) return null

  const act = async (d: DueReminder, what: SnoozeChoice | number | 'dismiss' | 'done') => {
    answered.current = true
    setUntil(null)
    // Done (GitHub issue #2467): the app's own completion, as on a system notification
    // (reminder-done-action D1), so a repeating task moves to its next occurrence.
    if (what === 'done') await applyReminderAction(d.reminder.id, 'done')
    else if (what === 'dismiss') await dismissReminder(d.reminder.id)
    else await snoozeReminder(d.reminder.id, what)
    refresh()
  }
  if (slot) return createPortal(<ReminderLine d={due[0]} more={due.length - 1} until={until === due[0].reminder.id} onUntil={(open) => setUntil(open ? due[0].reminder.id : null)} act={act} regionRef={region} />, slot)
  const shown = due.slice(0, compact ? 1 : 4)
  const more = due.length - shown.length
  const choices: [SnoozeChoice, string][] = [['10m', t('Snooze 10 min')], ['1h', t('1 hour')], ['tomorrow', t('Tomorrow 09:00')]]
  const moreText = t('{n, plural, one {+# more reminder} other {+# more reminders}}', { n: more })

  return (
    <ToastRegion live="assertive" regionRef={region}>
      {shown.map((d, i) => (
        <div
          key={d.reminder.id}
          role="alertdialog"
          aria-label={t('Reminder: {title}', { title: d.task.title || t('Untitled') })}
          className="pointer-events-auto rounded-control border border-warning bg-surface p-3 shadow-2"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation()
              void act(d, 'dismiss')
            }
          }}
        >
          <div className="flex items-start gap-2">
            <span className="pt-0.5 text-muted pointer-coarse:pt-1.5"><Icon name="alarm-clock" /></span>
            <button type="button" className="min-w-0 flex-1 text-start" onClick={() => openTaskInList(d.task)}>
              <p className={`${compact ? 'truncate' : 'line-clamp-2'} user-text text-body font-medium`}>{d.task.title || t('Untitled')}</p>
              <p className={`text-meta text-muted ${compact ? 'truncate' : ''}`}>{tinyText(d.task) ?? t('Reminder · {instant}', { instant: dt.formatInstant(d.reminder.fire_at as number, 'datetime') })}</p>
            </button>
          </div>
          {until === d.reminder.id ? (
            <Suspense fallback={null}>
              <SnoozeUntil onSnooze={(at) => void act(d, at)} onCancel={() => setUntil(null)} />
            </Suspense>
          ) : compact ? (
            <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
              <p className="min-w-0 flex-1 truncate text-meta text-muted">{more > 0 && moreText}</p>
              {/* Done first, as on a system notification; a new reminder's focus stays on harmless Snooze. */}
              <Button size="sm" icon="check" data-reminder-done onClick={() => void act(d, 'done')}>{t('Done')}</Button>
              <Menu kind="menu" label={t('Snooze')} namedByContent trigger={t('Snooze')} triggerClassName="ui-btn ui-btn--secondary ui-btn--sm" triggerProps={{ 'data-reminder-first': '' }}>
                {choices.map(([choice, label]) => <MenuItem key={choice} label={label} onSelect={() => void act(d, choice)} />)}
                <MenuItem label={t('Until…')} data-snooze-until-open onSelect={() => setUntil(d.reminder.id)} />
              </Menu>
              <Button variant="primary" size="sm" onClick={() => void act(d, 'dismiss')}>{t('Dismiss')}</Button>
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap gap-1">
              <Button size="sm" icon="check" className="px-2 py-0.5 text-meta" data-reminder-done onClick={() => void act(d, 'done')}>{t('Done')}</Button>
              {choices.map(([choice, label], c) => (
                <Button key={choice} size="sm" className="px-2 py-0.5 text-meta" data-reminder-first={i + c === 0 ? '' : undefined} onClick={() => void act(d, choice)}>{label}</Button>
              ))}
              <Button size="sm" className="px-2 py-0.5 text-meta" data-snooze-until-open onClick={() => setUntil(d.reminder.id)}>{t('Until…')}</Button>
              <div className="flex-1" />
              <Button variant="primary" size="sm" className="px-2 py-0.5 text-meta" onClick={() => void act(d, 'dismiss')}>{t('Dismiss')}</Button>
            </div>
          )}
        </div>
      ))}
      {!compact && more > 0 && <p className="pointer-events-auto text-end text-meta text-muted">{moreText}</p>}
    </ToastRegion>
  )
}

/**
 * The reminder line (calm-precise-desktop D2, app-shell "Notices are toasts"): one line at
 * the foot of the column with the oldest reminder, Done and 1 hour with their keys (`D`, `H`
 * while focus is in the line, which a new reminder takes), the other snoozes in a menu and
 * Dismiss; the next reminder after an answer, the line saying how many wait.
 */
function ReminderLine({ d, more, until, onUntil, act, regionRef }: {
  d: DueReminder; more: number; until: boolean; onUntil: (open: boolean) => void
  act: (d: DueReminder, what: SnoozeChoice | number | 'dismiss' | 'done') => Promise<void>
  regionRef: React.RefObject<HTMLDivElement | null>
}) {
  const dt = useDateTimeFormat()
  const title = d.task.title || t('Untitled')
  return (
    <div ref={regionRef} role="region" aria-live="assertive" data-reminder-line>
      <div role="alertdialog" aria-label={t('Reminder: {title}', { title })}
        className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-soft bg-accent-soft py-1 pe-3 ps-page-gutter text-meta"
        onKeyDown={(e) => {
          if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
          if (e.key === 'Escape') { e.stopPropagation(); void act(d, 'dismiss') }
          else if (e.key === 'd' || e.key === 'D') { e.preventDefault(); e.stopPropagation(); void act(d, 'done') }
          else if (e.key === 'h' || e.key === 'H') { e.preventDefault(); e.stopPropagation(); void act(d, '1h') }
        }}>
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-accent" />
        <button type="button" className="min-w-0 flex-1 truncate text-start" onClick={() => openTaskInList(d.task)}>
          <span className="user-text font-semibold text-strong">{title}</span>
          <span className="text-muted"> · {tinyText(d.task) ?? t('Reminder · {instant}', { instant: dt.formatInstant(d.reminder.fire_at as number, 'datetime') })}</span>
          {more > 0 && <span className="text-faint"> · {t('{n, plural, one {+# more reminder} other {+# more reminders}}', { n: more })}</span>}
        </button>
        {until ? (
          <Suspense fallback={null}><SnoozeUntil onSnooze={(at) => void act(d, at)} onCancel={() => onUntil(false)} /></Suspense>
        ) : <>
          <Button size="sm" variant="ghost" data-reminder-done aria-keyshortcuts="D" onClick={() => void act(d, 'done')}>{t('Done')}<Kbd k="D" only /></Button>
          <Button size="sm" variant="ghost" data-reminder-first aria-keyshortcuts="H" onClick={() => void act(d, '1h')}>{t('1 hour')}<Kbd k="H" only /></Button>
          <Menu kind="menu" label={t('Snooze')} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon">
            <MenuItem label={t('Snooze 10 min')} onSelect={() => void act(d, '10m')} />
            <MenuItem label={t('Tomorrow 09:00')} onSelect={() => void act(d, 'tomorrow')} />
            <MenuItem label={t('Until…')} data-snooze-until-open onSelect={() => onUntil(true)} />
          </Menu>
          <IconButton icon="x" label={t('Dismiss')} size="sm" onClick={() => void act(d, 'dismiss')} />
        </>}
      </div>
    </div>
  )
}
