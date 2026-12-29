// @vitest-environment happy-dom
// Subtasks in the task panel (OpenSpec change ux-overhaul, web-app "Task panel
// layout"): a checklist under the properties with a quiet add line, no heading
// until there is a subtask.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { db } from '../../lib/db'
import { createProject, createSubtask, createTask, updateTask } from '../../lib/ops'
import { loadQuickAddSettings, saveQuickAddSettings } from '../../lib/nlp'
import { addLabel, createLabel } from '../../lib/labels'
import { click, flush, key, spokenText, type, visibleText } from '../../ui/test-utils'
import { open, setupTaskDetailTests, waitFor } from './taskDetail.testkit'

setupTaskDetailTests()

const section = (root: ParentNode) => root.querySelector<HTMLElement>('[data-subtasks]')!

describe('subtasks', () => {
  it('an empty task shows only the add line; Enter adds a subtask and the checklist appears with its count', async () => {
    const id = await createTask({ title: 'Renovate' })
    const { container, unmount } = await open(id)
    const s = section(container)
    expect(s.querySelector('h3')).toBeNull()
    expect(s.querySelector('textarea')).toBeTruthy()
    expect(s.querySelector('textarea')!.className).not.toContain('input')
    const input = s.querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    await type(input, 'Paint')
    await key(input, 'Enter')
    await waitFor(() => s.querySelectorAll('li').length === 1)
    expect(s.querySelector('h3')!.textContent).toContain('Subtasks')
    expect(s.querySelector('h3')!.textContent).toContain('0 of 1')
    expect(input.value).toBe('')
    await unmount()
  })

  it('a typed subtask reads quick-add syntax but stays in its parent\'s project (#3326)', async () => {
    const home = await createTask({ title: 'Renovate' })
    const { container, unmount } = await open(home)
    const input = section(container).querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    await type(input, 'Buy paint tomorrow p1 #Garden')
    await key(input, 'Enter')
    await waitFor(() => section(container).querySelectorAll('li').length === 1)
    const sub = (await db.tasks.toArray()).find((t) => t.parent_id === home)
    expect(sub).toMatchObject({ title: 'Buy paint #Garden', priority: 1, parent_id: home })
    expect(sub!.due?.date).toBeTruthy()
    await unmount()
  })

  it('an open subtask shows its do date and labels after its title; a completed one does not (#2791)', async () => {
    const id = await createTask({ title: 'Renovate' })
    const paint = await createSubtask(id, 'Paint')
    const tiles = await createSubtask(id, 'Tiles')
    const plain = await createSubtask(id, 'Sand')
    const errand = await createLabel({ name: 'errand' })
    await updateTask(paint, { due: { date: '2026-10-15' } })
    await addLabel(paint, errand)
    await updateTask(tiles, { due: { date: '2026-10-12' } })
    const { container, unmount } = await open(id)
    const rowOf = (sub: string) => section(container).querySelector<HTMLElement>(`[data-subtask-row="${sub}"]`)!
    await waitFor(() => !!rowOf(paint)?.querySelector('[data-subtask-labels]'), 'the labels')
    expect(visibleText(rowOf(paint).querySelector('[data-subtask-due]')!)).toBe('Tomorrow')
    expect(visibleText(rowOf(paint).querySelector('[data-subtask-labels]')!)).toContain('errand')
    // An earlier day takes the danger tone, as in the list (the due ladder).
    expect(rowOf(tiles).querySelector('[data-subtask-due]')!.className).toContain('text-danger')
    expect(rowOf(plain).querySelector('[data-subtask-due], [data-subtask-labels]')).toBeNull()
    await act(async () => { await updateTask(paint, { completed_at: 1 }) })
    await waitFor(() => !rowOf(paint).querySelector('[data-subtask-due]'), 'the completed subtask quiet')
    expect(rowOf(paint).querySelector('[data-subtask-labels]')).toBeNull()
    await unmount()
  })

  it('ticking the checklist completes the subtask and updates the count', async () => {
    const id = await createTask({ title: 'Renovate' })
    const sub = await createSubtask(id, 'Paint')
    const { container, unmount } = await open(id)
    await waitFor(() => section(container).querySelectorAll('li').length === 1)
    const box = section(container).querySelector<HTMLButtonElement>('button[aria-label="Complete Paint"]')!
    expect(box.getAttribute('aria-pressed')).toBe('false')
    // The circle is drawn inside the button, so a touch screen's 44 px minimum enlarges
    // the tap area and not the circle (a giant checkbox on an iPhone).
    expect(box.className).not.toContain('border-2')
    expect(box.querySelector('[data-check-mark]')!.className).toContain('h-4 w-4')
    await click(box)
    await waitFor(() => !!(section(container).querySelector('button[aria-label="Reopen Paint"]')))
    expect((await db.tasks.get(sub))!.completed_at).not.toBeNull()
    expect(section(container).querySelector('h3')!.textContent).toContain('1 of 1')
    await unmount()
  })

  it('a subtask with subtasks of its own shows their progress (#2940)', async () => {
    const id = await createTask({ title: 'Renovate' })
    const paint = await createSubtask(id, 'Paint')
    await createSubtask(id, 'Tiles')
    const walls = await createSubtask(paint, 'Walls')
    await createSubtask(paint, 'Ceiling')
    await db.tasks.update(walls, { completed_at: 1 })
    const { container, unmount } = await open(id)
    await waitFor(() => section(container).querySelectorAll('[data-subtask-children]').length === 1)
    const count = section(container).querySelector(`[data-subtask-row="${paint}"] [data-subtask-children]`)!
    expect(visibleText(count)).toBe('1/2')
    expect(spokenText(count)).toContain('1 of 2 subtasks completed')
    await unmount()
  })

  it('a viewer sees the checklist without the add line', async () => {
    const id = await createTask({ title: 'Renovate' })
    await createSubtask(id, 'Paint')
    const { container, unmount } = await open(id, { readOnly: true })
    await waitFor(() => section(container).querySelectorAll('li').length === 1)
    expect(section(container).querySelector('textarea')).toBeNull()
    await unmount()
  })
})

