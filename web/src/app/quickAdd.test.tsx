// @vitest-environment happy-dom
// Quick add ends at its field and preview (OpenSpec change lean-chrome D1,
// documentation "Contextual help" "No help under the field"): no help link on the
// first add or any later one, and nothing about its uses is stored on the device.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import { flush, key, render, type, waitFor } from '../ui/test-utils'
import { pastedInputs, QuickAdd } from './QuickAdd'

beforeEach(() => localStorage.clear())

describe('no help under the field', () => {
  it('renders no help link before, during or after adds, and writes nothing to the device', async () => {
    const added: unknown[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input) }} />)
    const link = () => r.container.querySelector('[data-help-screen]')
    const input = r.container.querySelector('textarea')!
    const form = r.container.querySelector('form')!
    const submit = () => act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(link()).toBeNull()
    for (let i = 1; i <= 4; i++) {
      await type(input, `Task ${i}`)
      await submit()
      await waitFor(() => added.length === i, `add ${i}`)
      expect(link()).toBeNull()
    }
    expect(added).toHaveLength(4)
    expect(localStorage.length).toBe(0)
    await r.unmount()
  })
})

describe('spent and estimate (OpenSpec time-tracking 8.2)', () => {
  it('Spent and estimate: `30m/2h` shows a Spent chip beside the estimate and hands both to the task', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    const input = r.container.querySelector('textarea')!
    await type(input, 'Draft the offer 30m/2h')
    await waitFor(() => !!r.container.querySelector('[data-chip="spent"]'), 'the Spent chip')
    const chips = [...r.container.querySelectorAll('[data-chip]')].map((c) => [c.getAttribute('data-chip'), c.textContent])
    expect(chips.map((c) => c[0])).toEqual(['estimate', 'spent'])
    expect(chips[1][1]).toContain('Spent 30 min')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'Draft the offer', estimate_minutes: 120, spent_minutes: 30 })
    await r.unmount()
  })

  it('Plus stays an estimate only', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    await type(r.container.querySelector('textarea')!, 'Draft the offer +30m')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'Draft the offer', estimate_minutes: 30 })
    expect(added[0].spent_minutes).toBeUndefined()
    await r.unmount()
  })
})

// Token suggestions and explained misses (OpenSpec change smart-title-tokens,
// natural-language-capture "Token suggestions" and "Unmatched tokens are explained").
describe('# and @ suggestions', () => {
  const projects = [{ id: 'p-home', name: 'Home' }, { id: 'p-homework', name: 'Homework' }, { id: 'p-reno', name: 'Home renovation' }]
  const labels = [{ id: 'l-errand', name: 'errand' }, { id: 'l-deep', name: 'deep-work' }]
  /** Types `text` with the caret at its end, as a person would. */
  async function typeAtEnd(input: HTMLTextAreaElement, text: string) {
    await type(input, text)
    await act(async () => { input.setSelectionRange(text.length, text.length); input.dispatchEvent(new Event('select', { bubbles: true })) })
    await flush()
  }
  const key = (input: HTMLTextAreaElement, k: string) => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })) })
  const options = () => [...document.querySelectorAll('[role="listbox"] [role="option"]')].map((o) => o.textContent ?? '')

  it('#ren lists "Home renovation"; Enter inserts a token that resolves to it and shows its chip', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} onAdd={async (i) => { added.push(i as never) }} />)
    const input = r.container.querySelector('textarea')!
    await typeAtEnd(input, 'Paint the hall #ren')
    expect(input.getAttribute('aria-expanded')).toBe('true')
    expect(options()[0]).toContain('Home renovation')
    await key(input, 'Enter')
    await waitFor(() => !!r.container.querySelector('[data-chip="project"]'), 'the project chip')
    expect(input.value).toBe('Paint the hall #Homerenovation ')
    expect(r.container.querySelector('[data-chip="project"]')!.textContent).toContain('Home renovation')
    // Enter now submits: the list is closed.
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'Paint the hall', project_id: 'p-reno' })
    await r.unmount()
  })

  it('@d lists deep-work and offers Create last', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" labels={labels} onAdd={() => {}} />)
    const input = r.container.querySelector('textarea')!
    await typeAtEnd(input, 'Focus @d')
    expect(options()[0]).toContain('deep-work')
    expect(options().at(-1)).toContain('Create label “d”')
    await r.unmount()
  })

  it('Esc closes the list and keeps the text, without leaving quick add', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} onAdd={() => {}} />)
    const input = r.container.querySelector('textarea')!
    input.focus()
    await typeAtEnd(input, 'Fix #ho')
    expect(options().length).toBeGreaterThan(0)
    await key(input, 'Escape')
    await flush()
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    expect(input.value).toBe('Fix #ho')
    expect(document.activeElement).toBe(input)
    await r.unmount()
  })

  it('explains an unknown and an ambiguous #token, and names a new label', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} labels={labels} onAdd={() => {}} />)
    const input = r.container.querySelector('textarea')!
    await typeAtEnd(input, 'Rake leaves #gardn @urgent')
    expect(r.container.querySelector('[data-unmatched="none"]')!.textContent).toContain('No project “gardn” · stays in the title')
    expect(r.container.querySelector('[data-new-label]')!.textContent).toBe('New label “urgent”')
    await typeAtEnd(input, 'Fix sink #hom now')
    expect(r.container.querySelector('[data-unmatched="ambiguous"]')!.textContent).toContain('3 projects match “hom”')
    await r.unmount()
  })
})

