// @vitest-environment happy-dom
// The Notes page (OpenSpec change notes-overview, tasks 4.3 and 4.8): the list of
// the three sources, 50 at a time with Show more, the filters, the search with its
// highlighted snippet, the keyboard, the empty state, opening a note, the phone's
// Filters sheet, and the note editor without mentions, images or Make subtask.
// The home (notes-home, tasks 1.2, 2.2, 3.1, 3.2 and 4.1): Pinned and Recent,
// writing from the search field, pinning from the menus and with `p`, Unlinked.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import type { EditorView } from 'prosemirror-view'
import { db, useDatabase } from '../../lib/db'
import { createNote, planNote, trashNote } from '../../lib/noteOps'
import { isFavourite, pin } from '../../lib/favourites'
import { undoBatch } from '../../lib/undo'
import { resetLinkIndex } from '../../lib/noteLinks'
import { createProject, createTask, mutate, mutateMany, resetDeviceId, updateTask } from '../../lib/ops'
import { activeBody, encodeDoc, newDoc, updateBody, type RNode } from '../../lib/richtext'
import { setCurrentUserId } from '../../lib/sharing'
import { act } from 'react'
import { PageActions, usePageBar } from '../../ui'
import { click, flush, key, minWidthPx, render, type, waitFor } from '../../ui/test-utils'
import { noteViewOf } from '../NotesEditor'
import { panelOccupant, resetPanel } from '../panel'
import { navigate } from '../router'
import { ProjectNote } from '../ProjectNote'
import { NOTE_FILTERS_KEY, NOTE_TOKENS_KEY, NotesPage } from './NotesPage'
import { NotePage } from './NoteEditor'

const ME = 'u-me'
const original = window.matchMedia
let width = 1280
let run = 0

