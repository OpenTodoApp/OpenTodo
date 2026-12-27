// @vitest-environment happy-dom
// Settings → Appearance → Layout → Task details → Fields (OpenSpec change task-fields,
// appearance-preferences "Task fields preference"): a mode per field, moves with
// Alt+arrows and the menu, Reset once chosen, and the layout written through an op.
import 'fake-indexeddb/auto'
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../lib/db'
import { resetDeviceId } from '../lib/ops'
import { defaultLayout, type FieldLayout, taskFieldsOf } from '../lib/taskFields'
import { click, key, render, waitFor } from '../ui/test-utils'
import { TaskFieldsBlock, TaskFieldsView } from './TaskFieldsSettings'

let n = 0
beforeEach(() => {
  useDatabase(`taskfields-${Date.now()}-${n++}`)
  resetDeviceId()
})

function Harness({ initial, seen }: { initial: FieldLayout; seen: FieldLayout[] }) {
  const [l, setL] = useState(initial)
  return <TaskFieldsView layout={l} onChange={(x) => { seen.push(x); setL({ ...x, chosen: true }) }} onReset={() => setL(defaultLayout())} />
}
const rows = (c: HTMLElement) => [...c.querySelectorAll('[data-task-field]')].map((r) => r.getAttribute('data-task-field'))
const radio = (c: HTMLElement, field: string, name: string) =>
  [...c.querySelectorAll<HTMLElement>(`[data-task-field="${field}"] [role="radio"]`)].find((r) => r.textContent === name)!

describe('Fields', () => {
  it('lists every field in the default order with Do, Reminder and Project always, and no Reset', async () => {
    const seen: FieldLayout[] = []
    const r = await render(<Harness initial={defaultLayout()} seen={seen} />)
    expect(rows(r.container)).toEqual(defaultLayout().order)
    expect(radio(r.container, 'do', 'Always').getAttribute('aria-checked')).toBe('true')
    expect(radio(r.container, 'deadline', 'If set').getAttribute('aria-checked')).toBe('true')
    expect(r.container.querySelector('[data-task-fields-reset]')).toBeNull()
    await r.unmount()
  })

  it('a mode is one choice; Alt+Up moves the field and announces it', async () => {
    const seen: FieldLayout[] = []
    const r = await render(<Harness initial={defaultLayout()} seen={seen} />)
    await click(radio(r.container, 'energy', 'Hidden'))
    expect(seen.at(-1)!.mode.energy).toBe('hidden')
    const handle = r.container.querySelector<HTMLElement>('[data-task-field="deadline"] [data-field-handle]')!
    await key(handle, 'ArrowUp', { altKey: true })
    expect(rows(r.container).slice(0, 4)).toEqual(['do', 'sector', 'deadline', 'start'])
    expect(r.container.querySelector('[role="status"]')!.textContent).toContain('position 3 of 16')
    expect(r.container.querySelector('[data-task-fields-reset]')).not.toBeNull()
    await r.unmount()
  })

  it('writes the layout to the preferences row and Reset clears it', async () => {
    const r = await render(<TaskFieldsBlock />)
    await click(radio(r.container, 'start', 'Always'))
    await waitFor(async () => ((await db.userPrefs.toArray()) as { task_fields?: string }[]).some((p) => taskFieldsOf(p).mode.start === 'always'), 'the stored layout')
    await waitFor(() => !!r.container.querySelector('[data-task-fields-reset]'), 'Reset')
    await click(r.container.querySelector<HTMLElement>('[data-task-fields-reset]')!)
    await waitFor(async () => ((await db.userPrefs.toArray()) as { task_fields?: string }[]).every((p) => !p.task_fields), 'cleared')
    await r.unmount()
  })
})