describe('inline tints (moments-and-onboarding 6.1)', () => {
  const tints = (root: ParentNode) => [...root.querySelectorAll('[data-quick-add-tints] [data-tint]')].map((m) => [m.getAttribute('data-tint'), m.textContent])
  const setup = async () => {
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async () => {}} />)
    return { r, input: r.container.querySelector('textarea')! }
  }

  it('Chips appear as tokens are typed, and the field tints the same spans in their hue', async () => {
    const { r, input } = await setup()
    await type(input, 'Buy milk tomorrow p2')
    await waitFor(() => tints(r.container).length === 2, 'two tints')
    expect(tints(r.container)).toEqual([['due', 'tomorrow'], ['priority', 'p2']])
    const layer = r.container.querySelector('[data-quick-add-tints]')!
    expect(layer.textContent).toBe('Buy milk tomorrow p2')
    expect(layer.querySelector('[data-tint="priority"]')!.getAttribute('data-hue')).toBe(r.container.querySelector('[data-chip="priority"]')!.getAttribute('data-hue'))
    await type(input, 'Buy milk tomorrow')
    await waitFor(() => tints(r.container).length === 1, 'one tint')
    expect(tints(r.container)).toEqual([['due', 'tomorrow']])
    await r.unmount()
  })

  it('Dismissing the recurrence chip removes its tint', async () => {
    const { r, input } = await setup()
    await type(input, 'Water plants every Monday')
    await waitFor(() => tints(r.container).some((x) => x[0] === 'recurrence'), 'the recurrence tint')
    expect(tints(r.container).map((x) => x[0])).toContain('recurrence')
    await act(async () => { r.container.querySelector<HTMLButtonElement>('[data-chip="recurrence"] button[data-chip-dismiss]')!.click() })
    await waitFor(() => !r.container.querySelector('[data-chip="recurrence"]'), 'the chip dismissed')
    expect(tints(r.container).map((x) => x[0])).not.toContain('recurrence')
    await r.unmount()
  })

  it('Quoted phrase: no reminder and no tint for the quoted span', async () => {
    const { r, input } = await setup()
    await type(input, 'Read "remind me at 9" essay')
    // The layer mirrors the text once the parse has run.
    await waitFor(() => r.container.querySelector('[data-quick-add-tints]')?.textContent === 'Read "remind me at 9" essay', 'the parsed text')
    expect(tints(r.container)).toEqual([])
    await r.unmount()
  })

  it('Screen reader: the layer is hidden; the field and the chips are what is read', async () => {
    const { r, input } = await setup()
    await type(input, 'Call Ana friday')
    await waitFor(() => !!r.container.querySelector('[data-chip="due"]'), 'the due chip')
    expect(r.container.querySelector('[data-quick-add-tints]')!.getAttribute('aria-hidden')).toBe('true')
    expect(input.value).toBe('Call Ana friday')
    expect(r.container.querySelector('[data-chip="due"]')).not.toBeNull()
    await r.unmount()
  })

  it('High contrast: the tint becomes a 1 px underline in the attribute colour', async () => {
    const css = (await import('../index.css?raw')).default
    expect(css).toMatch(/\[data-contrast="high"\] \.quick-add-tint \{[^}]*underline 1px var\(--hue-solid\)/)
    const { r, input } = await setup()
    await type(input, 'Pay rent p1')
    await waitFor(() => !!r.container.querySelector('[data-tint="priority"]'), 'the priority tint')
    expect(r.container.querySelector('[data-tint="priority"]')!.className).toBe('quick-add-tint')
    await r.unmount()
  })
})

