// @vitest-environment happy-dom
// The native quick-add sheet's view and intent (native-quick-add 1.2, 1.3), over the channel
// and a real local database: the preview has the web sheet's chips and tokens, a tool's option
// says what to put where, a dismissed chip stays words, and the intent adds the task the web
// sheet adds (with the list's defaults, pasted lines as one batch, an empty title refused).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta } from '../../lib/db'
import { createProject, resetDeviceId } from '../../lib/ops'
import { createSection } from '../../lib/sections'
import { render, waitFor } from '../../ui/test-utils'
import { ShellChannelGate } from '../ShellChannelGate'
import { parse } from '../../lib/nlp'
import { takeQuickAddDraft } from '../../lib/shellActions'
import { onQuickAddSheetRequest } from '../QuickAddSheet'
import type { ShellChannelMessage, ShellIntentResult, ShellQuickAddPreview } from '../../generated/bridge'

let sent: ShellChannelMessage[] = []
let port: { postMessage: (json: string) => void; onmessage: ((e: { data: string }) => void) | null }
let n = 0

function asShell(schema = 1) {
  window.opentodoShell = { bridge: 1, platform: 'android', app: '1.17.0', capabilities: ['surfaces'], schema }
  port = { postMessage: (json) => void sent.push(JSON.parse(json) as ShellChannelMessage), onmessage: null }
  window.opentodoShellChannel = port
}
const fromShell = (m: Record<string, unknown>) => port.onmessage!({ data: JSON.stringify({ v: 2, ...m }) })
const answerTo = (id: string) => sent.find((m) => m.id === id && m.kind === 'answer')

async function open() {
  await render(<ShellChannelGate />)
  await waitFor(() => typeof port.onmessage === 'function' && sent.some((m) => m.kind === 'event' && m.name === 'ready'), 'ready')
}
async function ask(text: string, extra: Record<string, unknown> = {}): Promise<ShellQuickAddPreview> {
  const id = `q${++n}`
  fromShell({ id, kind: 'query', name: 'quick-add', args: { text, caret: text.length, route: '/', ...extra } })
  await waitFor(() => !!answerTo(id), `the preview of “${text}”`)
  return answerTo(id)!.data as unknown as ShellQuickAddPreview
}
async function add(args: Record<string, unknown>): Promise<ShellChannelMessage> {
  const id = `a${++n}`
  fromShell({ id, kind: 'intent', name: 'quick-add', args })
  await waitFor(() => !!answerTo(id), 'the add')
  return answerTo(id)!
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 4, 8, 0))
  await db.delete()
  await db.open()
  resetDeviceId()
  await setMeta('userId', 'u1')
  sent = []
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete window.opentodoShell
  delete window.opentodoShellChannel
})

