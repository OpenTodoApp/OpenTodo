// @vitest-environment happy-dom
// The command palette (OpenSpec change search-and-command-palette, tasks 1.1, 2.1–2.3,
// 3.1, 4.1, 4.2 and 5.2).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { prepare, prepareQuery, matchPrepared } from '../../ui'
import { applyCatalog, t } from '../../lib/i18n/catalog'
import { labelOf, secondaryOf, type Entry } from './entries'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import { createPerson } from '../../lib/personActions'
import { setPeopleOn } from '../../lib/peoplePrefs'
import { recordPick } from '../../lib/pickRank'
import type { Person, Task, User } from '../../lib/types'
import { click, flush, key, render, type, waitFor } from '../../ui/test-utils'
import { registerListState, type ListState } from '../listActions'
import { navigate, parseRoute, routePath } from '../router'
import { Shell } from '../Shell'
import CommandPalette from './CommandPalette'
import { filterEntries, hasFilterTerm } from './filterEntries'
import { buildEntries, makeTaskEntry } from './index'
import { commands, type PaletteContext } from './registry'
import { noteComposerOpen } from '../notes/noteComposer'
import { parse } from '../../lib/filter'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => { vi.unstubAllGlobals() })

const palette = () => document.querySelector('[data-testid="command-palette"]')
const field = () => document.querySelector('input[aria-label="Search tasks, projects and commands"]') as HTMLInputElement
const options = () => [...document.querySelectorAll('[data-palette] [role="option"]')].map((o) => o.textContent ?? '')

const task = (over: Partial<Task>): Task => ({
  id: 't', title: 'Task', description: '', project_id: null, parent_id: null, priority: 4, due: null, labels: [], position: 0,
  created_at: 0, completed_at: null, deleted_at: null, estimate_minutes: null, recurrence: null, series_id: null, assignee_id: null, _clock: {}, ...over,
} as Task)

describe('opening (1.1)', () => {
  it('Ctrl+K from the Inbox and from a text field, ⌘+K, not in the notes editor; Escape closes', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<Shell user={user} onLogout={() => {}} />)
    await waitFor(() => !!document.querySelector('textarea[aria-label="Add a task"]'), 'the shell')
    const ev = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })
    await act(async () => { document.body.dispatchEvent(ev) })
    await waitFor(() => !!palette())
    expect(ev.defaultPrevented).toBe(true)
    await key(field(), 'Escape')
    await waitFor(() => !palette())

    const quick = document.querySelector('textarea[aria-label="Add a task"]') as HTMLTextAreaElement
    quick.focus()
    await key(quick, 'k', { metaKey: true })
    await waitFor(() => !!palette())
    await key(field(), 'Escape')
    await waitFor(() => !palette())

    const editor = document.createElement('div')
    editor.className = 'ProseMirror'
    editor.contentEditable = 'true'
    document.body.append(editor)
    const inEditor = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })
    await act(async () => { editor.dispatchEvent(inEditor) })
    // The handler runs synchronously: not preventing the key is the refusal; one turn lets a wrong opening show.
    await flush()
    expect(palette()).toBeNull()
    expect(inEditor.defaultPrevented).toBe(false)

    await act(async () => { (document.querySelector('[data-palette-button]') as HTMLButtonElement).click() })
    await waitFor(() => !!palette())
    await r.unmount()
  })
})

// people-search
describe('people', () => {
  it('lists a saved person with their face and opens their page, only while People is on', async () => {
    const { id } = await createPerson({ name: 'Marta Ferri', nickname: '', ways: [], about: 'Potter', remember: '' })
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field())
    // The Undo of adding her names her too, so a person is told by her face.
    const found = () => document.querySelector<HTMLElement>('[data-palette] [role="option"]:has([data-initials="MF"])')
    await type(field(), 'marta')
    await waitFor(() => options().some((o) => o.includes('Add “marta” as a task')), 'the results')
    expect(found()).toBeNull()
    expect(options().some((o) => o.includes('Go to People'))).toBe(false)
    await act(async () => { await setPeopleOn(true) })
    await type(field(), 'go to people')
    await waitFor(() => options().some((o) => o.includes('Go to People')), 'the command')
    await type(field(), 'marta')
    await waitFor(() => !!found(), 'the person')
    expect(found()!.textContent).toContain('Potter')
    await click(found()!)
    await waitFor(() => location.pathname === `/people/${id}`, 'her page')
    await r.unmount()
  })
})