// GitHub issue 1549: a long subtask wraps while it is typed, like quick add's line.
describe('a long subtask wraps', () => {
  it('the field is one row with a hidden copy of its text that sets its height; a line break becomes a space and Enter adds the whole title', async () => {
    const id = await createTask({ title: 'Plan trip' })
    const { container, unmount } = await open(id)
    const s = section(container)
    const field = s.querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    expect(field.getAttribute('rows')).toBe('1')
    const copy = s.querySelector<HTMLElement>('[data-add-subtask] [data-line-field-copy]')!
    expect(copy.getAttribute('aria-hidden')).toBe('true')
    expect(copy.parentElement).toBe(field.parentElement)
    await type(field, 'Ask the hotel whether the late check-in\nfor the whole group still works')
    expect(field.value).toBe('Ask the hotel whether the late check-in for the whole group still works')
    expect(copy.textContent).toBe('Ask the hotel whether the late check-in for the whole group still works\u200b')
    field.focus()
    await key(field, 'Enter')
    await waitFor(() => s.querySelectorAll('li').length === 1)
    expect(s.querySelector('li')!.textContent).toBe('Ask the hotel whether the late check-in for the whole group still works')
    expect(field.value).toBe('')
    await waitFor(() => document.activeElement === field)
    await unmount()
  })

  it('Enter that confirms an input method character adds nothing', async () => {
    const id = await createTask({ title: 'Plan trip' })
    const { container, unmount } = await open(id)
    const s = section(container)
    const field = s.querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    await type(field, '荷物')
    await key(field, 'Enter', { isComposing: true })
    await flush()
    expect(s.querySelectorAll('li')).toHaveLength(0)
    expect(field.value).toBe('荷物')
    await unmount()
  })
})