describe('the quick-add view and intent', () => {
  it('previews a line with the web sheet’s chips, tints and tools', async () => {
    const home = await createProject({ name: 'Home' })
    asShell()
    await open()
    const text = 'Call Sam tomorrow 9 p1 #Home'
    const view = await ask(text)
    expect(view.parsing).toBe(true)
    const ref = parse(text, { today: '2026-12-04', languages: ['en'], projects: [{ id: home, name: 'Home' }] })
    expect(view.chips.map((c) => c.kind)).toEqual(ref.chips.map((c) => c.kind))
    expect(view.spans.length).toBeGreaterThanOrEqual(ref.chips.length)
    expect(view.chips.find((c) => c.kind === 'project')?.text).toBe('Home')
    // A dated line offers no dashed dates; each tool says what to put where.
    expect(view.dates).toEqual([])
    const project = view.tools.find((t) => t.id === 'project')!
    const p = ref.chips.find((c) => c.kind === 'project')!.spans[0]
    expect(project.range).toEqual({ start: p.start, end: p.end })
    expect(project.options.find((o) => o.label === 'Home')?.insert).toBe('#Home')
    const priority = view.tools.find((t) => t.id === 'priority')!
    expect(priority.options.map((o) => o.insert?.trim())).toEqual(['p1', 'p2', 'p3', 'p4'])
    // An undated line offers the dashed days, each the whole line with its words.
    const plain = await ask('Water the plants')
    expect(plain.dates.map((d) => d.id)).toEqual(['today', 'tomorrow', 'next-week'])
    expect(plain.dates[1].line).toBe('Water the plants tomorrow')
    // Each span in its chip's colour; the dashed Project and Label chips while the line has neither (native-lists-polish D7).
    const colour = (kind: string) => view.spans.find((s) => s.kind === kind)?.color
    expect(colour('due')).toMatch(/^#[0-9a-f]{6}$/i)
    expect(colour('priority')).toMatch(/^#[0-9a-f]{6}$/i)
    expect(colour('due')).not.toBe(colour('priority'))
    expect(view.placeholders?.map((p) => p.tool)).toEqual(['label'])
    expect(plain.placeholders?.map((p) => p.tool)).toEqual(['project', 'label'])
  })

  it('offers the reminder tool after the date to a shell that knows it, each preset the line with its words', async () => {
    asShell(2)
    await open()
    const view = await ask('Call the plumber tomorrow 17:00')
    expect(view.tools.map((t) => t.id)).toEqual(['date', 'reminder', 'priority', 'project', 'label'])
    const reminder = view.tools.find((t) => t.id === 'reminder')!
    expect(reminder.label).toBe('Reminder')
    expect(reminder.options.map((o) => o.label)).toEqual(['At due time', '15 min before', '1 hour before', '1 day before', 'Tomorrow 09:00', 'Custom…'])
    const hour = reminder.options.find((o) => o.label === '1 hour before')!
    expect(hour.line).toBe('Call the plumber tomorrow 17:00 remind me 1 hour before')
    expect(hour.caret).toBe(hour.line!.length)
    expect(reminder.options.at(-1)!.line).toBe('Call the plumber tomorrow 17:00 remind me ')
    // The picked line reads back with its reminder chip; without a due only the moment is offered.
    const picked = await ask(hour.line!)
    expect(picked.chips.find((c) => c.kind === 'reminder')?.text).toBe('1 hour before')
    expect(picked.tools.find((t) => t.id === 'reminder')!.options.find((o) => o.id === hour.id)!.line).toBe(hour.line)
    const plain = await ask('Call the plumber')
    expect(plain.tools.find((t) => t.id === 'reminder')!.options.map((o) => o.id)).toEqual(['tomorrow', 'custom'])
  })

  it('leaves the reminder tool out for a shell of contract version 1, which would refuse it', async () => {
    asShell(1)
    await open()
    const view = await ask('Call the plumber tomorrow 17:00')
    expect(view.tools.map((t) => t.id)).toEqual(['date', 'priority', 'project', 'label'])
  })

  it('adds a section’s task to that section, unless the line names another project', async () => {
    const home = await createProject({ name: 'Home' })
    await createProject({ name: 'Work' })
    const errands = await createSection(home, 'Errands')
    asShell()
    await open()
    const route = `/project/${home}`
    await add({ line: { text: 'Buy stamps', caret: 10, route, section: `section:${errands}` } })
    await add({ line: { text: 'Send the form #Work', caret: 19, route, section: `section:${errands}` } })
    await add({ line: { text: 'Water the plants', caret: 16, route, section: 'section:' } })
    const byTitle = async (title: string) => (await db.tasks.toArray()).find((t) => t.title === title)!
    expect(await byTitle('Buy stamps')).toMatchObject({ project_id: home, section_id: errands })
    expect((await byTitle('Send the form')).section_id ?? null).toBeNull()
    expect((await byTitle('Water the plants')).section_id ?? null).toBeNull()
  })

  it('keeps a dismissed chip as words, adds with the list’s defaults, and refuses an empty title', async () => {
    const home = await createProject({ name: 'Home' })
    asShell()
    await open()
    const text = 'Read Friday notes'
    const first = await ask(text)
    const due = first.chips.find((c) => c.kind === 'due')!
    const dismissed = due.spans
    expect((await ask(text, { dismissed })).chips.some((c) => c.kind === 'due')).toBe(false)

    const r = await add({ line: { text, caret: text.length, route: `/project/${home}`, dismissed } })
    expect((r.data as unknown as ShellIntentResult).undo).toBeTruthy()
    const task = (await db.tasks.toArray()).find((t) => t.title === 'Read Friday notes')!
    expect(task.due ?? null).toBeNull()
    expect(task.project_id).toBe(home)

    await add({ line: { text: 'Buy stamps p2', caret: 13, route: '/today' } })
    const stamps = (await db.tasks.toArray()).find((t) => t.title === 'Buy stamps')!
    expect(stamps.priority).toBe(2)
    expect(stamps.due?.date).toBe('2026-12-04')

    const refused = await add({ line: { text: 'p1 tomorrow', caret: 11, route: '/' } })
    expect(refused.error?.code).toBe('invalid')
  })

  it('reads a spoken line as speech and leaves a typed one as it is (capture-everywhere D2)', async () => {
    asShell()
    await open()
    await add({ line: { text: 'remind me to rotate tires priority two', route: '/today', spoken: true } })
    const tires = (await db.tasks.toArray()).find((t) => t.title === 'rotate tires')!
    expect(tires.priority).toBe(2)

    await add({ line: { text: 'remind me to breathe', route: '/today' } })
    expect((await db.tasks.toArray()).some((t) => t.title === 'remind me to breathe')).toBe(true)
  })

  it('adds pasted lines as one batch with one Undo', async () => {
    asShell()
    await open()
    const r = await add({ line: { text: '', caret: 0, route: '/' }, lines: ['Eggs', 'Milk p1', 'Bread'] })
    expect((r.data as unknown as ShellIntentResult).message).toBe('3 tasks added')
    const titles = (await db.tasks.toArray()).map((t) => t.title).sort()
    expect(titles).toEqual(['Bread', 'Eggs', 'Milk'])
  })

  it('hands the line to the web sheet for More options', async () => {
    asShell()
    await open()
    const opened = vi.fn()
    const off = onQuickAddSheetRequest(opened)
    // A chip dismissed in the native sheet stays words in the web sheet (the device check's 3.2 row 7).
    const r = await add({ line: { text: 'Read Friday notes', caret: 17, route: '/', dismissed: [{ start: 5, end: 11 }] }, open: true })
    expect(r.error).toBeUndefined()
    expect(opened).toHaveBeenCalledOnce()
    expect(takeQuickAddDraft()).toEqual({ text: 'Read Friday notes', dismissed: [{ start: 5, end: 11, text: 'Friday' }] })
    expect(await db.tasks.count()).toBe(0)
    off()
  })
})
