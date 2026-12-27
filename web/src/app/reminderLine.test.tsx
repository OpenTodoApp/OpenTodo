// @vitest-environment happy-dom
// The reminder line (calm-precise-desktop D2, app-shell "Notices are toasts"): from 768 px
// with a fine pointer a fired reminder is one line at the foot of the column, not a toast:
// the oldest reminder with a count of the rest, Done and 1 hour with their keys.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { createTask, resetDeviceId } from '../lib/ops'
import { addReminder } from '../lib/reminders'
import { render, waitFor } from '../ui/test-utils'
import { REMINDER_LINE_QUERY, ReminderToasts } from './ReminderToasts'

const originalMatchMedia = window.matchMedia
let n = 0
beforeEach(() => {
  useDatabase(`remline-${Date.now()}-${n++}`); resetDeviceId()
  window.matchMedia = ((q: string) => ({ matches: q === REMINDER_LINE_QUERY, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia
})
afterEach(() => { window.matchMedia = originalMatchMedia; document.querySelector('[data-reminder-slot]')?.remove() })

describe('the reminder line', () => {
  it('shows the oldest reminder at the foot of the column; H snoozes it an hour, D completes the next', async () => {
    const slot = document.body.appendChild(document.createElement('div'))
    slot.setAttribute('data-reminder-slot', '')
    const ids: string[] = []
    const tasks: string[] = []
    for (const [title, ago] of [['Renew passport', 120_000], ['Call the plumber', 60_000]] as const) {
      const task = await createTask({ title, due: null })
      tasks.push(task)
      ids.push(await addReminder(task, { kind: 'absolute', fire_at: Date.now() - ago }))
    }
    const r = await render(<ReminderToasts />)
    const line = () => slot.querySelector<HTMLElement>('[role="alertdialog"]')
    await waitFor(() => line() !== null, 'the line')
    expect(line()!.getAttribute('aria-label')).toBe('Reminder: Renew passport')
    expect(line()!.textContent).toContain('+1 more reminder')
    expect(document.querySelector('[data-toast-region]')).toBeNull()

    const before = Date.now()
    line()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }))
    await waitFor(async () => ((await db.reminders.get(ids[0]))?.fire_at ?? 0) >= before + 3_600_000, 'snoozed by an hour')
    await waitFor(() => line()?.getAttribute('aria-label') === 'Reminder: Call the plumber', 'the next reminder')
    expect(line()!.textContent).not.toContain('more reminder')

    line()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }))
    await waitFor(async () => !!(await db.tasks.get(tasks[1]))?.completed_at, 'done')
    await waitFor(() => line() === null, 'no line left')
    await r.unmount()
  })
})
