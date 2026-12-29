// @vitest-environment happy-dom
// A Detailed list on a phone shows the start of a task's notes under its title, as the
// desktop and native rows do; One line and a hidden Notes leave them out (#3523).
import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { useDatabase } from '../../lib/db'
import type { Task } from '../../lib/types'
import { render, waitFor } from '../../ui/test-utils'
import { PhoneTaskRow } from './PhoneTaskRow'

let n = 0
beforeEach(() => { useDatabase(`phone-row-notes-${Date.now()}-${n++}`) })

const task = { id: 't1', title: 'Paint the fence', description: 'Two **coats**, then dry', priority: 4, labels: [], position: 1, created_at: 1, completed_at: null, deleted_at: null } as unknown as Task

it('shows the notes on a Detailed row only', async () => {
  const notes = async (props: Record<string, unknown>) => {
    const r = await render(<ul><PhoneTaskRow task={task} selected={false} showProject onOpen={() => {}} onToggle={() => {}} {...props} /></ul>)
    await waitFor(() => !!r.container.querySelector('[data-phone-row]'), 'the row')
    const text = r.container.querySelector('[data-phone-notes]')?.textContent ?? null
    await r.unmount()
    return text
  }
  expect(await notes({ layout: 'detailed' })).toContain('Two coats, then dry')
  expect(await notes({ layout: 'line' })).toBeNull()
  expect(await notes({ layout: 'detailed', hidden: ['notes'] })).toBeNull()
})