// OpenSpec change paste-to-tasks, task 4.1: a pasted list in Add subtask.
describe('pasting several subtasks', () => {
  async function paste(input: HTMLTextAreaElement, text: string) {
    const e = new Event('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(e, 'clipboardData', { value: { files: [], getData: (kind: string) => (kind === 'text/plain' ? text : '') } })
    await act(async () => { input.dispatchEvent(e) })
    return e.defaultPrevented
  }

  it('one subtask per line in order, unparsed, no date, priority 4, the count updated, focus kept, one batch', async () => {
    const id = await createTask({ title: 'Plan trip' })
    const { container, unmount } = await open(id)
    const s = section(container)
    const input = s.querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    input.focus()
    expect(await paste(input, '1. Passport\n2. Charger\n3. Tickets tomorrow p1')).toBe(true)
    await waitFor(() => !!document.querySelector('[data-paste-add]'))
    expect(document.querySelector('[data-paste-offer]')!.textContent).toContain('Add 3 subtasks, one per line?')
    expect(document.querySelector('[data-paste-add]')!.textContent).toContain('Add 3 subtasks')
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-paste-add]')!.click() })
    await waitFor(() => s.querySelectorAll('li').length === 3)
    expect([...s.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Passport', 'Charger', 'Tickets tomorrow p1'])
    expect(s.querySelector('h3')!.textContent).toContain('0 of 3')
    const subs = (await db.tasks.toArray()).filter((x) => x.parent_id === id)
    expect(subs.every((x) => x.due === null && x.priority === 4)).toBe(true)
    // Locally first, as one batch: every op of the paste shares one clock in the outbox.
    const ops = (await db.outbox.toArray()).filter((o) => subs.some((x) => x.id === o.entityId))
    expect(new Set(ops.map((o) => o.ts)).size).toBe(1)
    await waitFor(() => document.activeElement === input)
    expect(input.value).toBe('')
    await unmount()
  })

  it('a field with text is left alone', async () => {
    const id = await createTask({ title: 'Plan trip' })
    const { container, unmount } = await open(id)
    const input = section(container).querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement
    await type(input, 'Pack ')
    await act(async () => { input.setSelectionRange(5, 5) })
    expect(await paste(input, 'one\ntwo')).toBe(false)
    expect(document.querySelector('[data-paste-offer]')).toBeNull()
    await unmount()
  })
})

// A quiet subtask checklist (OpenSpec change sidebar-brand-and-row-grid, design D7; web-app "Quiet subtask checklist").
describe('the quiet checklist', () => {
  const five = async () => {
    const id = await createTask({ title: 'Renovate' })
    const subs: string[] = []
    for (const title of ['Paint', 'Sand', 'Prime', 'Tile', 'Grout']) subs.push(await createSubtask(id, title))
    await db.tasks.update(subs[0], { completed_at: 1 })
    await db.tasks.update(subs[1], { completed_at: 1 })
    return id
  }

  it('Heading and items: "Subtasks", "2 of 5" and the bar in the heading, then five borderless rows, the done ones faint with their strike', async () => {
    const { container, unmount } = await open(await five())
    await waitFor(() => section(container).querySelectorAll('li').length === 5 && section(container).textContent!.includes('2 of 5'))
    const head = section(container).querySelector('[data-subtasks-head]')!
    const h3 = head.querySelector('h3')!
    expect(h3.className).toContain('font-medium')
    expect(head.className).toContain('text-meta')
    expect(h3.querySelector('svg')).toBeNull()
    expect(head.querySelector('[data-subtask-progress]')).not.toBeNull()
    // The share after the bar, read as a percentage (task-progress D3).
    const percent = head.querySelector('[data-subtask-percent]')!
    expect(visibleText(percent)).toBe('40%')
    expect(spokenText(percent)).toBe('40% done')
    expect(percent.previousElementSibling!.hasAttribute('data-subtask-progress')).toBe(true)
    for (const li of section(container).querySelectorAll('li')) {
      expect(li.className).not.toMatch(/\bborder\b|border-t/)
      expect(li.className).toContain('min-h-8')
      expect(li.className).toContain('pointer-coarse:min-h-11')
      expect(li.querySelector('[data-check-mark]')!.className).toContain('h-4 w-4')
    }
    const done = [...section(container).querySelectorAll('li')].filter((li) => li.querySelector('button[aria-pressed="true"]'))
    expect(done).toHaveLength(2)
    for (const li of done) expect(li.querySelectorAll('button')[1].className).toMatch(/text-faint line-through/)
    // The done ones fold into one line under the open ones until Show (#3805).
    for (const li of done) expect(li.hidden).toBe(true)
    const line = section(container).querySelector<HTMLElement>('[data-subtasks-done]')!
    expect(visibleText(line)).toContain('2 completed')
    await click(line.querySelector('button')!)
    await waitFor(() => done.every((li) => !li.hidden), 'the done ones shown')
    expect(visibleText(section(container).querySelector('[data-subtasks-done]')!)).toBe('Hide completed')
    expect(section(container).querySelector<HTMLTextAreaElement>('textarea[aria-label="Add subtask"]')!.placeholder).toBe('Add a subtask')
    await unmount()
  })

  it('a subtask ticked here stays in view; the folded line counts the others (#3805)', async () => {
    const { container, unmount } = await open(await five())
    await waitFor(() => section(container).textContent!.includes('2 of 5'))
    await click(section(container).querySelector<HTMLButtonElement>('button[aria-label="Complete Prime"]')!)
    await waitFor(() => section(container).textContent!.includes('3 of 5'))
    const prime = section(container).querySelector<HTMLElement>('li:has(button[aria-label="Reopen Prime"])')!
    expect(prime.hidden).toBe(false)
    expect(visibleText(section(container).querySelector('[data-subtasks-done]')!)).toContain('2 completed')
    await unmount()
  })

  it('Tick offline: the row is done at once, the heading reads "3 of 5", and the change waits in the outbox', async () => {
    const { container, unmount } = await open(await five())
    await waitFor(() => section(container).textContent!.includes('2 of 5'))
    const before = await db.outbox.count()
    await click(section(container).querySelector<HTMLButtonElement>('button[aria-label="Complete Prime"]')!)
    await waitFor(() => section(container).textContent!.includes('3 of 5'))
    expect(section(container).querySelector('button[aria-label="Reopen Prime"]')).not.toBeNull()
    expect(await db.outbox.count()).toBeGreaterThan(before)
    await unmount()
  })
})

// OpenSpec change subtask-panel-order (GitHub issue 1577): subtasks change places where the task lists them.
describe('moving a subtask', () => {
  const titles = (root: ParentNode) => [...section(root).querySelectorAll('li')].map((li) => li.textContent)
  const handleOf = (root: ParentNode, title: string) => section(root).querySelector<HTMLButtonElement>(`button[aria-label="Move ${title} (Alt+Up or Alt+Down)"]`)
  const three = async () => {
    const id = await createTask({ title: 'Renovate' })
    const subs: string[] = []
    for (const title of ['Paint', 'Sand', 'Prime']) subs.push(await createSubtask(id, title))
    return { id, subs }
  }

  it('Alt+Down on the handle moves it one place, says so, writes only positions and keeps focus on the handle', async () => {
    const { id, subs } = await three()
    const { container, unmount } = await open(id)
    await waitFor(() => titles(container).length === 3)
    const before = await db.outbox.count()
    await key(handleOf(container, 'Paint')!, 'ArrowDown', { altKey: true })
    await waitFor(() => titles(container).join() === 'Sand,Paint,Prime')
    await waitFor(() => section(container).querySelector('[role="status"]')!.textContent === 'Paint moved to position 2 of 3')
    const ops = (await db.outbox.toArray()).slice(before)
    expect(ops.length).toBeGreaterThan(0)
    expect(ops.every((o) => o.field === 'position' && subs.includes(o.entityId))).toBe(true)
    await waitFor(() => document.activeElement === handleOf(container, 'Paint'))
    await key(handleOf(container, 'Prime')!, 'ArrowUp', { altKey: true, shiftKey: true })
    await waitFor(() => titles(container).join() === 'Prime,Sand,Paint')
    // At the edge nothing moves and nothing is written.
    const count = await db.outbox.count()
    await key(handleOf(container, 'Prime')!, 'ArrowUp', { altKey: true })
    expect(await db.outbox.count()).toBe(count)
    await unmount()
  })

  it('the handle opens Move up and Move down, the first one cannot move up', async () => {
    const { id } = await three()
    const { container, unmount } = await open(id)
    await waitFor(() => titles(container).length === 3)
    await click(handleOf(container, 'Paint')!)
    await waitFor(() => !!document.querySelector('[role="menuitem"]'))
    const item = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent!.includes(name))!
    expect(item('Move up').matches('[aria-disabled="true"], :disabled')).toBe(true)
    await click(item('Move down'))
    await waitFor(() => titles(container).join() === 'Sand,Paint,Prime')
    await unmount()
  })

  it('a completed subtask has no handle and keeps its place; one open subtask has none either', async () => {
    const { id, subs } = await three()
    await db.tasks.update(subs[1], { completed_at: 1 })
    const { container, unmount } = await open(id)
    await waitFor(() => titles(container).length === 3)
    expect(handleOf(container, 'Sand')).toBeNull()
    await key(handleOf(container, 'Paint')!, 'ArrowDown', { altKey: true })
    await waitFor(() => titles(container).join() === 'Sand,Prime,Paint')
    await db.tasks.update(subs[2], { completed_at: 1 })
    await waitFor(() => section(container).querySelectorAll('[data-move-handle]').length === 0)
    await unmount()
  })

  it('a viewer has no handles', async () => {
    const { id } = await three()
    const { container, unmount } = await open(id, { readOnly: true })
    await waitFor(() => titles(container).length === 3)
    expect(section(container).querySelector('[data-move-handle]')).toBeNull()
    await unmount()
  })
})

// OpenSpec change subtask-line-tokens: the add line reads the line as quick add does.
describe('the add line reads tokens', () => {
  const field = (root: ParentNode) => root.querySelector('textarea[aria-label="Add subtask"]') as HTMLTextAreaElement

  it('tints and chips what it understands, keeps #name in the title and the parent\'s project with a note, and sets the rest', async () => {
    const home = await createProject({ name: 'Home' })
    await createProject({ name: 'Travel' })
    const id = await createTask({ title: 'Plan trip', project_id: home })
    const { container, unmount } = await open(id)
    const s = section(container)
    const input = field(s)
    await type(input, 'Book hotel friday p1 every month #Travel')
    await waitFor(() => s.querySelectorAll('[data-line-chips] [data-chip]').length === 3)
    expect([...s.querySelectorAll('[data-line-chips] [data-chip]')].map((c) => c.getAttribute('data-chip'))).toEqual(['due', 'priority', 'recurrence'])
    expect([...s.querySelectorAll('[data-line-field-copy] mark')].map((m) => m.textContent)).toEqual(['friday', 'p1', 'every month'])
    expect(s.querySelector('[data-unmatched]')).toBeNull()
    expect(s.querySelector('[data-project-fixed]')?.textContent).toBe('A subtask stays in its parent’s project')
    await key(input, 'Enter')
    await waitFor(() => s.querySelectorAll('li').length === 1)
    const [sub] = (await db.tasks.toArray()).filter((t) => t.parent_id === id)
    expect(sub.title).toBe('Book hotel #Travel')
    expect(sub.project_id).toBe(home)
    expect(sub.priority).toBe(1)
    expect(sub.recurrence).toBeTruthy()
    expect(sub.due?.date).toBe('2026-10-16')
    expect(s.querySelector('[data-line-chips]')).toBeNull()
    await unmount()
  })

  it('a chip dismissed with Backspace keeps its words in the title', async () => {
    const id = await createTask({ title: 'Plan trip' })
    const { container, unmount } = await open(id)
    const s = section(container)
    const input = field(s)
    await type(input, 'Call mum tomorrow')
    await waitFor(() => !!s.querySelector('[data-line-chips] [data-chip="due"]'))
    input.setSelectionRange(input.value.length, input.value.length)
    await key(input, 'Backspace')
    await key(input, 'Backspace')
    await waitFor(() => !s.querySelector('[data-line-chips]'))
    expect(input.value).toBe('Call mum tomorrow')
    await key(input, 'Enter')
    await waitFor(() => s.querySelectorAll('li').length === 1)
    const [sub] = (await db.tasks.toArray()).filter((t) => t.parent_id === id)
    expect(sub.title).toBe('Call mum tomorrow')
    expect(sub.due).toBeNull()
    await unmount()
  })

  it('with parsing off the line is a plain title', async () => {
    saveQuickAddSettings({ ...loadQuickAddSettings(), enabled: false })
    try {
      const id = await createTask({ title: 'Plan trip' })
      const { container, unmount } = await open(id)
      const s = section(container)
      const input = field(s)
      await type(input, 'Pack p2')
      expect(s.querySelector('[data-line-chips]')).toBeNull()
      expect(s.querySelector('[data-line-field-copy] mark')).toBeNull()
      await key(input, 'Enter')
      await waitFor(() => s.querySelectorAll('li').length === 1)
      const [sub] = (await db.tasks.toArray()).filter((t) => t.parent_id === id)
      expect(sub.title).toBe('Pack p2')
      expect(sub.priority).toBe(4)
      await unmount()
    } finally {
      saveQuickAddSettings({ ...loadQuickAddSettings(), enabled: true })
    }
  })
})