beforeEach(() => {
  width = 1280
  window.matchMedia = ((q: string) => ({
    matches: minWidthPx(q) <= width, media: q, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useDatabase(`notes-page-${run++}`)
  resetDeviceId()
  setCurrentUserId(ME)
  localStorage.clear()
  resetPanel()
  resetLinkIndex()
  history.replaceState(null, '', '/notes')
})
afterEach(() => {
  window.matchMedia = original
  document.body.innerHTML = ''
})

const titles = (root: ParentNode) => [...root.querySelectorAll('[data-note-title]')].map((e) => e.textContent)
const rows = (root: ParentNode) => root.querySelectorAll('[data-note-key]')
const para = (text: string): RNode => ({ type: 'paragraph', attrs: {}, runs: [{ text, marks: {} }] })

/** The pinned notes, by the pin on their sheet (notes-sheets D2). */
const pins = (c: ParentNode) => [...c.querySelectorAll<HTMLElement>('[data-note-key][data-pinned]')].map((e) => e.dataset.noteKey)

/** The List, in place of the Sheets (notes-sheets D1). */
const asList = () => navigate({ view: 'notes', list: true })

async function page(id?: string) {
  const r = await render(<NotesPage id={id} />)
  await flush()
  return r
}

describe('the list', () => {
  it('Default list: the 50 newest of 60, "50 of 60" and Show more', async () => {
    const changes = []
    for (let i = 0; i < 60; i++) changes.push(await planNote({ title: `Note ${String(i).padStart(2, '0')}`, description: `text ${i}` }))
    // One batch shares one clock: write them one by one so the order is by change.
    for (const c of changes) await mutateMany([c])
    const { container } = await page()
    await waitFor(() => rows(container).length === 50, '50 rows')
    expect(titles(container)[0]).toBe('Note 59')
    expect(container.querySelector('[data-notes-count]')!.textContent).toBe('50 of 60')
    expect(container.textContent).toContain('60 notes')
    await click(container.querySelector('[data-notes-more]')!)
    await waitFor(() => rows(container).length === 60, '60 rows')
    expect(container.querySelector('[data-notes-more]')).toBeNull()
  })

  it('A task\'s other change does not move its note', async () => {
    const old = await createTask({ title: 'Old', description: 'written first' })
    await createNote({ title: 'Newer', description: 'written later' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'note' }, { key: 'kind', value: 'task' }]))
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    expect(titles(container)).toEqual(['Newer', 'Old'])
    await updateTask(old, { due: { date: '2026-11-01' } })
    // The live list has the change (the task row's due) before the order is read.
    await waitFor(async () => !!(await db.tasks.get(old))?.due, 'the due date stored')
    await flush()
    expect(titles(container)).toEqual(['Newer', 'Old'])
  })

  it('Empty: one sentence and New note, which creates a note and opens it', async () => {
    const { container } = await page()
    await waitFor(() => !!container.querySelector('[data-empty-state="notes"]'), 'the empty state')
    expect(container.querySelector('[data-empty-state="notes"] h2')!.textContent).toMatch(/listed here\.$/)
    await click(container.querySelector('[data-empty-action]')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'a note')
    const note = (await db.notes.toArray())[0]
    await waitFor(() => location.pathname === `/notes/${note.id}`, 'the new note opened')
  })

  it('/notes?new=1 creates a note, opens it and drops the parameter', async () => {
    history.replaceState(null, '', '/notes?new=1')
    await page()
    await waitFor(async () => (await db.notes.count()) === 1, 'a note')
    const note = (await db.notes.toArray())[0]
    await waitFor(() => location.pathname === `/notes/${note.id}`, 'the new note opened')
    expect(location.search).toBe('')
  })

  it('/notes?new=1&template=<id> makes a note from that template, opens it and drops the parameters (android-note-widget D3)', async () => {
    const tpl = await createNote({ title: 'Meeting {{date}}', description: '## Notes' })
    await mutate('note', tpl, { template: true })
    history.replaceState(null, '', `/notes?new=1&template=${tpl}`)
    await page()
    await waitFor(async () => (await db.notes.count()) === 2, 'a note from the template')
    const made = (await db.notes.toArray()).find((n: { id: string }) => n.id !== tpl)!
    expect(made.template ?? false).toBe(false)
    expect(made.title).toMatch(/^Meeting /)
    expect(made.description).toContain('## Notes')
    await waitFor(() => location.pathname === `/notes/${made.id}`, 'the new note opened')
    expect(location.search).toBe('')
  })

  it('/notes?new=1&template=builtin:<slug> makes a note from the built-in; an unknown template starts a blank note', async () => {
    history.replaceState(null, '', '/notes?new=1&template=builtin:weekly-review')
    await page()
    await waitFor(async () => (await db.notes.count()) === 1, 'a note from the built-in')
    const made = (await db.notes.toArray())[0]
    expect(made.title).toBe('Weekly review')
    await waitFor(() => location.pathname === `/notes/${made.id}`, 'the new note opened')

    document.body.innerHTML = ''
    history.replaceState(null, '', '/notes?new=1&template=builtin:nothing')
    await page()
    await waitFor(async () => (await db.notes.count()) === 2, 'a blank note')
    const blank = (await db.notes.toArray()).find((n: { id: string }) => n.id !== made.id)!
    expect(blank.title ?? '').toBe('')
    await waitFor(() => location.pathname === `/notes/${blank.id}`, 'the blank note opened')
  })
})

describe('filters', () => {
  it('Tokens (notes-space): kind:note and in:<project> from the suggestions; the chips are remembered on the device', async () => {
    const reno = await createProject({ name: 'Renovation' })
    await createNote({ title: 'In Renovation', project_id: reno })
    await createNote({ title: 'Elsewhere' })
    await createTask({ title: 'Task in Renovation', project_id: reno, description: 'a task note' })
    const { container, unmount } = await page()
    await waitFor(() => rows(container).length === 2, 'the two notes, not the task')
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await act(async () => field.focus())
    await type(field, 'kind:note ')
    await waitFor(() => rows(container).length === 2, 'standalone only')
    expect(field.value).toBe('')
    expect(container.querySelector('[data-note-chip="kind"]')!.textContent).toBe('kind: note')
    await type(field, 'in:ren')
    const option = () => [...container.querySelectorAll<HTMLElement>('[data-note-suggestions] [role="option"]')].find((o) => o.textContent?.includes('Renovation'))
    await waitFor(() => !!option(), 'the project suggestion')
    await click(option()!)
    await waitFor(() => rows(container).length === 1, 'one row')
    expect(titles(container)).toEqual(['In Renovation'])
    expect(field.value).toBe('')
    expect(JSON.parse(localStorage.getItem(NOTE_TOKENS_KEY)!)).toEqual([{ key: 'kind', value: 'note' }, { key: 'in', id: reno, name: 'Renovation' }])
    await unmount()
    const again = await page()
    await waitFor(() => rows(again.container).length === 1, 'remembered')
  })

  it('Remove a chip: Backspace in the empty field, or its remove button; Enter still opens after a key prefix', async () => {
    await createNote({ title: 'pin numbers', description: 'the pin is 1234' })
    await createNote({ title: 'Other' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'note' }, { key: 'pinned' }]))
    const { container } = await page()
    await waitFor(() => !!container.querySelector('[data-note-chip="pinned"]'), 'the chips')
    expect(rows(container)).toHaveLength(0)
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await key(field, 'Backspace')
    await waitFor(() => rows(container).length === 2, 'every standalone note')
    expect(container.querySelector('[data-note-chip="pinned"]')).toBeNull()
    await click(container.querySelector('[data-note-chip="kind"] button')!)
    expect(container.querySelector('[data-note-chip]')).toBeNull()
    await act(async () => field.focus())
    await type(field, 'pin')
    await waitFor(() => !!container.querySelector('[data-note-suggestions]'), 'the key suggestion')
    await key(field, 'Enter')
    await waitFor(() => location.pathname.startsWith('/notes/'), 'the first result opens')
    expect(container.querySelector('[data-note-chip]')).toBeNull()
  })

  it('kind: suggestions come back after the picked kind chip is removed', async () => {
    await createNote({ title: 'A note' })
    const { container } = await page()
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await act(async () => field.focus())
    await type(field, 'kind:')
    await waitFor(() => !!container.querySelector('[data-note-suggestions]'), 'the kind suggestions')
    await key(field, 'Enter')
    await waitFor(() => !!container.querySelector('[data-note-chip="kind"]'), 'the picked kind chip')
    expect(field.value).toBe('')
    await click(container.querySelector('[data-note-chip="kind"] button')!)
    expect(container.querySelector('[data-note-chip]')).toBeNull()
    await act(async () => field.focus())
    await type(field, 'kind:')
    await waitFor(() => !!container.querySelector('[data-note-suggestions]'), 'the kind suggestions again')
  })

  it('Label filter: task notes (with kind:task) and standalone notes with the label, no project notes', async () => {
    await db.labels.put({ id: 'l-ref', name: 'reference', color: '#0aa', position: 0, created_at: 0, deleted_at: null, _clock: {} })
    const p = await createProject({ name: 'House' })
    await mutate('project', p, { description: 'project note' })
    await createNote({ title: 'Labelled note', labels: ['l-ref'] })
    await createTask({ title: 'Labelled task', labels: ['l-ref'], description: 'task note' })
    await createNote({ title: 'Plain' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'label', id: 'l-ref', name: 'reference' }, { key: 'kind', value: 'note' }, { key: 'kind', value: 'task' }]))
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    expect(titles(container).sort()).toEqual(['Labelled note', 'Labelled task'])
  })
})