// OpenSpec change paste-to-tasks, tasks 3.1 and 3.2: a pasted list offers one task per line.
describe('pasting several lines', () => {
  /** Pastes `text` into the field; returns whether the paste was held back. */
  async function paste(input: HTMLTextAreaElement, text: string): Promise<boolean> {
    const e = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'clipboardData', { value: { files: [], getData: (kind: string) => (kind === 'text/plain' ? text : '') } })
    await act(async () => { input.dispatchEvent(e) })
    await flush()
    return e.defaultPrevented
  }
  const offer = () => document.querySelector<HTMLElement>('[data-paste-offer]')
  const press = (sel: string) => act(async () => { document.querySelector<HTMLButtonElement>(sel)!.click() })

  async function setup(extra: { onAddMany?: boolean } = {}) {
    const added: Record<string, unknown>[] = []
    const many: Record<string, unknown>[][] = []
    const r = await render(<QuickAdd placeholder="Add a task" projects={[{ id: 'p-work', name: 'Work' }]}
      onAdd={async (i) => { added.push(i as never) }}
      onAddMany={extra.onAddMany === false ? undefined : async (inputs) => { many.push(inputs as never) }} />)
    return { r, added, many, input: r.container.querySelector('textarea')! }
  }

  it('an empty field: the offer shows the count, five previews and "and N more"; Add hands every line at once', async () => {
    const { r, many, added, input } = await setup()
    expect(await paste(input, '- Milk\n- Eggs\n\n- Bread\n* Butter\n1. Jam\n2) Tea\n[ ] Rice')).toBe(true)
    await waitFor(() => !!offer(), 'the offer')
    expect(offer()!.dataset.pasteOffer).toBe('add')
    expect(offer()!.textContent).toContain('Add 7 tasks, one per line?')
    expect([...document.querySelectorAll('[data-paste-preview] li:not([data-paste-more])')].map((li) => li.textContent)).toEqual(['Milk', 'Eggs', 'Bread', 'Butter', 'Jam'])
    expect(document.querySelector('[data-paste-more]')!.textContent).toBe('and 2 more')
    expect(document.querySelector('[data-paste-add]')!.textContent).toContain('Add 7 tasks')
    await press('[data-paste-add]')
    await waitFor(() => many.length === 1 && !offer(), 'the batch')
    expect(many[0].map((i) => i.title)).toEqual(['Milk', 'Eggs', 'Bread', 'Butter', 'Jam', 'Tea', 'Rice'])
    expect(added).toEqual([])
    expect(input.value).toBe('')
    await r.unmount()
  })

  // #3116: the calendar's Add a task on <day> reads a time alone on its day, typed or pasted.
  it('with a day, a time alone is due on that day in the chip, the add and a pasted list', async () => {
    const day = '2099-01-04'
    const added: Record<string, unknown>[] = []
    const many: Record<string, unknown>[][] = []
    const r = await render(<QuickAdd placeholder="Add a task" day={day} onAdd={async (i) => { added.push(i as never) }} onAddMany={async (inputs) => { many.push(inputs as never) }} />)
    const input = r.container.querySelector('textarea')!
    // 00:01 has passed today whenever the test runs: without the day it would be tomorrow.
    await type(input, '00:01 do a thing')
    await waitFor(() => !!r.container.querySelector('[data-chip="due"]'), 'the due chip')
    expect(r.container.querySelector('[data-chip="due"]')!.textContent).toContain('2099')
    await act(async () => { r.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'do a thing', due: { date: day, time: '00:01' } })
    expect(await paste(input, 'call 00:01\nwrite')).toBe(true)
    await waitFor(() => !!offer(), 'the offer')
    await press('[data-paste-add]')
    await waitFor(() => many.length === 1, 'the batch')
    expect(many[0][0]).toMatchObject({ title: 'call', due: { date: day, time: '00:01' } })
    await r.unmount()
  })

  it('a field that already holds text is not intercepted', async () => {
    const { r, input } = await setup()
    await type(input, 'Buy ')
    await act(async () => { input.setSelectionRange(4, 4) })
    expect(await paste(input, 'Milk\nEggs')).toBe(false)
    expect(offer()).toBeNull()
    await r.unmount()
  })

  it('a wholly selected field is intercepted', async () => {
    const { r, input } = await setup()
    await type(input, 'old text')
    await act(async () => { input.setSelectionRange(0, input.value.length) })
    expect(await paste(input, 'Milk\nEggs')).toBe(true)
    await waitFor(() => !!offer(), 'the offer')
    await r.unmount()
  })

  it('a single line (after cleanup) pastes as before', async () => {
    const { r, input } = await setup()
    expect(await paste(input, '- Milk\n\n   \n-')).toBe(false)
    expect(offer()).toBeNull()
    await r.unmount()
  })

  it('Paste as one line fills the field with the lines joined by spaces and creates nothing', async () => {
    const { r, input, many, added } = await setup()
    await paste(input, 'Milk\nEggs')
    await waitFor(() => !!offer(), 'the offer')
    await press('[data-paste-one-line]')
    await waitFor(() => !offer() && input.value === 'Milk Eggs', 'the joined line')
    expect(many).toEqual([])
    expect(added).toEqual([])
    await r.unmount()
  })

  it('Escape closes the offer and pastes nothing', async () => {
    const { r, input, many } = await setup()
    await paste(input, 'Milk\nEggs')
    await waitFor(() => !!offer(), 'the offer')
    await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })) })
    await waitFor(() => !offer(), 'the offer closed')
    expect(input.value).toBe('')
    expect(many).toEqual([])
    await r.unmount()
  })

  it('more than 100 lines: the offer says so, offers Import and one line, and adds nothing', async () => {
    const { r, input, many } = await setup()
    await paste(input, Array.from({ length: 150 }, (_, i) => `Item ${i + 1}`).join('\n'))
    await waitFor(() => !!offer(), 'the offer')
    expect(offer()!.dataset.pasteOffer).toBe('too-many')
    expect(offer()!.textContent).toContain('That is more than 100 lines. Use Import for long lists.')
    expect(document.querySelector('[data-paste-import]')).not.toBeNull()
    expect(document.querySelector('[data-paste-one-line]')).not.toBeNull()
    expect(document.querySelector('[data-paste-add]')).toBeNull()
    expect(many).toEqual([])
    await r.unmount()
  })

  it('a refused batch keeps the offer open with the reason', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={() => {}} onAddMany={async () => { throw new Error('This title is too long to encrypt.') }} />)
    const input = r.container.querySelector('textarea')!
    await paste(input, 'Milk\nEggs')
    await waitFor(() => !!offer(), 'the offer')
    await press('[data-paste-add]')
    await waitFor(() => !!document.querySelector('[data-paste-error]'), 'the reason')
    expect(document.querySelector('[data-paste-error]')!.textContent).toBe('This title is too long to encrypt.')
    expect(offer()).not.toBeNull()
    await r.unmount()
  })

  it('without onAddMany each line goes through onAdd in order', async () => {
    const { r, input, added } = await setup({ onAddMany: false })
    await paste(input, 'One\nTwo\nThree')
    await waitFor(() => !!offer(), 'the offer')
    await press('[data-paste-add]')
    await waitFor(() => added.length === 3, 'three adds')
    expect(added.map((i) => i.title)).toEqual(['One', 'Two', 'Three'])
    await r.unmount()
  })
})

