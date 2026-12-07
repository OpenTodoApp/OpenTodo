// @vitest-environment happy-dom
// The project note (OpenSpec change project-notes, tasks 4.1-4.4): rendered at
// the top of the project, "Add a note" in the project menu for editors and nothing
// for viewers on an empty note, Shift+P opens the editor and Esc returns, folding per device, and a
// note above the board too.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../lib/db'
import { createProject, resetDeviceId, updateProject } from '../lib/ops'
import { saveViewMode } from '../lib/sections'
import { click, key, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const note = (root: ParentNode) => root.querySelector('[data-project-note]')

describe('project note', () => {
  it('renders the note above the list and the board', async () => {
    const p = await createProject({ name: 'Trip' })
    await updateProject(p, { description: '## Packing\n\n- [ ] Passport' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.textContent?.includes('Packing') ?? false)
    await r.unmount()
    await saveViewMode(p, 'board')
    const b = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(b.container)?.textContent?.includes('Packing') ?? false)
    await b.unmount()
  })

  it('offers "Add a note" in the project menu to an editor, never as a row, and nothing to a viewer on an empty note (header-diet)', async () => {
    const p = await createProject({ name: 'Empty' })
    let r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    const menu = () => r.container.querySelector<HTMLElement>('[data-page-header] button[aria-label="Project menu"]')
    await waitFor(() => !!menu())
    expect(note(r.container)).toBeNull()
    await click(menu()!)
    const add = () => document.querySelector<HTMLElement>('[data-menu-label="Add a note"]')
    await waitFor(() => !!add())
    await click(add()!)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'editing')
    await r.unmount()
    await db.memberships.put({ projectId: p, role: 'viewer', ownerId: 'someone', members: [] })
    r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => r.container.querySelector('[data-list-page]') !== null)
    await waitFor(() => note(r.container) === null)
    await r.unmount()
  })

  it('Shift+P opens the editor in place; Esc closes it with the note kept', async () => {
    const p = await createProject({ name: 'Keys' })
    await updateProject(p, { description: 'Remember the keys' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    await key(document.body, 'P', { shiftKey: true })
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'editing')
    await waitFor(() => !!r.container.querySelector('[data-project-note] [role="textbox"]'))
    const box = r.container.querySelector<HTMLElement>('[data-project-note] [role="textbox"]')!
    await key(box, 'Escape')
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    expect(note(r.container)!.textContent).toContain('Remember the keys')
    await r.unmount()
  })

  it('folds a long note per device', async () => {
    const p = await createProject({ name: 'Long' })
    await updateProject(p, { description: Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`).join('\n\n') })
    // happy-dom lays nothing out: report a tall body so the fold applies.
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight')
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get() { return 600 } })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'folded')
    await click([...r.container.querySelectorAll('button')].find((b) => b.textContent === 'Show more')!)
    await waitFor(() => note(r.container)?.getAttribute('data-project-note') === 'open')
    expect(await getMeta(`project-note-folded:${p}`, true)).toBe(false)
    if (desc) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', desc)
    await r.unmount()
  })

  // copy-code-block: a code block takes no slot in the note's corner. Its Copy button
  // sits at the block's own corner, so a note with no controls reserves no room for it.
  it("a code block's Copy button sits at the block's own corner", async () => {
    const p = await createProject({ name: 'Deploy' })
    await updateProject(p, { description: 'Run:\n\n```bash\nmake dev\n```' })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => !!r.container.querySelector('[data-project-note] [data-code-copy]'))
    const frame = r.container.querySelector<HTMLElement>('[data-project-note] .notes-frame')!
    // Nothing to make room for: the block keeps the note's full width and the button
    // ends where the block does.
    expect(frame.getAttribute('data-corner')).toBeNull()
    expect(frame.style.getPropertyValue('--notes-corner')).toBe('')
    await r.unmount()
  })

  // note-outline "Read-only": a viewer's rendered note has the Outline button too.
  it('a viewer chooses a heading in the outline: focus moves to it and the note stays read-only', async () => {
    const p = await createProject({ name: 'Brief' })
    await updateProject(p, { description: '# Goals\n\nShip it\n\n## Budget\n\nSmall\n\n## Team\n\nFour people' })
    await db.memberships.put({ projectId: p, role: 'viewer', ownerId: 'someone', members: [] })
    const r = await render(<TaskListView route={{ view: 'project', id: p }} />)
    await waitFor(() => !!r.container.querySelector('[data-project-note] [data-outline-open]'))
    await click(r.container.querySelector('[data-project-note] [data-outline-open]')!)
    await waitFor(() => document.querySelectorAll('[data-outline-item]').length === 3)
    await click(document.querySelectorAll<HTMLElement>('[data-outline-item]')[2])
    await waitFor(() => document.activeElement?.textContent === 'Team')
    expect(document.activeElement!.getAttribute('data-heading-level')).toBe('2')
    expect(r.container.querySelector('[data-project-note] [role="textbox"]')).toBeNull()
    await r.unmount()
  })
})