// GitHub issue 1478 (notes-page-own-notes): a task's description is its details, not a note.
describe('task descriptions', () => {
  it('Default list: notes and project notes only, the count without tasks, nothing grouped', async () => {
    const p = await createProject({ name: 'House' })
    await mutate('project', p, { description: 'project note' })
    await createNote({ title: 'Wi-Fi', description: 'the code' })
    await createTask({ title: 'Charge headphones', description: 'the battery is at 37%' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    expect(titles(container).sort()).toEqual(['House', 'Wi-Fi'])
    expect(container.textContent).toContain('2 notes')
  })

  it('Task descriptions one chip away: kind:task lists them and is remembered on the device', async () => {
    await createNote({ title: 'Wi-Fi' })
    await createTask({ title: 'Charge headphones', description: 'the battery is at 37%' })
    const { container, unmount } = await page()
    await waitFor(() => rows(container).length === 1, 'the note only')
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await act(async () => field.focus())
    await type(field, 'kind:task ')
    await waitFor(() => titles(container).join() === 'Charge headphones', 'the task note')
    await unmount()
    const again = await page()
    await waitFor(() => titles(again.container).join() === 'Charge headphones', 'remembered')
  })

  it('A word in a task description: not found without the chip, found with it', async () => {
    await createNote({ title: 'Wi-Fi' })
    await createTask({ title: 'Charge headphones', description: 'the battery is at 37%' })
    const { container, unmount } = await page()
    await waitFor(() => rows(container).length === 1, 'the note')
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await act(async () => field.focus())
    await type(field, 'battery')
    await flush()
    expect(titles(container)).not.toContain('Charge headphones')
    await unmount()
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'task' }]))
    const again = await page()
    await waitFor(() => rows(again.container).length === 1, 'the task note')
    const field2 = again.container.querySelector<HTMLInputElement>('[data-note-search]')!
    await act(async () => field2.focus())
    await type(field2, 'battery')
    await waitFor(() => titles(again.container).includes('Charge headphones'), 'found with the chip')
  })

  it('Only task descriptions: the empty page, with New note', async () => {
    await createTask({ title: 'Charge headphones', description: 'the battery is at 37%' })
    const { container } = await page()
    await waitFor(() => !!container.querySelector('[data-empty-state="notes"]'), 'the empty state')
  })
})