describe('pastedInputs (paste-to-tasks 3.2)', () => {
  const context = { today: '2026-10-30', now: '09:00', languages: ['en'], weekStart: 1, projects: [{ id: 'p-work', name: 'Work' }] }

  it('each line is parsed on its own: dates, #project and p1', async () => {
    const inputs = await pastedInputs(['Call Anna tomorrow 10am', 'Send invoice #Work p1'], context)
    expect(inputs[0]).toMatchObject({ title: 'Call Anna', due: { date: '2026-10-31', time: '10:00' } })
    expect(inputs[1]).toMatchObject({ title: 'Send invoice', project_id: 'p-work', priority: 1 })
    expect(inputs[1].due).toBeUndefined()
  })

  it('a line that parses to no title keeps its text; with parsing off lines are titles as they are', async () => {
    expect(await pastedInputs(['tomorrow'], context)).toEqual([{ title: 'tomorrow' }])
    expect(await pastedInputs(['Call Anna tomorrow', 'p1'], null)).toEqual([{ title: 'Call Anna tomorrow' }, { title: 'p1' }])
  })
})

describe('input method', () => {
  async function press(input: HTMLTextAreaElement, init: KeyboardEventInit = {}, keyCode?: number) {
    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init })
    if (keyCode !== undefined) Object.defineProperty(ev, 'keyCode', { get: () => keyCode })
    await act(async () => { input.dispatchEvent(ev) })
    return ev
  }

  it('Enter while composing does not create a task, and Enter afterwards does, offline', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    const input = r.container.querySelector('textarea')!
    await type(input, '开会')
    expect((await press(input, { isComposing: true })).defaultPrevented).toBe(true)
    expect((await press(input, {}, 229)).defaultPrevented).toBe(true)
    expect(added).toEqual([])
    expect(input.value).toBe('开会')
    // A later Enter submits the form itself (the field is a textarea, quick-add-notes D1).
    expect((await press(input)).defaultPrevented).toBe(true)
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: '开会' })
    await r.unmount()
  })
})

