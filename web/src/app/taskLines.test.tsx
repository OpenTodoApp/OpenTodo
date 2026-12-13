// @vitest-environment happy-dom
// Task lines (live-task-lines): a paragraph that is only a link to a task shows the
// task's circle; ticking it completes the task; any other text makes it a plain line.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { isTaskLineNode } from '../lib/editorTaskLines'
import { mutate, resetDeviceId } from '../lib/ops'
import { schema } from '../lib/richtextEditor'
import { flush, render, waitFor } from '../ui/test-utils'
import { Markdown } from './Markdown'

let run = 0
beforeEach(() => { useDatabase(`task-lines-${run++}`); resetDeviceId() })
afterEach(() => { document.body.innerHTML = '' })

const ref = (href: string) => schema.nodes.ref.create({ href, label: 'Send agenda' })
const p = (...c: Parameters<typeof schema.nodes.paragraph.create>[1][]) => schema.nodes.paragraph.create(null, c.flat() as never)

describe('task lines', () => {
  it('a paragraph with only a task link is a task line', () => {
    expect(isTaskLineNode(p(ref('?task=t1')))).toBe(true)
    expect(isTaskLineNode(p(ref('?task=t1'), schema.text(' ')))).toBe(true)
    expect(isTaskLineNode(p(ref('?task=t1'), schema.text(' by Friday')))).toBe(false)
    expect(isTaskLineNode(p(ref('?note=n1')))).toBe(false)
    expect(isTaskLineNode(p(ref('?task=t1'), ref('?task=t2')))).toBe(false)
  })

  it('rendered Markdown shows the circle on a task line, and ticking it completes the task', async () => {
    await mutate('task', 't1', { title: 'Send agenda', completed_at: null, deleted_at: null, labels: [], position: 1, created_at: 1, priority: 4 })
    const { container } = await render(<div><Markdown source={'[Send agenda](?task=t1)\n\nCall [Send agenda](?task=t1) soon'} taskId={null} /></div>)
    await flush()
    await waitFor(() => container.querySelectorAll('[data-task-line-check]').length === 2, 'the circles')
    const paragraphs = [...container.querySelectorAll('p')]
    expect(paragraphs[0].classList.contains('task-line')).toBe(true)
    expect(paragraphs[1].classList.contains('task-line')).toBe(false)
    const circle = paragraphs[0].querySelector<HTMLButtonElement>('[data-task-line-check]')!
    await waitFor(() => circle.getAttribute('aria-label') === 'Complete Send agenda', 'named by the task')
    circle.click()
    await waitFor(async () => !!(await db.tasks.get('t1'))?.completed_at, 'completed')
    await waitFor(() => paragraphs[0].querySelector('[data-task-line-check]')?.getAttribute('aria-pressed') === 'true', 'the line reads done')
  })
})
