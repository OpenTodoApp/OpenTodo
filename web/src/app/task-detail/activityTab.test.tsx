// @vitest-environment happy-dom
// Activity (task-detail-redesign 7.1): grouped runs, actors never merged, pending
// runs, compact comment lines, and from local storage in the task timeline
// (task-panel-timeline 2.1): the creation first, the completion, offline.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { groupRuns } from '../../lib/activityRuns'
import { createComment } from '../../lib/comments'
import { db, useDatabase } from '../../lib/db'
import { createTask, resetDeviceId, updateTask } from '../../lib/ops'
import { setCurrentUserId } from '../../lib/sharing'
import type { ActivityEvent, ActivityKind } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { RunItem, type RunProps } from './ActivityTab'
import type { ActivityRun } from '../../lib/activityRuns'
import { commentInHash, TaskTimeline } from './TaskTimeline'

const MIN = 60_000
const NOW = new Date(2026, 9, 14, 12).getTime()
let n = 0
const ev = (kind: ActivityKind, actor: string, ts: number, changes: { field: string; from?: unknown; to?: unknown }[] = [], entityId = 't1'): ActivityEvent =>
  ({ id: `e${++n}`, kind, actor, entity: kind.startsWith('comment') ? 'comment' : 'task', entityId, taskId: 't1', ts, opIds: [`op${n}`], changes: changes.map((c) => ({ from: null, to: null, ...c })) })

type Props = RunProps & { runs: ActivityRun[] }
function props(events: ActivityEvent[], over: Partial<Props> = {}, pending?: Set<string>): Props {
  const names: Record<string, string> = { me: 'You', alice: 'Alice', bob: 'Bob' }
  return { runs: groupRuns(events, { pending }), name: (id) => names[id] ?? 'Someone', project: (id) => (id ? 'Work' : 'Inbox'), onOpenComment: vi.fn(), now: NOW, ...over }
}
/** The runs as the timeline draws them. */
function ActivityView({ runs, ...p }: Props) {
  return <ol>{runs.map((r) => <li key={r.id}><RunItem run={r} {...p} /></li>)}</ol>
}

describe('activity runs', () => {
  it('folds a burst of edits into one run that expands to its events', async () => {
    const v = await render(<ActivityView {...props([
      ev('edited', 'me', NOW - 1 * MIN, [{ field: 'priority', from: 4, to: 1 }]),
      ev('rescheduled', 'me', NOW - 2 * MIN, [{ field: 'due', to: { date: '2026-10-20' } }]),
      ev('edited', 'me', NOW - 3 * MIN, [{ field: 'title', from: 'a', to: 'b' }]),
    ])} />)
    const runs = v.container.querySelectorAll('[data-run]')
    expect(runs).toHaveLength(1)
    const toggle = runs[0].querySelector('button[aria-expanded]')!
    expect(toggle.textContent).toBe('You renamed the task and changed the due date and priority')
    expect(v.container.querySelectorAll('[data-event]')).toHaveLength(0)
    await click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(v.container.querySelectorAll('[data-event]')).toHaveLength(3)
    await v.unmount()
  })

  it('does not merge different actors', async () => {
    const v = await render(<ActivityView {...props([
      ev('edited', 'bob', NOW - 1 * MIN, [{ field: 'priority', from: 4, to: 1 }]),
      ev('rescheduled', 'alice', NOW - 2 * MIN, [{ field: 'due', to: { date: '2026-10-20' } }]),
    ])} />)
    const runs = [...v.container.querySelectorAll('[data-run]')].map((r) => r.textContent)
    expect(runs).toHaveLength(2)
    expect(runs[0]).toContain('Bob')
    expect(runs[1]).toContain('Alice')
    await v.unmount()
  })

  it('marks a run pending when one of its events is unsent', async () => {
    const a = ev('edited', 'me', NOW - 1 * MIN, [{ field: 'priority' }])
    const b = ev('rescheduled', 'me', NOW - 2 * MIN)
    const v = await render(<ActivityView {...props([a, b], {}, new Set(b.opIds))} />)
    expect(v.container.querySelector('[data-run]')!.textContent).toContain('pending')
    await v.unmount()
  })

  it('shows a comment event as one compact line that opens the comment', async () => {
    const p = props([ev('commented', 'bob', NOW - 60 * MIN, [], 'c9')])
    const v = await render(<ActivityView {...p} />)
    const line = v.container.querySelector('[data-run="comment"]')!
    expect(line.textContent).toContain('Bob commented')
    expect(line.textContent).toContain('1 h ago')
    await click(line.querySelector('button')!)
    expect(p.onOpenComment).toHaveBeenCalledWith('c9')
    await v.unmount()
  })
})