describe('the field surface (quick-add-field-surface)', () => {
  it('fills the line presentation only', async () => {
    const noop = async () => {}
    for (const [layout, filled] of [['line', true], ['palette', false], ['sheet', false]] as const) {
      const r = await render(<QuickAdd layout={layout} placeholder="Add a task" onAdd={noop} />)
      expect(!!r.container.querySelector('.quick-add-surface')).toBe(filled)
      await r.unmount()
    }
  })
})

// #1034, #1035 (quick-add-notes): the line wraps instead of scrolling sideways, and
// Shift+Enter opens a notes field whose text becomes the task's notes.
describe('a wrapping line and its notes (quick-add-notes)', () => {
  const line = (root: ParentNode) => root.querySelector<HTMLTextAreaElement>('textarea[aria-label="Add a task"]')!
  const notes = (root: ParentNode) => root.querySelector<HTMLTextAreaElement>('textarea[aria-label="Notes"]')

  it('is a wrapping field where Enter adds and a line break never enters the title', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    expect(line(r.container).getAttribute('rows')).toBe('1')
    await type(line(r.container), 'Call the plumber\nabout the sink')
    expect(line(r.container).value).toBe('Call the plumber about the sink')
    await key(line(r.container), 'Enter')
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toEqual({ title: 'Call the plumber about the sink' })
    expect(notes(r.container)).toBeNull()
    await r.unmount()
  })

  it('Shift+Enter opens the notes; Enter there adds the task with its notes, and the next one starts clean', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    await type(line(r.container), 'Read the article tomorrow')
    await key(line(r.container), 'Enter', { shiftKey: true })
    await waitFor(() => !!notes(r.container), 'the notes field')
    expect(document.activeElement).toBe(notes(r.container))
    expect(added).toHaveLength(0)
    await type(notes(r.container)!, 'https://example.com/article')
    await key(notes(r.container)!, 'Enter')
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toMatchObject({ title: 'Read the article', description: 'https://example.com/article' })
    expect(added[0].due).toBeTruthy()
    await waitFor(() => notes(r.container) === null, 'the notes closed')
    expect(document.activeElement).toBe(line(r.container))
    await r.unmount()
  })

  it("on a touch screen without a keyboard, Enter with the on-screen keyboard's Shift still adds (#4149)", async () => {
    // iOS Safari reports the keyboard's own capital (after a dictated full stop) as shiftKey.
    const was = window.matchMedia
    window.matchMedia = ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia
    try {
      const added: Record<string, unknown>[] = []
      const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
      await type(line(r.container), 'Call the plumber.')
      await key(line(r.container), 'Enter', { shiftKey: true })
      await waitFor(() => added.length === 1, 'the add')
      expect(added[0]).toEqual({ title: 'Call the plumber.' })
      expect(notes(r.container)).toBeNull()
      await r.unmount()
    } finally {
      window.matchMedia = was
    }
  })

  it('Backspace in empty notes closes them and returns to the end of the line; notes are never parsed', async () => {
    const added: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    await type(line(r.container), 'Pay rent')
    await key(line(r.container), 'Enter', { shiftKey: true })
    await waitFor(() => !!notes(r.container), 'the notes field')
    await key(notes(r.container)!, 'Backspace')
    await waitFor(() => notes(r.container) === null, 'the notes closed')
    expect(document.activeElement).toBe(line(r.container))
    expect(line(r.container).selectionStart).toBe('Pay rent'.length)
    await key(line(r.container), 'Enter', { shiftKey: true })
    await waitFor(() => !!notes(r.container), 'the notes again')
    await type(notes(r.container)!, 'tomorrow #work p1')
    await act(async () => { r.container.querySelector('form')!.requestSubmit() })
    await waitFor(() => added.length === 1, 'the add')
    expect(added[0]).toEqual({ title: 'Pay rent', description: 'tomorrow #work p1' })
    await r.unmount()
  })

  it('Ctrl/⌘+Enter adds and opens, from the line and from the notes; without a way to open it adds (#3138)', async () => {
    const added: Record<string, unknown>[] = []
    const opened: Record<string, unknown>[] = []
    const r = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} onAddAndOpen={async (input) => { opened.push(input as never) }} />)
    await type(line(r.container), 'Plan the trip p2')
    await key(line(r.container), 'Enter', { ctrlKey: true })
    await waitFor(() => opened.length === 1, 'add and open')
    expect(opened[0]).toMatchObject({ title: 'Plan the trip', priority: 2 })
    expect(line(r.container).value).toBe('')
    await type(line(r.container), 'Book the hotel')
    await key(line(r.container), 'Enter', { shiftKey: true })
    await waitFor(() => !!notes(r.container), 'the notes field')
    await type(notes(r.container)!, 'near the station')
    await key(notes(r.container)!, 'Enter', { metaKey: true })
    await waitFor(() => opened.length === 2, 'add and open from the notes')
    expect(opened[1]).toMatchObject({ title: 'Book the hotel', description: 'near the station' })
    expect(added).toHaveLength(0)
    await r.unmount()

    const s = await render(<QuickAdd placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    await type(line(s.container), 'Call Ana')
    await key(line(s.container), 'Enter', { ctrlKey: true })
    await waitFor(() => added.length === 1, 'the add')
    await s.unmount()
  })

  it('the palette keeps Shift+Enter for add and open, and a screen with its own notes turns them off', async () => {
    const opened: Record<string, unknown>[] = []
    const r = await render(<QuickAdd layout="palette" placeholder="Add a task" onAdd={() => {}} onAddAndOpen={async (input) => { opened.push(input as never) }} />)
    await type(line(r.container), 'Plan the trip')
    await key(line(r.container), 'Enter', { shiftKey: true })
    await waitFor(() => opened.length === 1, 'add and open')
    expect(notes(r.container)).toBeNull()
    await r.unmount()

    const added: Record<string, unknown>[] = []
    const s = await render(<QuickAdd notes={false} placeholder="Add a task" onAdd={async (input) => { added.push(input as never) }} />)
    await type(line(s.container), 'Shared page')
    await key(line(s.container), 'Enter', { shiftKey: true })
    await waitFor(() => added.length === 1, 'the add')
    expect(notes(s.container)).toBeNull()
    await s.unmount()
  })
})