describe('index (2.1)', () => {
  const entries = (tasks: Task[]) => buildEntries({ tasks, projects: [], labels: [], views: [], user: null })
  const finds = (q: string, label: string, secondary = '') => matchPrepared(prepareQuery(q), prepare(label, secondary), label.length).tier > 0
  // GitHub issue 2848: "Inbox" only for a task the Inbox lists.
  it('says Inbox only for an Inbox task, No project for one placed by a date, Someday or its parent', () => {
    const list = entries([
      task({ id: 'i', title: 'Loose' }),
      task({ id: 'd', title: 'Dated', due: { date: '2026-10-20' } } as Partial<Task>),
      task({ id: 's', title: 'Parked', start: 'someday' } as Partial<Task>),
      task({ id: 'p', title: 'Parent', due: { date: '2026-10-20' } } as Partial<Task>),
      task({ id: 'c', title: 'Child', parent_id: 'p' }),
      task({ id: 'x', title: 'Done', completed_at: 1 }),
    ])
    const where = (id: string) => list.find((e) => e.key === `task:${id}`)!.secondary!.split(' · ')[0]
    expect(where('i')).toBe('Inbox')
    for (const id of ['d', 's', 'c', 'x']) expect(where(id)).toBe('No project')
  })
  it('finds a task by its notes, "cafe" finds "Café", completed after open, deleted never', () => {
    const list = entries([
      task({ id: 'a', title: 'Call the dentist', description: 'Book an appointment for March' }),
      task({ id: 'b', title: 'Café with Ana', completed_at: 1 }),
      task({ id: 'c', title: 'Old', deleted_at: 1 }),
      task({ id: 'd', title: 'Open café' }),
    ])
    const dentist = list.find((e) => e.key === 'task:a')!
    expect(finds('appoint', dentist.label, dentist.secondary)).toBe(true)
    expect(finds('cafe', 'Café with Ana')).toBe(true)
    expect(list.map((e) => e.key)).toEqual(['task:a', 'task:d', 'task:b'])
    expect(list.find((e) => e.key === 'task:b')!.marker).toBe('completed')
  })
  it('shows a task\'s notes without Markdown signs, and still finds a link\'s address', () => {
    const [e] = entries([task({ id: 'm', title: 'Palette test', description: '## Plan\n\n**Call** [Marco](https://example.org/p)' })])
    expect(e.secondary).toContain('Plan Call Marco')
    expect(e.secondary).not.toMatch(/[#*[\]]|https/)
    expect(finds('example', e.label, `${e.secondary} ${e.keywords}`)).toBe(true)
  })
  it('finds a task by its origin id and title, from local data (task-origin 3.4)', () => {
    const [e] = entries([task({ id: 'o', title: 'Fix the login timeout', origin: { kind: 'issue', provider: 'linear', id: 'ENG-123', title: 'Login times out' } })])
    expect(finds('eng-123', e.label, e.secondary)).toBe(true)
    expect(finds('times out', e.label, e.secondary)).toBe(true)
    const [plain] = entries([task({ id: 'p', title: 'Fix the login timeout' })])
    expect(finds('eng-123', plain.label, plain.secondary)).toBe(false)
  })
  it('Search finds the full text of a title whose row shows a short address (inbox-row-polish D3)', () => {
    const [e] = entries([task({ id: 'u', title: 'Read https://example.com/a/very/long/path/that/does/not/fit/segmentsegmentsegmentsegment?ref=x' })])
    expect(finds('segmentsegment', e.label, e.secondary)).toBe(true)
    expect(e.label).toContain('https://example.com/a/very/long/path')
  })
  it('undecryptable rows are indexed by the shown text, never ciphertext', () => {
    const [e] = entries([task({ id: 'x', title: 'eyJjaXBoZXJ0ZXh0', description: 'eyJub3Rlcw', _e2ee: { raw: { title: 'eyJjaXBoZXJ0ZXh0' } } } as unknown as Partial<Task>)])
    expect(e.label).toBe('[Cannot decrypt]')
    expect(e.secondary).not.toContain('eyJ')
  })
  // people-search D1, D3
  it('finds a person by name, nickname, number and town, never by what to remember or by ciphertext', () => {
    const person = (over: object) => ({ id: 'm', name: 'Marta Ferri', nickname: 'Marti', about: 'Potter', remember: 'Allergic to nuts', gifts: 'A record', lives_in: 'Lisbon', ways: [{ kind: 'phone', label: '', value: '+39 02 5550 0142' }], position: 0, created_at: 0, deleted_at: null, _clock: {}, ...over }) as unknown as Person
    const list = buildEntries({ tasks: [], projects: [], labels: [], views: [], user: null, people: [person({ _e2ee: { wire: {}, raw: {} } }), person({ id: 'n', name: 'Nora Diaz', nickname: 'eyJuaWNr', about: 'Plumber', lives_in: 'eyJsaXZl', _e2ee: { raw: { nickname: 'eyJuaWNr', lives_in: 'eyJsaXZl' } } }), person({ id: 'g', name: 'Gone', deleted_at: 1 }), person({ id: 'x', name: 'eyJuYW1l', about: 'eyJhYm91dA', _e2ee: { raw: { name: 'eyJuYW1l' } } })] })
    const marta = list.find((e) => e.key === 'person:m')!
    const text = [secondaryOf(marta, false), marta.keywords].join(' ')
    expect(list).toHaveLength(3)
    for (const q of ['mart', 'marti', 'potter', '5550 0142', 'lisbon']) expect([q, finds(q, marta.label, text)]).toEqual([q, true])
    for (const q of ['nuts', 'record']) expect([q, finds(q, marta.label, text)]).toEqual([q, false])
    // One field this device cannot read hides that field, not the rest.
    const nora = list.find((e) => e.key === 'person:n')!
    expect([nora.secondary, nora.keywords]).toEqual(['Plumber', '+39 02 5550 0142'])
    const sealed = list.find((e) => e.key === 'person:x')!
    expect([sealed.label, sealed.secondary, sealed.keywords]).toEqual(['[Cannot decrypt]', undefined, undefined])
  })
  it('folds 5 000 tasks quickly', () => {
    const many = Array.from({ length: 5000 }, (_, i) => task({ id: `t${i}`, title: `Task number ${i} with a longer title`, description: 'some notes here' }))
    // The best of three runs: a busy machine (parallel test workers) only slows some.
    let best = Infinity
    for (let run = 0; run < 3 && best >= 500; run++) {
      const t0 = performance.now()
      const list = entries(many)
      list.forEach((e) => prepare(e.label, e.secondary))
      best = Math.min(best, performance.now() - t0)
    }
    expect(best).toBeLessThan(500)
  })
})

describe('filter entries (3.1)', () => {
  const tasks = [task({ id: 'm', title: 'Milk', labels: ['l1'], priority: 1 }), task({ id: 'n', title: 'Nails', labels: ['l1'], priority: 3 })]
  const ctx = { today: '2026-10-14', labels: [{ id: 'l1', name: 'errand', color: '#000', position: 0, created_at: 0, deleted_at: null, _clock: {} }], projects: [] }
  const te = makeTaskEntry([])
  it('@errand & p1 lists the matching task after "Open in Filter view"', () => {
    const out = filterEntries('@errand & p1', tasks, ctx as never, te)
    expect(out.map((e) => e.key)).toEqual(['filter:@errand & p1', 'task:m'])
  })
  it('a half-typed query and a plain search: nothing extra, no error', () => {
    expect(filterEntries('@errand &', tasks, ctx as never, te)).toEqual([])
    expect(filterEntries('search: milk', tasks, ctx as never, te)).toEqual([])
    expect(filterEntries('ren', tasks, ctx as never, te)).toEqual([])
    expect(hasFilterTerm(parse('search: x')!)).toBe(false)
  })
  it('the New view route carries the query, at its address and the one before views-and-display', () => {
    expect(parseRoute('/views/new?q=%40errand%20%26%20p1')).toEqual({ view: 'filter', q: '@errand & p1' })
    expect(parseRoute('/filter?q=%40errand%20%26%20p1')).toEqual({ view: 'filter', q: '@errand & p1' })
    expect(routePath({ view: 'filter', q: 'p1' })).toBe('/views/new?q=p1')
  })
})

function ctxFor(over: Partial<PaletteContext> = {}): PaletteContext {
  return { route: { view: 'inbox' }, user, today: '2026-10-14', list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false, ...over }
}
function listFor(t: Task, readOnly = false): ListState {
  return { rows: () => [t], columns: () => null, selected: () => t.id, select: () => {}, openId: () => null, open: () => {}, readOnly: () => readOnly, manual: () => false, focusQuickAdd: () => false, toggleComplete: async () => {} }
}

describe('registry (4.1, 4.2)', () => {
  it('Save filter as view only on the Filter view; Go to Upcoming navigates', () => {
    expect(commands(ctxFor()).some((c) => c.id === 'filter:save')).toBe(false)
    expect(commands(ctxFor({ route: { view: 'filter' }, filterQuery: 'p1' })).some((c) => c.id === 'filter:save')).toBe(true)
    navigate({ view: 'inbox' })
    commands(ctxFor()).find((c) => c.id === 'go:upcoming')!.run()
    expect(location.pathname).toBe('/upcoming')
  })
  it('Find in the sidebar asks the sidebar to open its field (sidebar-groups 3.3)', async () => {
    const { sidebarFind } = await import('../signals')
    const cmd = commands(ctxFor()).find((c) => c.id === 'app:sidebar-find')!
    expect(cmd.shortcut).toBe('g /')
    cmd.run()
    expect(sidebarFind.take('open')).toBe('open')
  })
  it('New project from a template opens the template dialog (template-library 4.4)', async () => {
    const before = (await import('../TemplateDialogHost')).templateRequests()
    commands(ctxFor()).find((c) => c.id === 'new:from-template')!.run()
    expect((await import('../TemplateDialogHost')).templateRequests()).toBe(before + 1)
  })
  it('Vim keybindings toggles the preference', async () => {
    const { isVimEnabled } = await import('../vim/prefs')
    commands(ctxFor({ vimEnabled: false })).find((c) => c.id === 'app:vim')!.run()
    expect(isVimEnabled()).toBe(true)
    commands(ctxFor({ vimEnabled: true })).find((c) => c.id === 'app:vim')!.run()
    expect(isVimEnabled()).toBe(false)
  })
  it('task commands: none without a selection, no writes for a read-only task, priority writes an op', async () => {
    expect(commands(ctxFor()).some((c) => c.id.startsWith('task:'))).toBe(false)
    const id = await createTask({ title: 'Report' })
    const t = (await db.tasks.get(id))!
    const ro = commands(ctxFor({ task: t, list: listFor(t, true) })).filter((c) => c.id.startsWith('task:')).map((c) => c.id)
    // Reading commands only: open it, and its Version history (task-panel-timeline D4).
    expect(ro).toEqual(['task:open', 'task:history'])
    await db.outbox.clear()
    await commands(ctxFor({ task: t, list: listFor(t) })).find((c) => c.id === 'task:p1')!.run()
    expect((await db.outbox.toArray()).map((o) => [o.field, o.value])).toEqual([['priority', 1]])
  })
})

describe('the box (2.2, 2.3, 5.2)', () => {
  it('ranks word prefix before fuzzy, lists context commands first when empty, and passes axe', async () => {
    const t = task({ id: 'sel', title: 'Selected one' })
    await db.tasks.put(t)
    const off = registerListState(listFor(t))
    await createTask({ title: 'Pre-sales call' })
    await createTask({ title: 'Renew passport' })
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => options().some((o) => o.includes('Open “Selected one”')))
    expect(options()[0]).toContain('Open “Selected one”')
    await type(field(), 'pas')
    await waitFor(() => options().some((o) => o.includes('Renew passport')))
    const labels = options()
    expect(labels.findIndex((o) => o.includes('Renew passport'))).toBeLessThan(labels.findIndex((o) => o.includes('Pre-sales')))
    const axe = (await import('axe-core')).default
    const res = await axe.run(document.querySelector('[data-testid="command-palette"]')!, { rules: { 'color-contrast': { enabled: false } } })
    expect(res.violations.map((v) => v.id)).toEqual([])
    off()
    await r.unmount()
  })

  // workspace-search-scope (#3209): the bar searches the current workspace; All workspaces searches them all.
  it('searches the current workspace only, and every workspace in All workspaces', async () => {
    const base = { icon: '', color: 'gray', role: 'owner', ownerId: 'u1' }
    await db.workspaces.bulkPut([{ id: 'w-home', name: 'Personal', default: true, ...base }, { id: 'w-work', name: 'Work', default: false, ...base }] as never[])
    await createTask({ title: 'Renew passport' })
    const away = await createTask({ title: 'Passport scan for HR' })
    await db.tasks.update(away, { workspace_id: 'w-work' })
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await type(field(), 'passport')
    await waitFor(() => options().some((o) => o.includes('Renew passport')), 'the Personal task')
    expect(options().some((o) => o.includes('Passport scan for HR'))).toBe(false)
    await r.unmount()
    await db.meta.put({ key: 'currentWorkspace', value: '*' })
    const all = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await type(field(), 'passport')
    await waitFor(() => options().some((o) => o.includes('Passport scan for HR') && o.includes('Work')), 'the Work task with its marker')
    await all.unmount()
  })

  it('a completed task comes after open ones even when it matches better (#2426)', async () => {
    const done = await createTask({ title: 'Passport' })
    await db.tasks.update(done, { completed_at: 1 })
    await createTask({ title: 'Renew the old passport photos' })
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await type(field(), 'passport')
    await waitFor(() => options().filter((o) => o.toLowerCase().includes('passport')).length >= 2, 'both tasks')
    const labels = options()
    expect(labels.findIndex((o) => o.includes('Renew the old passport photos'))).toBeLessThan(labels.findIndex((o) => o.startsWith('Passport')))
    await r.unmount()
  })

  it('a project picked before ranks first on a tie', async () => {
    const a = await createProject({ name: 'Garden A' })
    const b = await createProject({ name: 'Garden B' })
    await recordPick('palette', `project:${b}`)
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'garden')
    await waitFor(() => options().some((o) => o.includes('Garden A')))
    const labels = options()
    expect(labels.findIndex((o) => o.includes('Garden B'))).toBeLessThan(labels.findIndex((o) => o.includes('Garden A')))
    expect(a).toBeTruthy()
    await r.unmount()
  })

  it('picking a task opens its page and records the pick; clearLocalData removes it', async () => {
    const home = await createProject({ name: 'Home' })
    const sink = await createTask({ title: 'Fix the sink', project_id: home, })
    navigate({ view: 'inbox' })
    let closed = false
    const r = await render(<CommandPalette user={user} onClose={() => { closed = true }} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'fix the sink')
    await waitFor(() => options()[0]?.includes('Fix the sink'))
    await key(field(), 'Enter')
    await waitFor(() => closed)
    expect(location.pathname).toBe(`/task/${sink}`)
    await waitFor(async () => (await db.pickHistory.where('context').equals('palette').count()) > 0, 'the pick recorded')
    expect((await db.pickHistory.where('context').equals('palette').toArray()).length).toBe(1)
    const { clearLocalData } = await import('../../lib/db')
    await clearLocalData()
    expect(await db.pickHistory.count()).toBe(0)
    await r.unmount()
  })
})