describe('search', () => {
  it('Find a word in a long note: the snippet with the word highlighted, as text', async () => {
    await createNote({ title: 'Trip', description: 'Packing list and times: the ferry leaves at 7 <b>sharp</b>' })
    await createNote({ title: 'Groceries', description: 'oat milk' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    await type(container.querySelector<HTMLInputElement>('[data-note-search]')!, 'ferry')
    await waitFor(() => rows(container).length === 1, 'one result')
    expect(titles(container)).toEqual(['Trip'])
    const mark = container.querySelector('[data-note-snippet] mark')!
    expect(mark.textContent).toBe('ferry')
    expect(container.querySelector('[data-note-snippet]')!.textContent).toContain('the ferry leaves at 7')
    // The note's text is never HTML.
    expect(container.querySelector('[data-note-snippet] b')).toBeNull()
  })
})

describe('keyboard', () => {
  it('/ focuses the search, Escape returns to the list, j moves and Enter opens', async () => {
    await createNote({ title: 'Alpha', description: 'ferry one' })
    await createNote({ title: 'Beta', description: 'ferry two' })
    await createNote({ title: 'Gamma', description: 'no match' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 3, 'three rows')
    const search = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await key(document.body, '/')
    expect(document.activeElement).toBe(search)
    await type(search, 'ferry')
    await waitFor(() => rows(container).length === 2, 'two results')
    await key(search, 'Escape')
    // The notes, without New note "ferry" above them (notes-home).
    const open = () => [...container.querySelectorAll<HTMLElement>('[data-note-open]:not([data-note-create])')]
    expect(document.activeElement).toBe(open()[0])
    await key(document.activeElement!, 'j')
    expect(document.activeElement).toBe(open()[1])
    await key(document.activeElement!, 'k')
    expect(document.activeElement).toBe(open()[0])
    const first = titles(container)[0]
    await key(document.activeElement!, 'Enter')
    const note = (await db.notes.toArray()).find((n) => n.title === first)!
    expect(location.pathname).toBe(`/notes/${note.id}`)
  })

  it('q starts a new note', async () => {
    await createNote({ title: 'Existing' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await key(document.body, 'q')
    await waitFor(async () => (await db.notes.count()) === 2, 'a new note')
  })
})

describe('opening notes', () => {
  it('A standalone note is a page on a computer too; Details open when asked for (notes-sheets D5)', async () => {
    const id = await createNote({ title: 'Wi-Fi' })
    const { container } = await page(id)
    await waitFor(() => !!container.querySelector(`[data-note-page="${id}"]`), 'the note page')
    expect(document.querySelector('[data-note-details]')).toBeNull()
    await click(container.querySelector('[data-note-details-open]')!)
    await waitFor(() => !!document.querySelector('[data-note-details]'), 'the Details')
    expect(panelOccupant()).toBeNull()
  })

  it('A note just created opens its editor in the panel and stays open', async () => {
    await createNote({ title: 'Existing' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    // The list's snapshot is loaded and reads the table again only after the write.
    const id = await createNote()
    navigate({ view: 'notes', id })
    const panel = await render(<NotePage id={id} />)
    await waitFor(() => !!panel.container.querySelector('[data-note-title-field]'), 'the editor')
    await flush()
    expect(location.pathname).toBe(`/notes/${id}`)
  })

  it('A space typed before a pause in the title stays (#2429)', async () => {
    const id = await createNote()
    navigate({ view: 'notes', id })
    const panel = await render(<NotePage id={id} />)
    await waitFor(() => !!panel.container.querySelector('[data-note-title-field]'), 'the editor')
    const field = panel.container.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!
    await act(async () => field.focus())
    await type(field, 'Shopping ')
    // The timed save writes the trimmed title, which comes back to the field.
    await waitFor(async () => (await db.notes.get(id))?.title === 'Shopping', 'the timed save')
    await flush()
    expect(field.value).toBe('Shopping ')
    await type(field, 'Shopping list')
    await act(async () => field.blur())
    await waitFor(async () => (await db.notes.get(id))?.title === 'Shopping list', 'the saved title')
    await panel.unmount()
  })

  it('A note that does not exist, or is deleted, says so with Back to Notes', async () => {
    const gone = await render(<NotePage id="no-such-note" />)
    await waitFor(() => gone.container.textContent!.includes('This note no longer exists.'), 'the missing note')
    const id = await createNote({ title: 'Gone' })
    await trashNote(id)
    const trashed = await render(<NotePage id={id} />)
    await waitFor(() => trashed.container.textContent!.includes('This note no longer exists.'), 'the trashed note')
  })

  it('A standalone note is a page on a phone, with its title field', async () => {
    width = 390
    const id = await createNote({ title: 'Wi-Fi' })
    const { container } = await page(id)
    await waitFor(() => !!container.querySelector(`[data-note-page="${id}"]`), 'the note page')
    expect(container.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!.value).toBe('Wi-Fi')
    expect(panelOccupant()).toBeNull()
  })

  it('Open a project note: the project opens with its note in edit mode', async () => {
    const p = await createProject({ name: 'House' })
    await mutate('project', p, { description: 'Paint colours' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'the project note')
    await click(container.querySelector('[data-note-open]')!)
    expect(location.pathname).toBe(`/project/${p}`)
    const project = (await db.projects.get(p))!
    const shown = await render(<ProjectNote project={project} />)
    await waitFor(() => !!shown.container.querySelector('[data-project-note="editing"]'), 'the note in edit mode')
  })
})

describe('phones', () => {
  it('Phone filters: no pickers or Filters sheet, the chips in the field; rows of the List are at least 48 px; no New note in the header', async () => {
    width = 390
    asList()
    await createNote({ title: 'One' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    expect(container.querySelector('[data-note-filter], [data-note-filters-button]')).toBeNull()
    expect(rows(container)[0].className).toContain('min-h-12')
    expect(container.querySelector('[data-note-search-field]')).not.toBeNull()
    // One add on a phone: the floating + (notes-home); the header has no New note.
    expect(container.querySelector('[data-note-new]')).toBeNull()
  })

  it('From template on a phone: the first item of the page menu opens the template list, and a choice makes the note (phone-rest)', async () => {
    width = 390
    await mutate('note', await createNote({ title: 'Meeting', description: '## Notes' }), { template: true })
    // The shell's phone bar, as far as the page's menu goes.
    function Bar() {
      const bar = usePageBar()
      return bar ? <PageActions overflow={bar.overflow} /> : null
    }
    const { container } = await render(<><Bar /><NotesPage /></>)
    await flush()
    await waitFor(() => rows(container).length === 1, 'one row')
    // No split button below 768 px: the menu holds the entry.
    expect(container.querySelector('[data-note-from-template]')).toBeNull()
    await click(container.querySelector<HTMLElement>('button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[data-note-from-template-item]'), 'the menu item')
    const items = [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')]
    expect(items[0]).toBe(document.querySelector('[data-note-from-template-item]'))
    expect(items[0].textContent).toContain('From template…')
    await click(items[0] as HTMLElement)
    await waitFor(() => !!document.querySelector('[data-template-picker] input'), 'the picker')
    await waitFor(() => [...document.querySelectorAll('[data-template-picker] [role="option"]')].some((o) => o.textContent?.includes('Meeting')), 'the template is listed')
    const before = await db.notes.count()
    await click([...document.querySelectorAll<HTMLElement>('[data-template-picker] [role="option"]')].find((o) => o.textContent?.includes('Meeting'))!)
    await waitFor(async () => (await db.notes.count()) === before + 1, 'a note from the template')
  })

  it('From 768 px the page menu has no From template item: the split button holds it (phone-rest)', async () => {
    const { container } = await page()
    expect(container.querySelector('[data-note-from-template]')).not.toBeNull()
    await click(container.querySelector<HTMLElement>('button[aria-label="More actions"]')!)
    await waitFor(() => !!document.querySelector('[role="menu"]'), 'the menu')
    expect(document.querySelector('[data-note-from-template-item]')).toBeNull()
  })
})

describe('the note editor for a standalone note', () => {
  it('Unsupported commands: the slash menu offers no mention, image or make-subtask entry', async () => {
    // A shared project with a member, where a task's note would offer all three.
    const p = await createProject({ name: 'Family' })
    await db.memberships.put({ projectId: p, role: 'owner', ownerId: ME, members: [{ userId: ME, name: 'Me', email: 'me@x', role: 'owner' }, { userId: 'u-bob', name: 'Bob', email: 'bob@x', role: 'editor' }] } as never)
    const id = await createNote({ title: 'Shopping', project_id: p })
    // A note of a shared project says who is in it (notes-presence).
    const presence = vi.fn((_url: RequestInfo | URL) => Promise.resolve(new Response('{"clients":[]}', { headers: { 'Content-Type': 'application/json' } })))
    vi.stubGlobal('fetch', presence)
    onTestFinished(() => { vi.unstubAllGlobals() })
    const doc = newDoc()
    doc.transact(() => updateBody(activeBody(doc), [{ type: 'bullet_list', attrs: {}, content: [{ type: 'list_item', attrs: { checked: false }, content: [para('milk ')] }] }]))
    await mutate('note', id, { notes_doc: encodeDoc(doc) })
    width = 390
    const { container } = await page(id)
    const el = () => container.querySelector<HTMLElement>('.notes-editor[contenteditable]')
    await waitFor(() => !!el() && !el()!.classList.contains('is-empty'), 'the editor', 10_000)
    const v = noteViewOf(el()!) as EditorView
    v.focus()
    // The caret at the end of the check-list line, then `/`.
    v.dispatch(v.state.tr.setSelection((v.state.selection.constructor as typeof import('prosemirror-state').TextSelection).create(v.state.doc, v.state.doc.content.size - 3)))
    const { from, to } = v.state.selection
    if (!v.someProp('handleTextInput', (f) => f(v, from, to, '/', () => v.state.tr.insertText('/', from, to)))) v.dispatch(v.state.tr.insertText('/', from, to))
    const listbox = () => document.querySelector<HTMLElement>('[role="listbox"][data-suggest]')
    await waitFor(() => !!listbox(), 'the command menu')
    const options = [...listbox()!.querySelectorAll('[role="option"]')].map((o) => o.textContent ?? '')
    expect(options.some((o) => o.includes('Checklist'))).toBe(true)
    for (const missing of ['Mention', 'Image', 'Make subtask']) expect(options.some((o) => o.includes(missing)), missing).toBe(false)
    expect(presence.mock.calls.some(([url]) => String(url).endsWith(`/api/v1/notes/${id}/presence`))).toBe(true)
  })
})

const search = (root: ParentNode) => root.querySelector<HTMLInputElement>('[data-note-search]')!
const newRow = (root: ParentNode) => root.querySelector<HTMLElement>('[data-note-new-row]')
const prefs = () => db.userPrefs.get('me')
const groupTitles = (root: ParentNode) => [...root.querySelectorAll('[data-notes-group] [data-group-label]')].map((e) => e.textContent)
const menuItem = (label: string) => [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')].find((b) => b.textContent?.startsWith(label))

describe('writing from the search field', () => {
  it('Write right away: `/`, a title nothing matches, Enter: the note is created and open, the field empty, one Undo', async () => {
    await createNote({ title: 'Trip', description: 'the ferry' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await key(document.body, '/')
    await type(search(container), 'Packing for Lisbon')
    await waitFor(() => !!newRow(container), 'the New note row')
    expect(newRow(container)!.textContent).toBe('New note "Packing for Lisbon"')
    expect(newRow(container)!.hasAttribute('data-cursor')).toBe(true)
    await key(search(container), 'Enter')
    await waitFor(async () => (await db.notes.count()) === 2, 'a new note')
    const created = (await db.notes.toArray()).find((n) => n.title === 'Packing for Lisbon')!
    expect(created.project_id).toBeNull()
    await waitFor(() => location.pathname === `/notes/${created.id}`, 'the note open')
    await waitFor(() => search(container).value === '', 'the field cleared')
    expect(newRow(container)).toBeNull()
    const undo = (await db.assistantUndo.toArray()).find((u) => u.label === 'Note created')!
    await undoBatch(undo.id)
    expect((await db.notes.get(created.id))!.deleted_at).toBeTruthy()
  })

  it('the new note opens with the caret in its body', async () => {
    width = 390
    asList()
    await createNote({ title: 'Existing' })
    const { container, unmount } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await type(search(container), 'Shopping')
    await key(search(container), 'Enter')
    // The note is stored before its Undo entry and its toast, and the caret is asked for only
    // after them, just before the page opens it: wait for that opening, not for the row.
    await waitFor(() => location.pathname.startsWith('/notes/'), 'the new note opened')
    const created = (await db.notes.toArray()).find((n) => n.title === 'Shopping')!
    expect(location.pathname).toBe(`/notes/${created.id}`)
    await unmount()
    const shown = await page(created.id)
    await waitFor(() => !!document.activeElement?.closest(`[data-note-page="${created.id}"] .notes-editor`), 'the caret in the body', 10_000)
    expect(shown.container.querySelector<HTMLTextAreaElement>('[data-note-title-field]')!.value).toBe('Shopping')
  })

  it('Enter twice while the note is being created makes one note', async () => {
    await createNote({ title: 'Existing' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await type(search(container), 'Groceries')
    await waitFor(() => !!newRow(container), 'the New note row')
    // Both presses land before the first creation finishes.
    await act(async () => {
      for (let i = 0; i < 2; i++) search(container).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
    await waitFor(() => search(container).value === '' && location.pathname !== '/notes', 'the note open')
    expect((await db.notes.toArray()).filter((n) => n.title === 'Groceries')).toHaveLength(1)
  })

  it('Search still comes first: Enter opens the best match and creates nothing', async () => {
    const trip = await createNote({ title: 'Trip', description: 'the ferry leaves at 7' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await type(search(container), 'ferry')
    await waitFor(() => !!newRow(container), 'the New note row')
    expect(newRow(container)!.hasAttribute('data-cursor')).toBe(false)
    expect(container.querySelector(`[data-note-key="note:${trip}"]`)!.hasAttribute('data-cursor')).toBe(true)
    await key(search(container), 'Enter')
    expect(location.pathname).toBe(`/notes/${trip}`)
    expect(await db.notes.count()).toBe(1)
  })

  it("Create although notes match: Up reaches New note, Enter creates it in the Project filter's project", async () => {
    const reno = await createProject({ name: 'Renovation' })
    await createNote({ title: 'Trip', description: 'ferry', project_id: reno })
    localStorage.setItem(NOTE_FILTERS_KEY, JSON.stringify({ source: 'all', projectId: reno, labelId: null }))
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await type(search(container), 'ferry')
    await waitFor(() => !!newRow(container), 'the New note row')
    await key(search(container), 'ArrowUp')
    expect(newRow(container)!.hasAttribute('data-cursor')).toBe(true)
    await key(search(container), 'Enter')
    await waitFor(async () => (await db.notes.count()) === 2, 'a new note')
    const created = (await db.notes.toArray()).find((n) => n.title === 'ferry')!
    expect(created.project_id).toBe(reno)
  })

  it('Offline: the note is a local write in the outbox, kept in the database', async () => {
    const { container } = await page()
    await waitFor(() => !!container.querySelector('[data-empty-state="notes"]'), 'the empty state')
    await type(search(container), 'Offline idea')
    await waitFor(() => !!newRow(container), 'the New note row')
    await click(newRow(container)!.querySelector('button')!)
    await waitFor(async () => (await db.notes.count()) === 1, 'a new note')
    const id = (await db.notes.toArray())[0].id
    expect((await db.outbox.toArray()).some((o) => o.entity === 'note' && o.entityId === id && o.field === 'title' && o.value === 'Offline idea')).toBe(true)
  })

  it('on a phone the New note row is at least 48 px tall', async () => {
    width = 390
    asList()
    const { container } = await page()
    await type(search(container), 'Idea')
    await waitFor(() => !!newRow(container), 'the New note row')
    expect(newRow(container)!.className).toContain('min-h-12')
  })
})

describe('pinned notes', () => {
  it('Pin from the menu of a sheet: the note goes first on the wall, once; `p` on the sheet unpins', async () => {
    const wifi = await createNote({ title: 'Wi-Fi', description: 'home-5G' })
    await createNote({ title: 'Trip', description: 'ferry' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    expect(titles(container)).toEqual(['Trip', 'Wi-Fi'])
    expect(pins(container)).toEqual([])
    await click(container.querySelector(`[data-note-key="note:${wifi}"] [data-note-menu]`)!)
    await waitFor(() => !!menuItem('Pin'), 'the menu')
    await click(menuItem('Pin')!)
    await waitFor(() => pins(container).length === 1, 'pinned')
    expect(pins(container)).toEqual([`note:${wifi}`])
    expect(titles(container)).toEqual(['Wi-Fi', 'Trip'])
    expect(isFavourite(await prefs(), 'note', wifi)).toBe(true)
    await type(search(container), 'ferry')
    await waitFor(() => titles(container).join() === 'Trip', 'the search alone')
    await type(search(container), '')
    await waitFor(() => pins(container).length === 1, 'pinned again')
    const button = container.querySelector<HTMLElement>(`[data-note-key="note:${wifi}"] [data-note-open]`)!
    button.focus()
    await key(button, 'p')
    await waitFor(() => pins(container).length === 0, 'unpinned')
    expect(titles(container)).toEqual(['Trip', 'Wi-Fi'])
    expect(isFavourite(await prefs(), 'note', wifi)).toBe(false)
  })

  it('Trash and restore: a pinned note leaves the wall in the Trash and is back after the restore', async () => {
    const wifi = await createNote({ title: 'Wi-Fi' })
    await createNote({ title: 'Other' })
    await pin('note', wifi)
    const { container } = await page()
    await waitFor(() => pins(container).length === 1, 'pinned')
    const trashed = await trashNote(wifi)
    await waitFor(() => titles(container).join() === 'Other', 'gone while in the Trash')
    await undoBatch(trashed.entry!.id)
    await waitFor(() => pins(container).length === 1, 'pinned again')
  })

  it('task notes are not pinnable: their rows have no menu', async () => {
    await createTask({ title: 'Task', description: 'a task note' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'task' }]))
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    expect(container.querySelector('[data-note-menu]')).toBeNull()
  })

  it('"Run on this note" and "Offline" (notes-in-routines): the menu lists the routines that run on a note', async () => {
    const id = await createNote({ title: 'Planning meeting' })
    await mutate('rule', 'r1', { name: 'Checkboxes to tasks', enabled: false, trigger: { kind: 'manual', on: 'note' }, condition: null, actions: null,
      steps: [{ id: 'a', kind: 'note_text', in: { of: { ref: 'trigger' } } }], position: 1, created_at: 1, deleted_at: null })
    await mutate('rule', 'r2', { name: 'On a task', enabled: false, trigger: { kind: 'manual' }, condition: null, actions: null,
      steps: [{ id: 'a', kind: 'notify', in: { text: { literal: 'x' } } }], position: 2, created_at: 1, deleted_at: null })
    const { container } = await render(<NotePage id={id} />)
    await waitFor(() => !!container.querySelector('[data-note-menu]'), 'the note menu')
    await click(container.querySelector('[data-note-menu]')!)
    await waitFor(() => !!document.querySelector('[data-note-run-routine]'), 'the routines')
    expect([...document.querySelectorAll('[data-note-run-routine]')].map((x) => x.getAttribute('data-note-run-routine'))).toEqual(['r1'])
  })

  it("the open note's own menu pins it", async () => {
    const id = await createNote({ title: 'Wi-Fi' })
    const { container } = await render(<NotePage id={id} />)
    await waitFor(() => !!container.querySelector('[data-note-menu]'), 'the note menu')
    await click(container.querySelector('[data-note-menu]')!)
    await waitFor(() => !!menuItem('Pin'), 'the menu')
    await click(menuItem('Pin')!)
    await waitFor(async () => isFavourite(await prefs(), 'note', id), 'pinned')
  })
})

describe('Unlinked', () => {
  it('orphan lists the standalone notes nothing links to, outgoing links ignored; linked: lists what links either way', async () => {
    const trip = await createNote({ title: 'Trip' })
    await createNote({ title: 'Ideas', description: `go on [Trip](?note=${trip})` })
    await createTask({ title: 'Book', description: `see [Trip](?note=${trip})` })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'note' }, { key: 'kind', value: 'task' }]))
    const { container } = await page()
    await waitFor(() => rows(container).length === 3, 'three rows')
    const field = container.querySelector<HTMLInputElement>('[data-note-search]')!
    await type(field, 'orphan ')
    await waitFor(() => titles(container).length === 1, 'the unlinked note')
    expect(titles(container)).toEqual(['Ideas'])
    await click(container.querySelector('[data-note-chip="orphan"] button')!)
    await type(field, 'linked:Trip ')
    await waitFor(() => titles(container).length === 2, 'what links to Trip')
    expect(titles(container).sort()).toEqual(['Book', 'Ideas'])
  })

  it('a stored Unlinked filter of an earlier version becomes the orphan chip', async () => {
    const trip = await createNote({ title: 'Trip' })
    await createNote({ title: 'Ideas', description: `go on [Trip](?note=${trip})` })
    localStorage.setItem(NOTE_FILTERS_KEY, JSON.stringify({ source: 'unlinked', projectId: null, labelId: null }))
    const { container } = await page()
    await waitFor(() => titles(container).length === 1, 'the unlinked note')
    expect(titles(container)).toEqual(['Ideas'])
    expect(container.querySelector('[data-note-chip="orphan"]')).not.toBeNull()
  })
})

describe('the row (notes-foglio D1)', () => {
  it('shows kind, title, time, two lines of text, where it lives and labels (notes-foglio D1)', async () => {
    await db.labels.put({ id: 'l-err', name: 'errand', color: '#0aa', position: 0, created_at: 0, deleted_at: null, _clock: {} })
    const p = await createProject({ name: 'Home' })
    await createTask({ title: 'Call the plumber', project_id: p, labels: ['l-err'], description: 'ask about the boiler' })
    await createTask({ title: 'Loose', description: 'no project' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'kind', value: 'task' }]))
    asList()
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    const row = container.querySelector('[data-note-key^="task:"][data-note-key]')!
    const plumber = [...rows(container)].find((r) => r.textContent?.includes('plumber'))!
    expect(plumber.querySelector('[data-note-place]')!.textContent).toBe('Home')
    expect(plumber.querySelector('[data-note-labels]')!.textContent).toContain('errand')
    expect(plumber.querySelector('time')).not.toBeNull()
    expect(plumber.querySelector('[data-note-preview]')!.textContent).toBe('ask about the boiler')
    expect(row.className).toContain('@container/note')
    const loose = [...rows(container)].find((r) => r.textContent?.includes('Loose'))!
    expect(loose.querySelector('[data-note-place]')!.textContent).toBe('Inbox')
  })

  it('while searching, the snippet follows the title on the same line', async () => {
    await createNote({ title: 'Trip', description: 'the ferry leaves at 7' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await type(container.querySelector<HTMLInputElement>('[data-note-search]')!, 'ferry')
    await waitFor(() => !!container.querySelector('[data-note-snippet] mark'), 'the snippet')
    expect(container.querySelector('[data-note-snippet]')!.parentElement!.querySelector('[data-note-title]')!.textContent).toBe('Trip')
  })
})

// The sort order (notes-sort, tasks 1.2 and 2.1).
describe('sorting the list', () => {
  const moreActions = () => document.querySelector<HTMLButtonElement>('[data-page-header] button[aria-label="More actions"]')!
  const sortItem = (by: string) => document.querySelector<HTMLElement>(`[data-notes-sort="${by}"]`)
  async function pick(by: string) {
    await click(moreActions())
    await waitFor(() => !!sortItem(by), 'the Sort items')
    await click(sortItem(by)!)
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
  }
  async function writeOne(title: string) {
    await mutateMany([await planNote({ title, description: title })])
  }

  it('By title and Reverse, picked with the keyboard; the order holds after a reload', async () => {
    for (const title of ['Week 10', 'Wi-Fi', 'Week 2', '']) await writeOne(title)
    const { container, unmount } = await page()
    await waitFor(() => rows(container).length === 4, 'four rows')
    await click(moreActions())
    await waitFor(() => !!sortItem('title'), 'the menu')
    expect(sortItem('changed')!.getAttribute('role')).toBe('menuitemradio')
    expect(sortItem('changed')!.getAttribute('aria-checked')).toBe('true')
    await key(document.activeElement!, 'End')
    expect(document.activeElement).toBe(sortItem('title'))
    await click(document.activeElement!) // Enter on a native button activates it
    await waitFor(() => titles(container)[0] === 'Week 2', 'A to Z')
    expect(titles(container)).toEqual(['Week 2', 'Week 10', 'Wi-Fi', 'Untitled note'])
    await pick('title')
    await waitFor(() => titles(container)[0] === 'Wi-Fi', 'Z to A')
    expect(titles(container)).toEqual(['Wi-Fi', 'Week 10', 'Week 2', 'Untitled note'])
    await click(moreActions())
    await waitFor(() => !!sortItem('title'), 'the menu')
    expect(sortItem('title')!.querySelector('[data-notes-sort-arrow]')!.getAttribute('data-notes-sort-arrow')).toBe('up')
    expect(sortItem('changed')!.querySelector('[data-notes-sort-arrow]')).toBeNull()
    await key(document.activeElement!, 'Escape')
    await unmount()
    const again = await page()
    await waitFor(() => titles(again.container)[0] === 'Wi-Fi', 'remembered')
  })

  it('Pinned notes keep their order and the others follow under A–Z', async () => {
    const wifi = await createNote({ title: 'Wi-Fi' })
    const packing = await createNote({ title: 'Packing list' })
    await createNote({ title: 'Zebra' })
    await createNote({ title: 'Apples' })
    await pin('note', wifi)
    await pin('note', packing)
    asList()
    const { container } = await page()
    await waitFor(() => groupTitles(container).join() === 'Pinned,Recent', 'the two groups')
    await pick('title')
    await waitFor(() => groupTitles(container).join() === 'Pinned,A–Z', 'A–Z')
    expect(titles(container)).toEqual(['Wi-Fi', 'Packing list', 'Apples', 'Zebra'])
  })

  it('Search ranks: words keep the search ranking, clearing them lists A to Z again', async () => {
    await writeOne('Ferry times')
    await mutateMany([await planNote({ title: 'Alpha', description: 'about the ferry' })])
    await writeOne('Beta')
    const { container } = await page()
    await waitFor(() => rows(container).length === 3, 'three rows')
    await pick('title')
    await waitFor(() => titles(container)[0] === 'Alpha', 'A to Z')
    await type(search(container), 'ferry')
    await waitFor(() => rows(container).length === 2, 'two results')
    expect(titles(container)).toEqual(['Ferry times', 'Alpha'])
    expect(groupTitles(container)).toEqual([])
    await type(search(container), '')
    await waitFor(() => rows(container).length === 3, 'the list again')
    expect(titles(container)).toEqual(['Alpha', 'Beta', 'Ferry times'])
  })

  it('Chips keep the sort: Created with "in: Renovation" lists newest created first', async () => {
    const reno = await createProject({ name: 'Renovation' })
    const created = Date.now()
    const first = await planNote({ title: 'First', project_id: reno }, created - 2000)
    await mutateMany([first])
    await mutateMany([await planNote({ title: 'Second', project_id: reno }, created - 1000)])
    await createNote({ title: 'Elsewhere' })
    // The first note is edited last: Last changed lists it first.
    await mutate('note', first.entityId, { description: 'edited' })
    localStorage.setItem(NOTE_TOKENS_KEY, JSON.stringify([{ key: 'in', id: reno, name: 'Renovation' }]))
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'the project notes')
    expect(titles(container)).toEqual(['First', 'Second'])
    await pick('created')
    await waitFor(() => titles(container)[0] === 'Second', 'newest created first')
  })

  it('Graph mode keeps the graph items in the menu, without Sort', async () => {
    await createNote({ title: 'One' })
    const { container, unmount } = await page()
    await act(async () => navigate({ view: 'notes', graph: true }))
    await waitFor(() => container.querySelector('[data-page="notes"]')?.getAttribute('data-notes-mode') === 'graph', 'Graph mode')
    await click(moreActions())
    await waitFor(() => !!document.querySelector('[data-notes-graph-show]'), 'the graph items')
    expect(sortItem('title')).toBeNull()
    // Back to the list before the next test: the route and the remembered mode outlive the render.
    await act(async () => navigate({ view: 'notes', graph: false }))
    unmount()
  })
})

// note-search-operators: "Title only", "Prefix without a value", "Either word".
describe('search operators', () => {
  const field = (root: ParentNode) => root.querySelector<HTMLInputElement>('[data-note-search]')!
  it('title: keeps the notes with the word in their title; ti offers title: without a chip', async () => {
    await createNote({ title: 'Wi-Fi wifi', description: 'home-5G' })
    await createNote({ title: 'Router', description: 'the wifi password' })
    await createNote({ title: 'Guests', description: 'wifi for guests' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 3, 'three rows')
    await act(async () => field(container).focus())
    await type(field(container), 'ti')
    await waitFor(() => [...container.querySelectorAll('[data-note-suggestions] [role="option"]')].some((o) => o.textContent?.includes('title:')), 'the title: suggestion')
    await type(field(container), 'title:wifi')
    await waitFor(() => rows(container).length === 1, 'one result')
    expect(titles(container)).toEqual(['Wi-Fi wifi'])
    expect(container.querySelector('[data-note-chip]')).toBeNull()
    await type(field(container), 'ferry OR wifi')
    await waitFor(() => rows(container).length === 3, 'either word')
  })

  it('a prefix without a value is a word', async () => {
    await createNote({ title: 'Trip', description: 'the ferry, title: page one' })
    await createNote({ title: 'Boat', description: 'the ferry' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 2, 'two rows')
    await type(field(container), 'title: ferry')
    await waitFor(() => rows(container).length === 1, 'one result')
    expect(titles(container)).toEqual(['Trip'])
  })
})

describe('templates (note-templates)', () => {
  // The sort tests end in Graph mode; these start on the list.
  beforeEach(() => navigate({ view: 'notes' }))
  it('"Mark offline": Use as template marks the note at once; the row says Template', async () => {
    const id = await createNote({ title: 'Meeting {{date}}', description: '## Notes' })
    const { container } = await page()
    await waitFor(() => rows(container).length === 1, 'one row')
    await click(container.querySelector(`[data-note-key="note:${id}"] [data-note-menu]`)!)
    await waitFor(() => !!menuItem('Use as template'), 'the menu')
    await click(menuItem('Use as template')!)
    await waitFor(async () => (await db.notes.get(id))?.template === true, 'marked')
    await waitFor(() => container.querySelector(`[data-note-key="note:${id}"] [data-note-state]`)?.textContent === 'Template', 'the Template word')
  })

  it('"Use from the open template": a new note opens and the template stays', async () => {
    const id = await createNote({ title: '1:1', description: '## How are things' })
    await mutate('note', id, { template: true })
    const { container } = await render(<NotePage id={id} />)
    await waitFor(() => !!container.querySelector('[data-note-use-template]'), 'Use template')
    await click(container.querySelector('[data-note-use-template]')!)
    await waitFor(async () => (await db.notes.toArray()).filter((n) => !n.deleted_at).length === 2, 'the copy')
    const copy = (await db.notes.toArray()).find((n) => n.id !== id)!
    expect(copy.title).toBe('1:1')
    expect(copy.template ?? false).toBe(false)
    expect((await db.notes.get(id))!.template).toBe(true)
  })

  it('"Keyboard": Shift+Q opens From template… with its field focused', async () => {
    await page()
    await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Q', shiftKey: true, bubbles: true })) })
    await waitFor(() => !!document.querySelector('[data-template-picker] input'), 'the picker')
    await waitFor(() => document.activeElement === document.querySelector('[data-template-picker] input'), 'focused')
  })
})