// GitHub issue 1463 (natural-language-capture "Dismiss and escape parsed tokens"): the ×
// keeps the words as text and sets nothing, and the press leaves the caret in the line so
// Enter adds the task as typed, in every form of the preview.
describe('dismissing a chip with the pointer', () => {
  const X = { line: '[data-chip="due"] button[data-chip-dismiss]', sheet: '[data-sheet-chip="due"] button', palette: '[data-field-row="when"] [data-keep-text]' } as const
  /** A press as a browser makes it: focus moves to the button unless mousedown is prevented. */
  const press = async (el: HTMLElement) => {
    await act(async () => {
      const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
      el.dispatchEvent(down)
      if (!down.defaultPrevented) el.focus()
    })
    await act(async () => { el.click() })
  }

  for (const layout of ['line', 'sheet', 'palette'] as const) {
    for (const line of ['review order from 10. Oct 2026', 'review order tomorrow', 'call next friday']) {
      it(`${layout}: the × on the date of "${line}" keeps the text, sets no date and keeps the caret in the line`, async () => {
        const added: Record<string, unknown>[] = []
        const r = await render(<QuickAdd layout={layout} placeholder="Add a task" onAdd={async (i) => { added.push(i as never) }} />)
        const input = r.container.querySelector('textarea')!
        await act(async () => { input.focus() })
        await type(input, line)
        await waitFor(() => !!r.container.querySelector(X[layout]), 'the date chip')
        await press(r.container.querySelector<HTMLElement>(X[layout])!)
        await waitFor(() => !r.container.querySelector(X[layout]), 'the chip dismissed')
        expect(input.value).toBe(line)
        expect(document.activeElement).toBe(input)
        await key(input, 'Enter')
        await waitFor(() => added.length === 1, 'the task added')
        expect(added[0]).toEqual({ title: line })
        await r.unmount()
      })
    }
  }
})