describe('empty box order (2.2)', () => {
  it('context commands come before recent picks', async () => {
    const id = await createTask({ title: 'Picked before' })
    await recordPick('palette', `task:${id}`)
    const t = task({ id: 'sel2', title: 'Selected two' })
    await db.tasks.put(t)
    const off = registerListState(listFor(t))
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => options().some((o) => o.includes('Picked before')) && options().some((o) => o.includes('Selected two')))
    const o = options()
    expect(o.findIndex((x) => x.includes('Open “Selected two”'))).toBeLessThan(o.findIndex((x) => x.includes('Picked before')))
    off()
    await r.unmount()
  })
})

describe('commands on ticked tasks (bulk-edit 6.3)', () => {
  it('with three ticked, "Complete 3 tasks" acts on all of them and single-task commands are hidden', async () => {
    const ids = [await createTask({ title: 'a' }), await createTask({ title: 'b' }), await createTask({ title: 'c' })]
    const t = (await db.tasks.get(ids[0]))!
    const list = { ...listFor(t), ticked: () => ids }
    const cmds = commands(ctxFor({ task: t, list }))
    expect(cmds.some((c) => c.id.startsWith('task:'))).toBe(false)
    await cmds.find((c) => c.id === 'sel:complete')!.run()
    for (const id of ids) expect((await db.tasks.get(id))!.completed_at).not.toBeNull()
    expect(cmds.find((c) => c.id === 'sel:complete')!.label).toBe('Complete 3 tasks')
  })
})

