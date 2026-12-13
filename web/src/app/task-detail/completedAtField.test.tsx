// @vitest-environment happy-dom
// OpenSpec change completed-at-edit: the day and time of a completed task's completion,
// committed on leaving a field or Enter, refused in the future, discarded with Escape.
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Task } from '../../lib/types'
import { completedAtUndoable } from '../../lib/completedAtUndo'
import { key, render, type } from '../../ui/test-utils'
import { CompletedAtField, completedInstant, completedParts } from './CompletedAtField'

vi.mock('../../lib/completedAtUndo', () => ({ completedAtUndoable: vi.fn(async () => ({ entry: null, label: '' })) }))

const AT = new Date(2026, 9, 12, 14, 5).getTime()
const task = { id: 't1', completed_at: AT } as Task
const leave = (el: Element) => act(async () => { el.dispatchEvent(new FocusEvent('focusout', { bubbles: true })) })
const fields = (root: HTMLElement) => ({
  day: root.querySelector<HTMLInputElement>('[data-completed-day]')!,
  time: root.querySelector<HTMLInputElement>('[data-completed-time]')!,
})

beforeEach(() => vi.mocked(completedAtUndoable).mockClear())

describe('completedParts and completedInstant', () => {
  it('round-trip a local day and minute; an incomplete value is null', () => {
    expect(completedParts(AT)).toEqual({ day: '2026-10-12', time: '14:05' })
    expect(completedInstant('2026-10-12', '14:05')).toBe(AT)
    expect(completedInstant('2026-10-12', '')).toBeNull()
    expect(completedInstant('', '14:05')).toBeNull()
  })
})

describe('CompletedAtField', () => {
  it('shows the completion, writes a new day when the field is left, and nothing for the same value', async () => {
    const { container } = await render(<CompletedAtField task={task} onDone={() => {}} />)
    const { day, time } = fields(container)
    expect([day.value, time.value]).toEqual(['2026-10-12', '14:05'])
    await leave(day)
    expect(completedAtUndoable).not.toHaveBeenCalled()
    await type(day, '2026-10-10')
    await leave(day)
    expect(completedAtUndoable).toHaveBeenCalledWith('t1', new Date(2026, 9, 10, 14, 5).getTime())
  })

  it('Enter commits and closes', async () => {
    const onDone = vi.fn()
    const { container } = await render(<CompletedAtField task={task} onDone={onDone} />)
    const { time } = fields(container)
    await type(time, '09:30')
    await key(time, 'Enter')
    expect(completedAtUndoable).toHaveBeenCalledWith('t1', new Date(2026, 9, 12, 9, 30).getTime())
    expect(onDone).toHaveBeenCalled()
  })

  it('a moment still to come is refused with a message', async () => {
    const onDone = vi.fn()
    const { container } = await render(<CompletedAtField task={task} onDone={onDone} />)
    const { day } = fields(container)
    await type(day, '2999-01-01')
    await key(day, 'Enter')
    expect(completedAtUndoable).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
    expect(container.querySelector('[data-completed-error]')?.textContent).toBe('Choose a moment that has passed.')
  })

  it('Escape discards the draft', async () => {
    const { container } = await render(<CompletedAtField task={task} onDone={() => {}} />)
    const { day } = fields(container)
    await type(day, '2026-10-10')
    await key(day, 'Escape')
    await leave(day)
    expect(completedAtUndoable).not.toHaveBeenCalled()
  })
})
