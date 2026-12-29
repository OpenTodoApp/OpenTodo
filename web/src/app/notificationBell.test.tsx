// @vitest-environment happy-dom
// The bell renders the unblocked kind (OpenSpec change task-dependencies, task 6.3),
// and marks unread notifications quietly (quiet-sidebar 2.2, app-shell "Notification
// bell marker"): a dot for one, a small accent count above one, never red.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { useNotificationsRead } from '../lib/localData'
import { click, mockFetch, render, waitFor } from '../ui/test-utils'
import { NotificationBell } from './NotificationBell'

let n = 0
beforeEach(() => { useDatabase(`bell-${Date.now()}-${n++}`) })

describe('NotificationBell', () => {
  it('words an unblocked notification with the blocker and the task', async () => {
    await db.notifications.put({
      id: 'n1', kind: 'unblocked', createdAt: 1_760_000_000_000, readAt: null,
      payload: { assigneeId: 'bob', actorId: 'alice', actorName: 'Alice', taskId: 't2', taskTitle: 'Book flights', projectId: 'p', projectName: 'Trip', blockerId: 't1', blockerTitle: 'Confirm dates', at: 1 },
    })
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(document.querySelector('[data-notifications]')!)
    await waitFor(() => !!document.querySelector('[data-kind="unblocked"]'))
    expect(document.querySelector('[data-kind="unblocked"]')!.textContent).toBe('Alice completed Confirm dates: Book flights is ready to start')
    await r.unmount()
  })

  it('words a routine\'s failed run with its count of the day (routines-editor "Failure in the bell")', async () => {
    await db.notifications.put({ id: 'f1', kind: 'routine_failed', createdAt: 1_760_000_000_000, readAt: null,
      payload: { ruleId: 'r1', ruleName: 'Weekly digest', runId: 'x2', step: 3, day: '2026-11-01', count: 2, at: 1 } })
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(document.querySelector('[data-notifications]')!)
    await waitFor(() => !!document.querySelector('[data-kind="routine_failed"]'))
    expect(document.querySelector('[data-kind="routine_failed"]')!.textContent).toBe('Weekly digest failed (2 times today)')
    await r.unmount()
  })

  it('words a mention in a task\'s notes (editor-everywhere D7) apart from a comment mention', async () => {
    const base = { recipientId: 'bob', actorId: 'alice', actorName: 'Alice', commentId: '', taskId: 't1', taskTitle: 'Book flights', excerpt: '', at: 1 }
    await db.notifications.put({ id: 'm1', kind: 'mentioned', createdAt: 1_760_000_000_000, readAt: null, payload: { ...base, source: 'note' } } as never)
    await db.notifications.put({ id: 'm2', kind: 'mentioned', createdAt: 1_760_000_000_001, readAt: null, payload: { ...base, commentId: 'c1' } } as never)
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(document.querySelector('[data-notifications]')!)
    await waitFor(() => !!document.querySelector('[data-mention-source="note"]'))
    expect(document.querySelector('[data-mention-source="note"]')!.textContent).toBe('Alice mentioned you in the notes of Book flights')
    expect(document.body.textContent).toContain('Alice mentioned you on Book flights')
    await r.unmount()
  })

  it('names the group a mention came through (group-mentions D3)', async () => {
    const base = { recipientId: 'bob', actorId: 'alice', actorName: 'Alice', commentId: 'c1', taskId: 't1', taskTitle: 'Paint the fence', excerpt: '', at: 1, groupId: 'g1', groupName: 'Adults' }
    await db.notifications.put({ id: 'g1', kind: 'mentioned', createdAt: 1_760_000_000_000, readAt: null, payload: base } as never)
    await db.notifications.put({ id: 'g2', kind: 'mentioned', createdAt: 1_760_000_000_001, readAt: null, payload: { ...base, commentId: '', source: 'note' } } as never)
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(document.querySelector('[data-notifications]')!)
    await waitFor(() => !!document.querySelector('[data-mention-source="note"]'))
    expect(document.querySelector('[data-mention-source="note"]')!.textContent).toBe('Alice mentioned Adults in the notes of Paint the fence')
    expect(document.body.textContent).toContain('Alice mentioned Adults on Paint the fence')
    await r.unmount()
  })

  it('words a shared list\'s changes with who and how many tasks (shared-list-alerts D4)', async () => {
    const base = { projectId: 'p', projectName: 'Groceries', at: 1 }
    await db.notifications.put({ id: 'l1', kind: 'list_changed', createdAt: 1_760_000_000_000, readAt: null,
      payload: { ...base, actorIds: ['ben', 'carla'], actorNames: ['Ben', 'Carla'], taskIds: ['t1', 't2', 't3'], count: 3 } })
    await db.notifications.put({ id: 'l2', kind: 'list_changed', createdAt: 1_760_000_000_001, readAt: null,
      payload: { ...base, projectName: 'Chores', actorIds: ['ben'], actorNames: ['Ben'], taskIds: ['t9'], count: 1 } })
    await db.notifications.put({ id: 'l3', kind: 'list_changed', createdAt: 1_760_000_000_002, readAt: null,
      payload: { ...base, projectName: 'Trip', actorIds: ['a', 'b', 'c'], actorNames: ['Ana', 'Ben', 'Carla'], taskIds: ['x', 'y'], count: 2 } })
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(document.querySelector('[data-notifications]')!)
    await waitFor(() => document.querySelectorAll('[data-kind="list_changed"]').length === 3)
    const texts = [...document.querySelectorAll('[data-kind="list_changed"]')].map((e) => e.textContent)
    expect(texts).toEqual(['Ana and 2 others changed 2 tasks in Trip', 'Ben changed a task in Chores', 'Ben and Carla changed 3 tasks in Groceries'])
    await r.unmount()
  })

  const put = (id: string, readAt: number | null = null, taskId = id) => db.notifications.put({
    id, kind: 'assigned', createdAt: 1_760_000_000_000 + id.length, readAt,
    payload: { assigneeId: 'bob', actorId: 'alice', actorName: 'Alice', taskId, taskTitle: `Task ${id}`, projectId: null, projectName: '', at: 1 },
  } as never)
  const bell = () => document.querySelector<HTMLButtonElement>('[data-notifications]')!

  it('Mark all as read clears every notice but an invitation waiting for its answer (#2470)', async () => {
    const confirmed: string[] = []
    mockFetch((method, path) => { if (method === 'POST') confirmed.push(path); return {} })
    for (const id of ['a', 'bb', 'ccc']) await put(id)
    await db.notifications.put({ id: 'inv', kind: 'member_invitation', createdAt: 1_760_000_000_100, readAt: null,
      payload: { invitationId: 'i1', actorId: 'alice', actorName: 'Alice', targetKind: 'project', targetName: 'Trip', at: 1 } } as never)
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    await click(bell())
    await waitFor(() => !!document.querySelector('[data-mark-all-read]'), 'Mark all as read')
    await click(document.querySelector('[data-mark-all-read]')!)
    await waitFor(async () => (await db.notifications.filter((n) => n.readAt === null).toArray()).map((n) => n.id).join() === 'inv', 'only the invitation left')
    await waitFor(() => !document.querySelector('[data-mark-all-read]'), 'the button gone')
    await waitFor(() => confirmed.length === 3, 'each read confirmed with the server')
    await r.unmount()
  })

  it('One notification: an accent dot, no number, "Notifications, 1 unread"', async () => {
    await put('n1')
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-unread]'))
    const mark = bell().querySelector('[data-unread]')!
    expect(mark.getAttribute('data-unread')).toBe('1')
    expect(mark.hasAttribute('data-dot')).toBe(true)
    expect(mark.className).toContain('bg-accent')
    expect(mark.textContent).toBe('')
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 1 unread')
    await r.unmount()
  })

  it('Several notifications: still one accent dot, never a filled count; the name says 3, then 2 after reading one', async () => {
    await put('n1'); await put('n22'); await put('n333')
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-notifications]'), 'the bell')
    await waitFor(() => bell().querySelector('[data-unread]')?.getAttribute('data-unread') === '3', 'three unread')
    const mark = bell().querySelector('[data-unread]')!
    expect(mark.hasAttribute('data-dot')).toBe(true)
    expect(mark.textContent).toBe('')
    expect(mark.className).toContain('bg-accent')
    expect(mark.className).not.toContain('danger')
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 3 unread')
    await db.notifications.update('n1', { readAt: Date.now() })
    await waitFor(() => bell().getAttribute('aria-label') === 'Notifications, 2 unread', 'two unread')
    expect(bell().querySelector('[data-unread]')!.textContent).toBe('')
    await r.unmount()
  })

  it('no notification on this device: no bell (bell-when-needed D1), and it appears with the first one', async () => {
    // A second reader of the same cache says when the live query has answered.
    function Read() { return useNotificationsRead(50) ? <i data-read /> : null }
    const r = await render(<><NotificationBell /><Read /></>)
    await waitFor(() => !!document.querySelector('[data-read]'), 'the cache read')
    expect(document.querySelector('[data-notifications]')).toBeNull()
    await put('n1')
    await waitFor(() => bell()?.getAttribute('aria-label') === 'Notifications, 1 unread', 'the bell with one unread')
    await r.unmount()
  })

  it('no unread notification: no mark', async () => {
    await put('n1', 5)
    const r = await render(<NotificationBell />)
    await waitFor(() => !!document.querySelector('[data-notifications]'), 'the bell')
    // The read notification is listed: the live query has delivered.
    await click(bell())
    await waitFor(() => !!document.body.textContent?.includes('Task n1'), 'the read notification')
    expect(bell().querySelector('[data-unread]')).toBeNull()
    expect(bell().getAttribute('aria-label')).toBe('Notifications')
    await r.unmount()
  })
})
