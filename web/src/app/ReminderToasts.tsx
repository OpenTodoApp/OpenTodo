import { Button, Icon, IconButton, Kbd, Menu, MenuItem, ToastRegion, useMediaQuery } from '../ui'
import { Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { lazy } from '../lib/lazy'
import { currentUserPrefsRow, getTask, touchReminders } from '../lib/localData'
import { reminderSoundOn } from '../lib/reminderSoundPref'
import { useReminderCardsShown } from '../lib/reminderCardsPref'
import { hlcSeed } from '../lib/hlc'
import { pushEnabledHere, swRegistration } from '../lib/push'
import { dismissReminder, snoozeReminder } from '../lib/reminders'
import { markShown, startReminderWatcher, type DueReminder, type Watcher } from '../lib/reminderWatcher'
import type { SnoozeChoice } from '../lib/reminderTime'
import { applyReminderAction } from '../lib/shellActions'
import { requestSync } from '../lib/sync'
import { openTaskInList } from './signals'
import { useDateTimeFormat } from './DateTimePrefsProvider'
import { t } from '../lib/i18n'
import { reminderBody, tinyText } from '../lib/reminderBody'

// Snooze until… (issue #3123) loads with its first use.
const SnoozeUntil = lazy(() => import('./SnoozeUntil'))

/**
 * In-app reminder notifications (OpenSpec change `reminders`). Mounted once by
 * the Shell. Shows a toast per due reminder with snooze and dismiss buttons. On a
 * touch screen or a narrow window (`reminder-card-compact`) it is one compact card:
 * the oldest reminder, one Snooze menu and Dismiss, the next one after an answer. When
 * the tab is hidden and notifications are allowed but this device has no push
 * subscription, shows a system notification instead (tagged per reminder, so a
 * push for the same reminder replaces rather than duplicates it). Also handles the
 * service worker's messages: a push that arrived while the app is focused, ops it
 * wrote from a notification action, Done on a notification, and "open this task".
 */
export function ReminderToasts() {
  const dt = useDateTimeFormat()
  const [due, setDue] = useState<DueReminder[]>([])
  const watcher = useRef<Watcher | null>(null)
  const notified = useRef(new Set<string>())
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
  // Reminders in the app (reminders-in-app-switch D1): off on this device, no card shows; push and system notifications still arrive.
  const cardsShown = useReminderCardsShown()

  useEffect(() => {
    const w = startReminderWatcher((list) => {
      setDue(list)
      for (const d of list) {
        if (d.reminder.fire_at !== null) void markShown(d.reminder.id, d.reminder.fire_at, 'app')
      }
      void notifyIfHidden(list, notified.current)
    })
    watcher.current = w
    const onVisible = () => {
      if (document.visibilityState === 'visible') w.poke()
    }
    document.addEventListener('visibilitychange', onVisible)
    const onMessage = (ev: MessageEvent) => void handleWorkerMessage(ev.data, w)
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => {
      w.stop()
      document.removeEventListener('visibilitychange', onVisible)
      navigator.serviceWorker?.removeEventListener('message', onMessage)
    }
  }, [])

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

  if (due.length === 0 || !cardsShown) return null

  const act = async (d: DueReminder, what: SnoozeChoice | number | 'dismiss' | 'done') => {
    answered.current = true
    setUntil(null)
    // Done (GitHub issue #2467): the app's own completion, as on a system notification
    // (reminder-done-action D1), so a repeating task moves to its next occurrence.
    if (what === 'done') await applyReminderAction(d.reminder.id, 'done')
    else if (what === 'dismiss') await dismissReminder(d.reminder.id)
    else await snoozeReminder(d.reminder.id, what)
    watcher.current?.poke()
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

/** Hidden tab, permission granted, no push on this device: show a local system notification once per firing. */
async function notifyIfHidden(list: DueReminder[], notified: Set<string>): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (await pushEnabledHere()) return // the push path covers this device
  const reg = await swRegistration(1000)
  const sound = reminderSoundOn(currentUserPrefsRow())
  for (const d of list) {
    const key = `${d.reminder.id}@${d.reminder.fire_at}`
    if (notified.has(key)) continue
    notified.add(key)
    const options: NotificationOptions = {
      // Shown as it fires, so the due's words are as of its firing (push-due-date D1); a habit names that firing's time.
      body: reminderBody(d.task, d.reminder.fire_at ?? Date.now()) ?? t('Reminder'), tag: `reminder:${d.reminder.id}`, icon: '/pwa-192.png',
      // reminder-sound D2: silent when the account turned Reminder sound off; an urgent reminder keeps its sound.
      silent: !sound && d.reminder.urgent !== true,
      data: { reminderId: d.reminder.id, taskId: d.task.id, fireAt: d.reminder.fire_at },
    }
    try {
      if (reg) await reg.showNotification(d.task.title || t('Reminder'), options)
      else new Notification(d.task.title || t('Reminder'), options)
    } catch {
      // Notifications can be blocked at any time; the toast is still there.
    }
  }
}

interface WorkerMessage {
  type?: string
  reminderId?: string
  reminderIds?: string[]
  ts?: number
  taskId?: string
}

async function handleWorkerMessage(data: WorkerMessage, w: Watcher): Promise<void> {
  switch (data?.type) {
    case 'reminders:push':
      // A push arrived while the app is focused: show it in-app (the watcher reads the store).
      requestSync(0)
      w.poke()
      return
    case 'reminders:changed': {
      // The service worker wrote reminder ops straight into IndexedDB. Re-put the rows so
      // live queries notice, keep our clock ahead of its timestamp, and upload them.
      if (typeof data.ts === 'number') hlcSeed(data.ts)
      await touchReminders(data.reminderIds ?? [])
      requestSync(0)
      w.poke()
      return
    }
    case 'reminders:done':
      // Done on a system notification (reminder-done-action D1): the app's own completion,
      // so a repeating task moves to its next occurrence.
      if (!data.reminderId) return
      await applyReminderAction(data.reminderId, 'done')
      requestSync(0)
      return
    case 'reminders:open': {
      if (!data.taskId) return
      const task = await getTask(data.taskId)
      if (task) openTaskInList(task)
      return
    }
  }
}

/**
 * Where the reminder is the compact card (reminder-card-compact): a touch screen, whose
 * 44 px buttons do not fit one row, and a window under 640 px, where the card spans the page.
 */
export const COMPACT_REMINDER_QUERY = '(pointer: coarse), (max-width: 39.99rem)'

/** Where a reminder is the line at the foot of the column (calm-precise-desktop D2): from 768 px with a fine pointer. */
export const REMINDER_LINE_QUERY = '(min-width: 48rem) and (pointer: fine)'

/** Whether a newly arrived reminder must leave focus where it is. */
export function keepFocus(active: Pick<HTMLElement, 'tagName' | 'isContentEditable' | 'closest'> | null): boolean {
  if (!active || active.tagName === 'BODY') return false
  if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable) return true
  return active.closest('[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]') !== null
}