describe('sections and shortcuts from the registry (ux-overhaul 6.4, 6.5)', () => {
  const headings = () => [...document.querySelectorAll('[data-palette] [role="presentation"]')].map((h) => h.textContent ?? '')

  it('shows q beside "Quick add a task" as a keycap at the row\'s end, from the registry (palette-quick-add D5)', async () => {
    const { keysOf } = await import('../../lib/shortcuts')
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'quick add')
    await waitFor(() => options().some((o) => o.includes('Quick add a task')))
    const row = [...document.querySelectorAll('[data-palette] [role="option"]')].find((o) => o.textContent?.includes('Quick add a task'))!
    expect(keysOf('list.quick-add')).toBe('q')
    expect(row.querySelector('[data-shortcut-keys]')!.textContent).toBe('Q')
    // Not repeated in the secondary line.
    expect(row.textContent).toBe('Quick add a taskQ')
    await r.unmount()
  })

  it('a sequence reads as keycaps with "then"; the selected task is named in the field (palette-quick-add D5)', async () => {
    const t = task({ id: 'sel', title: 'Call the plumber about the boiler' })
    await db.tasks.put(t)
    const off = registerListState(listFor(t))
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-palette-context]'), 'the list context')
    expect(document.querySelector('[data-palette-context]')!.textContent).toBe('Call the plumber about the boiler')
    await type(field(), 'go to upco')
    await waitFor(() => options().some((o) => o.includes('Go to Upcoming')))
    const row = [...document.querySelectorAll('[data-palette] [role="option"]')].find((o) => o.textContent?.includes('Go to Upcoming'))!
    expect([...row.querySelectorAll('[data-shortcut-keys] kbd')].map((k) => k.textContent)).toEqual(['G', 'U'])
    expect(row.querySelector('[data-shortcut-keys]')!.textContent).toBe('GthenU')
    expect(document.querySelector('[data-overlay="dialog"]')!.getAttribute('data-placement')).toBe('palette')
    off()
    await r.unmount()
  })

  it('groups results under Tasks, Projects, Labels, Filters, Commands and Settings', async () => {
    await createProject({ name: 'Garden' })
    await createTask({ title: 'Garden hose' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'garden')
    await waitFor(() => options().some((o) => o.includes('Garden hose')) && options().some((o) => o === 'Garden' || o.startsWith('Garden')))
    const h = headings()
    expect(h).toContain('Tasks')
    expect(h).toContain('Projects')
    await type(field(), 'settings')
    await waitFor(() => headings().includes('Settings') && headings().includes('Commands'))
    await r.unmount()
  })

  it('each group has one heading, right above its own rows, while typing on (issue #1183)', async () => {
    // Ranked alone, these interleave: the prefix matches of each kind, then the word matches of each.
    await createTask({ title: 'Garden chairs' })
    await createProject({ name: 'Garden' })
    await createTask({ title: 'Water the garden' })
    await createProject({ name: 'Backyard garden' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    const rows = () => [...document.querySelectorAll('[data-palette] [role="listbox"] > li:not([data-more])')]
      .map((li) => (li.getAttribute('role') === 'option' ? 'option' : `# ${li.textContent}`))
    for (const q of ['gar', 'gard', 'garden']) {
      await type(field(), q)
      await waitFor(() => options().some((o) => o.includes('Water the garden')) && options().some((o) => o.includes('Backyard garden')), `results for "${q}"`)
      const list = rows()
      const heads = list.filter((x) => x.startsWith('# '))
      expect(new Set(heads).size).toBe(heads.length)
      // Every heading sits directly above a row of its group, never above another heading.
      list.forEach((x, i) => { if (x.startsWith('# ')) expect(list[i + 1]).toBe('option') })
      const group = (name: string) => {
        const from = list.indexOf(`# ${name}`) + 1
        const to = list.findIndex((x, i) => i >= from && x.startsWith('# '))
        return list.slice(from, to < 0 ? undefined : to).length
      }
      expect(group('Tasks')).toBe(2)
      expect(group('Projects')).toBe(2)
    }
    await r.unmount()
  })

  it('an empty box lists recent picks under "Recent", from the pick history', async () => {
    const id = await createTask({ title: 'Picked again' })
    await recordPick('palette', `task:${id}`)
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => options().some((o) => o.includes('Picked again')))
    expect(headings()[0]).toBe('Recent')
    await r.unmount()
  })
})

