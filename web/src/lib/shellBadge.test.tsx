// @vitest-environment happy-dom
// The app icon badge in the iPhone app (OpenSpec change ios-app-icon-badge): the web app
// publishes the installed web app's counts with the widgets' data to a shell that lists
// `badge`, follows the per-device Count, clears on sign-out, and shows the Count setting there.
import 'fake-indexeddb/auto'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppBadgeSection } from '../app/AppBadge'
import { BADGE_KEY, badgeCounts, setBadgeMode, shellBadge } from './appBadge'
import { addDaysISO, logicalToday } from './dates'
import { db } from './db'
import { createTask, resetDeviceId } from './ops'
import { forgetShellData, type OpenTodoShell, type ShellWidgetData } from './shell'
import { startShellPublishers } from './shellPublish'
import type { Task } from './types'

const task = (id: string, extra: Partial<Task> = {}): Task => ({ id, title: `Task ${id}`, project_id: null, due: null, deadline: null, start: null, priority: 4, completed_at: null, deleted_at: null, ...extra }) as unknown as Task

function install(capabilities: string[]) {
  const published: ShellWidgetData[] = []
  window.opentodoShell = { bridge: 1, platform: 'ios', app: '1.9.0', capabilities, publishWidget: (json: string) => void published.push(JSON.parse(json)) } as OpenTodoShell
  return published
}

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.removeItem(BADGE_KEY)
})
afterEach(() => {
  delete window.opentodoShell
  localStorage.removeItem(BADGE_KEY)
})

describe('the counts the iPhone app sets its badge from', () => {
  const TODAY = '2026-11-01'
  const open = [
    task('late', { due: { date: '2026-10-30' } }),
    task('today', { due: { date: TODAY } }),
    task('deadline', { deadline: TODAY }),
    task('tomorrow', { due: { date: '2026-11-02' } }),
    task('theirs', { due: { date: TODAY }, assignee_id: 'other' }),
  ]

  it('Today: the installed web app\'s count for each of the next 7 days, numbers and dates only', () => {
    const badge = shellBadge(open, TODAY, 'me', 'today')
    expect(badge).toEqual({ counts: badgeCounts(open, TODAY, 7, 'me', 'today') })
    expect(Object.keys(badge.counts)).toHaveLength(7)
    expect(badge.counts[TODAY]).toBe(3)
    expect(badge.counts['2026-11-02']).toBe(4)
  })

  it('Earlier: Today\'s Earlier group only', () => {
    expect(shellBadge(open, TODAY, 'me', 'overdue').counts[TODAY]).toBe(1)
  })

  it('Off: no counts, which clears the badge', () => {
    expect(shellBadge(open, TODAY, 'me', 'off')).toEqual({ counts: {} })
  })
})

describe('publishing to the iPhone app', () => {
  it('a shell that lists badge gets the counts with the widgets\' data, and a change of Count republishes', async () => {
    const published = install(['widgets', 'badge'])
    const today = logicalToday()
    await createTask({ title: 'Late', due: { date: addDaysISO(today, -1) } })
    await createTask({ title: 'Now', due: { date: today } })
    await createTask({ title: 'Later', due: { date: addDaysISO(today, 3) } })
    const stop = startShellPublishers()
    try {
      await vi.waitFor(() => expect(published.at(-1)?.badge?.counts[today]).toBe(2), { timeout: 3000 })
      expect(published.at(-1)?.badge?.counts[addDaysISO(today, 3)]).toBe(3)
      setBadgeMode('overdue')
      await vi.waitFor(() => expect(published.at(-1)?.badge?.counts[today]).toBe(1), { timeout: 3000 })
      setBadgeMode('off')
      await vi.waitFor(() => expect(published.at(-1)?.badge).toEqual({ counts: {} }), { timeout: 3000 })
    } finally {
      stop()
    }
  })

  it('a shell without badge (Android, an older iPhone app) gets no badge key', async () => {
    const published = install(['widgets'])
    await createTask({ title: 'Now', due: { date: logicalToday() } })
    const stop = startShellPublishers()
    try {
      await vi.waitFor(() => expect(published.length).toBeGreaterThan(0), { timeout: 3000 })
      expect(published.every((p) => !('badge' in p))).toBe(true)
    } finally {
      stop()
    }
  })

  it('sign-out clears the badge, only where the shell sets one', () => {
    const published = install(['widgets', 'badge'])
    forgetShellData()
    expect(published.at(-1)?.badge).toEqual({ counts: {} })
    const older = install(['widgets'])
    forgetShellData()
    expect('badge' in (older.at(-1) ?? {})).toBe(false)
  })
})

describe('the Count setting in the iPhone app', () => {
  it('shows in a shell that lists badge, and not in one without', () => {
    install(['widgets', 'badge'])
    expect(renderToStaticMarkup(<AppBadgeSection />)).toContain('data-app-badge-mode')
    install(['widgets'])
    expect(renderToStaticMarkup(<AppBadgeSection />)).toBe('')
  })
})