describe('the timeline from local storage', () => {
  let k = 0
  beforeEach(async () => {
    localStorage.clear()
    useDatabase(`acttab-${Date.now()}-${k++}`)
    resetDeviceId()
    await setCurrentUserId('me')
  })
  afterEach(() => { vi.unstubAllGlobals() })
  const items = (c: ParentNode) => [...c.querySelectorAll('[data-timeline] ol[aria-label="Activity"] > li')]

  it('starts with the creation and ends with the completion', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    const id = await createTask({ title: 'Pay rent' })
    const r = await render(<TaskTimeline task={(await db.tasks.get(id))!} userId="me" readOnly={false} />)
    await waitFor(() => items(r.container).length === 1, 'the creation')
    expect(items(r.container)[0].textContent).toContain('You created the task')
    expect(r.container.querySelector('[data-activity-times]')).toBeNull()
    await r.unmount()
    vi.setSystemTime(NOW + 10 * MIN)
    await updateTask(id, { completed_at: NOW + 10 * MIN })
    vi.useRealTimers()
    const done = await render(<TaskTimeline task={(await db.tasks.get(id))!} userId="me" readOnly={false} />)
    await waitFor(() => items(done.container).some((li) => /complete/i.test(li.textContent ?? '')), 'the completion')
    expect(items(done.container).at(-1)!.textContent).toContain('completed')
    await done.unmount()
  })

  it('opens at the comment a link names with #comment-<id> (#2928)', async () => {
    const id = await createTask({ title: 'Milk' })
    await createComment({ taskId: id, body: 'first' })
    const commentId = await createComment({ taskId: id, body: 'second' })
    window.location.hash = `#comment-${commentId}`
    const task = (await db.tasks.get(id))!
    const v = await render(<TaskTimeline task={task} userId="me" readOnly={false} />)
    await waitFor(() => document.activeElement?.id === `comment-${commentId}`, 'focus on the linked comment')
    window.location.hash = ''
    await v.unmount()
  })

  it('reads only #comment-<id> as a comment link', () => {
    expect(commentInHash('#comment-c1')).toBe('c1')
    expect(commentInHash('#comments')).toBeNull()
    expect(commentInHash('')).toBeNull()
  })

  it('renders offline from the device, with unsent changes pending and no server paging', async () => {
    vi.stubGlobal('navigator', { ...navigator, onLine: false })
    const id = await createTask({ title: 'Milk' })
    await updateTask(id, { priority: 1 })
    await createComment({ taskId: id, body: 'hi' })
    const task = (await db.tasks.get(id))!
    const v = await render(<TaskTimeline task={task} userId="me" readOnly={false} />)
    await waitFor(() => items(v.container).length >= 2, 'the entries')
    const runs = [...v.container.querySelectorAll('[data-run]')]
    // The comment is its thread, not a "commented" line; creation and the quick priority edit fold into one event.
    expect(runs.map((r) => r.getAttribute('data-run'))).toEqual(['changes'])
    expect(runs[0].textContent).toContain('You created the task')
    expect(runs[0].textContent).toContain('pending')
    expect(v.container.querySelector('[data-thread]')).not.toBeNull()
    expect(v.container.textContent).not.toContain('Show older')
    await v.unmount()
  })
})