describe('Notes in search (notes-overview 4.7)', () => {
  const optionEls = () => [...document.querySelectorAll<HTMLElement>('[data-palette] [role="option"]')]
  const optionWith = (text: string) => optionEls().find((o) => o.textContent?.includes(text))
  const groupHeadings = () => [...document.querySelectorAll('[data-palette] [role="presentation"]')].map((h) => h.textContent ?? '')

  it('finds a standalone note by a word in its body, with the snippet marked, and picking it opens /notes/<id>; no request is made', async () => {
    const { mutate } = await import('../../lib/ops')
    await mutate('note', 'n-trip', { title: 'Trip', description: 'Take the **Ferry** at nine, then the bus' })
    const fetchSpy = vi.fn(async () => new Response('{}', { status: 404 }))
    vi.stubGlobal('fetch', fetchSpy)
    navigate({ view: 'inbox' })
    let closed = false
    const r = await render(<CommandPalette user={user} onClose={() => { closed = true }} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'ferry')
    await waitFor(() => !!optionWith('Trip'), 'the note under Notes')
    const row = optionWith('Trip')!
    expect(row.querySelector('[data-snippet] mark')?.textContent).toBe('Ferry')
    expect(row.querySelector('[data-snippet]')!.textContent).toContain('at nine')
    expect(groupHeadings()).toContain('Notes')
    expect(fetchSpy).not.toHaveBeenCalled()
    await act(async () => { row.click() })
    await waitFor(() => closed)
    expect(location.pathname).toBe('/notes/n-trip')
    await r.unmount()
  })

  it('a project note is listed as a project note, a task found by its notes gains the snippet, deleted notes never', async () => {
    const { mutate } = await import('../../lib/ops')
    const reno = await createProject({ name: 'Renovation' })
    await mutate('project', reno, { description: 'Ask the city about the permit' })
    await createTask({ title: 'Call the office', description: 'Bring the permit forms' })
    await mutate('note', 'n-old', { title: 'Old permit', description: 'gone', deleted_at: Date.now() })
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'pérmit')
    await waitFor(() => !!optionWith('project note') && !!optionWith('Call the office')?.querySelector('[data-snippet]'), 'the project note and the task snippet')
    expect(optionWith('project note')!.textContent).toContain('Renovation')
    expect(optionWith('project note')!.querySelector('[data-snippet] mark')?.textContent).toBe('permit')
    expect(optionWith('Call the office')!.querySelector('[data-snippet] mark')?.textContent).toBe('permit')
    // The task keeps its place among the tasks, before the Notes section.
    const els = optionEls()
    expect(els.indexOf(optionWith('Call the office')!)).toBeLessThan(els.indexOf(optionWith('project note')!))
    expect(optionWith('Old permit')).toBeUndefined()
    await act(async () => { optionWith('project note')!.click() })
    await waitFor(() => location.pathname === `/project/${reno}`)
    await r.unmount()
  })

  it('"Go to Notes" is listed with g e and opens the page; "New note" opens the composer over the screen', async () => {
    navigate({ view: 'inbox' })
    const r = await render(<CommandPalette user={user} onClose={() => {}} showShortcuts={() => {}} />)
    await waitFor(() => !!field(), 'the search field')
    await type(field(), 'notes')
    await waitFor(() => !!optionWith('Go to Notes'), 'the command')
    expect(optionWith('Go to Notes')!.textContent).toContain('GthenE')
    await act(async () => { optionWith('Go to Notes')!.click() })
    await waitFor(() => location.pathname === '/notes')
    await r.unmount()
    const base: PaletteContext = { route: { view: 'inbox' }, user, today: '2026-10-31', list: null, filterQuery: null, query: '', vimEnabled: false, showShortcuts: () => {}, focusQuickAdd: () => false }
    expect(commands(base).find((c) => c.label === 'Go to Notes')?.shortcut).toBe('g e')
    navigate({ view: 'inbox' })
    await commands(base).find((c) => c.label === 'New note')!.run()
    expect(location.pathname).toBe('/')
    expect(noteComposerOpen()).toBe(true)
  })
})

describe('palette matching in a right-to-left language (arabic-rtl D5)', () => {
  it('matches "Open Plan" although Arabic isolates the value', () => {
    applyCatalog('ar', 'ar', {})
    try {
      const e: Entry = { kind: 'command', key: 'k', label: t('{title}', { title: 'Open Plan' }), secondary: t('{p}', { p: 'Work' }), run: () => {} }
      expect(e.label).toContain('\u2068')
      expect(labelOf(e)).toBe('Open Plan')
      expect(secondaryOf(e, false)).toBe('Work')
      expect(matchPrepared(prepareQuery('Open Plan'), prepare(labelOf(e)), labelOf(e).length).tier).toBe(3)
    } finally {
      applyCatalog('en', 'en', {})
    }
  })
})