// Backspace edits a token being typed (#2219, natural-language-capture "Dismiss and escape
// parsed tokens"): with the caret touching an `@label`, `#project`, `+estimate` or `p1`
// token, every press deletes a character; the two-press dismissal waits for a space.
describe('Backspace while typing a token', () => {
  const projects = [{ id: 'p-home', name: 'Home' }]
  const labels = [{ id: 'l-errand', name: 'errand' }]
  /** Presses Backspace; true when the field let it delete a character. */
  async function backspace(input: HTMLTextAreaElement): Promise<boolean> {
    const e = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })
    await act(async () => { input.dispatchEvent(e) })
    return !e.defaultPrevented
  }
  const ringed = (r: { container: HTMLElement }) => r.container.querySelector('[data-chip].ring-2')

  it.each(['Buy milk @err', 'Buy milk @errand', 'Fix sink #Home', 'Draft the offer +30m', 'Pay rent p1'])('`%s`: Backspace deletes, never highlights', async (line) => {
    const r = await render(<QuickAdd placeholder="Add a task" projects={projects} labels={labels} onAdd={() => {}} />)
    const input = r.container.querySelector('textarea')!
    await type(input, line)
    await waitFor(() => !!r.container.querySelector('[data-chip]'), 'the token chip')
    input.setSelectionRange(line.length, line.length)
    expect(await backspace(input)).toBe(true)
    expect(ringed(r)).toBeNull()
    await r.unmount()
  })

  it('after a space, Backspace twice still dismisses the token chip', async () => {
    const r = await render(<QuickAdd placeholder="Add a task" labels={labels} onAdd={() => {}} />)
    const input = r.container.querySelector('textarea')!
    const line = 'Buy milk @errand '
    await type(input, line)
    await waitFor(() => !!r.container.querySelector('[data-chip="label"]'), 'the label chip')
    input.setSelectionRange(line.length, line.length)
    expect(await backspace(input)).toBe(false)
    expect(ringed(r)).not.toBeNull()
    expect(await backspace(input)).toBe(false)
    await waitFor(() => !r.container.querySelector('[data-chip="label"]'), 'the label chip dismissed')
    await r.unmount()
  })
})
