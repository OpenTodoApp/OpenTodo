// @vitest-environment happy-dom
// Section menu (labels-and-menus 3.1): the delete confirmation names the open tasks
// that move to "No section", and Cancel changes nothing.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../lib/db'
import { createSection, setSectionStyle } from '../lib/sections'
import { loadCatalogue } from '../ui'
import { click, key, render, type, waitFor } from '../ui/test-utils'
import { AddSection, SectionHeader, sectionMenuGroups } from './Sections'
import { requestSection } from '../lib/surfaceRequests'
import { act } from 'react'

beforeEach(async () => { await db.delete(); await db.open() })

describe('section menu', () => {
  it('offers only the moves that can happen, without a disabled item, and keeps delete last', () => {
    const noop = { rename: () => {}, move: () => {}, remove: () => {} }
    const items = sectionMenuGroups('Doing', { first: true, last: false, layout: 'board', count: 0 }, noop).flatMap((g) => g.items)
    expect(items.map((i) => i.label)).toEqual(['Rename', 'Move right', 'Delete section'])
    expect(items.some((i) => i.disabled)).toBe(false)
  })

  it('shows the open-task count and Cancel leaves the section in place', async () => {
    const id = await createSection('p1', 'Doing')
    const section = (await db.sections.get(id))!
    const r = await render(<SectionHeader section={section} count={2} layout="list" editable first last={false} />)
    await click(r.container.querySelector('button[aria-label="Section menu for Doing"]')!)
    await waitFor(() => !!document.querySelector('[data-menu-label="Delete section…"]'), 'the section menu')
    const del = [...document.querySelectorAll('[data-menu-label]')].find((e) => e.getAttribute('data-menu-label') === 'Delete section…') as HTMLElement
    await click(del)
    await waitFor(() => !!document.querySelector('[role="alertdialog"]'), 'the confirmation')
    const dialog = document.querySelector('[role="alertdialog"]')!
    expect(dialog.textContent).toContain('Its 2 open tasks move to “No section”')
    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!)
    await waitFor(() => document.querySelector('[role="alertdialog"]') === null, 'the confirmation closed')
    expect((await db.sections.get(id))?.deleted_at ?? null).toBeNull()
    await r.unmount()
  })
})

// section-delete-key (#3118): Delete on the focused heading asks as the menu's Delete section… does.
describe('Delete on a focused section heading', () => {
  const dialog = () => document.querySelector('[role="alertdialog"]')
  const button = (label: string) => [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === label)!

  it('opens the confirmation; Cancel keeps the section, Delete section deletes it', async () => {
    const id = await createSection('p1', 'Doing')
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={2} layout="list" editable first last={false} />)
    const trigger = r.container.querySelector<HTMLButtonElement>('button[aria-label="Section menu for Doing"]')!
    await key(trigger, 'Delete')
    await waitFor(() => !!dialog(), 'the confirmation')
    expect(dialog()!.textContent).toContain('Delete section “Doing”?')
    expect(dialog()!.textContent).toContain('Its 2 open tasks move to “No section”')
    await click(button('Cancel'))
    await waitFor(() => dialog() === null, 'the confirmation closed')
    expect((await db.sections.get(id))?.deleted_at ?? null).toBeNull()
    await key(trigger, 'Backspace')
    await waitFor(() => !!dialog(), 'the confirmation again')
    await click(button('Delete section'))
    await waitFor(async () => !!(await db.sections.get(id))?.deleted_at, 'the section deleted')
    await r.unmount()
  })

  it('does nothing for a viewer', async () => {
    const id = await createSection('p1', 'Doing')
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="list" editable={false} first last={false} />)
    await key(r.container.querySelector('[data-section-heading]')!, 'Delete')
    expect(dialog()).toBeNull()
    await r.unmount()
  })
})

// section-to-task (#3011): "Turn into task" only while the section has no open task.
describe('Turn into task', () => {
  const noop = { rename: () => {}, move: () => {}, remove: () => {}, toTask: () => {} }
  const section = { id: 's1', name: 'Call the plumber', project_id: '', position: 0, created_at: 0, deleted_at: null, _clock: { ts: 0, device: 'd' } } as never
  const labels = (count: number) => sectionMenuGroups('Call the plumber', { first: true, last: true, layout: 'list', count }, { ...noop, section }).flatMap((g) => g.items).map((i) => i.label)

  it('is offered for an empty section, before Delete', () => {
    expect(labels(0)).toEqual(['Rename', 'Appearance', 'Turn into task', 'Delete section'])
  })

  it('is not offered while the section has open tasks', () => {
    expect(labels(1)).not.toContain('Turn into task')
  })
})

// Section colour and icon (icons-and-section-style, sections-and-boards "Section colour and icon").
describe('section style', () => {
  it('offers Appearance after Rename (menus-one-order)', () => {
    const noop = { rename: () => {}, move: () => {}, remove: () => {} }
    const section = { id: 's1', name: 'Doing', project_id: 'p1', position: 0, created_at: 0, deleted_at: null, _clock: { ts: 0, device: 'd' } } as never
    const items = sectionMenuGroups('Doing', { first: true, last: false, layout: 'list', count: 0 }, { ...noop, section }).flatMap((g) => g.items)
    expect(items.map((i) => i.label)).toEqual(['Rename', 'Appearance', 'Move down', 'Delete section'])
  })

  it('a keyboard user picks the rocket icon by typing, and focus returns to the menu trigger', async () => {
    await loadCatalogue()
    const id = await createSection('p1', 'Doing')
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="list" editable first last={false} />)
    const trigger = r.container.querySelector<HTMLButtonElement>('button[aria-label="Section menu for Doing"]')!
    await click(trigger)
    await waitFor(() => !!document.querySelector('[data-menu-label="Appearance…"]'), 'the section menu')
    await click([...document.querySelectorAll('[data-menu-label]')].find((e) => e.getAttribute('data-menu-label') === 'Appearance…') as HTMLElement)
    await waitFor(() => document.querySelector('[data-icon-option="rocket"]') !== null, 'icon picker')
    const input = document.querySelector<HTMLInputElement>('[data-icon-picker] input[role="combobox"]')!
    await type(input, 'rocket')
    await waitFor(() => !!document.querySelector('[data-icon-option="rocket"][data-active]'), 'rocket active')
    await key(input, 'Enter')
    await waitFor(async () => (await db.sections.get(id))?.icon === 'rocket', 'icon written')
    await waitFor(() => document.activeElement === trigger, 'focus back on the trigger')
    expect(document.activeElement).toBe(trigger)

    // The heading shows the icon before the title, and a colour tints it.
    await r.rerender(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="list" editable first last={false} />)
    expect(r.container.querySelector('[data-section-mark="icon"] svg[data-icon="rocket"]')).not.toBeNull()
    await click(trigger)
    await waitFor(() => !!document.querySelector('[data-menu-label="Appearance…"]'), 'the section menu')
    await click([...document.querySelectorAll('[data-menu-label]')].find((e) => e.getAttribute('data-menu-label') === 'Appearance…') as HTMLElement)
    await waitFor(() => !!document.querySelector('[data-colour-choice]'), 'the colours')
    await click(document.querySelector('[data-colour-choice] [aria-label="Colour amber"], [data-colour-choice] [aria-label="Colour orange"]')!)
    await waitFor(async () => (await db.sections.get(id))?.color === '#f97316', 'colour written')
    await r.rerender(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="list" editable first last={false} />)
    expect(r.container.querySelector('[data-section-mark="icon"]')?.getAttribute('data-hue')).toBe('orange')
    await r.unmount()
  })

  it('shows a dot for a colour without an icon, and nothing by default or on "No section"', async () => {
    const id = await createSection('p1', 'Backlog')
    await setSectionStyle(id, { color: '#22c55e' })
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="board" editable first last />)
    expect(r.container.querySelector('[data-section-mark="dot"]')?.getAttribute('data-hue')).toBe('green')
    await r.rerender(<SectionHeader section={null} count={0} layout="board" editable first last />)
    expect(r.container.querySelector('[data-section-mark]')).toBeNull()
    const plain = await createSection('p1', 'Plain')
    await r.rerender(<SectionHeader section={(await db.sections.get(plain))!} count={0} layout="board" editable first last />)
    expect(r.container.querySelector('[data-section-mark]')).toBeNull()
    await r.unmount()
  })

  it('tints the header of a coloured section in the list and on the board, and only that (section-tint)', async () => {
    const id = await createSection('p1', 'This week')
    await setSectionStyle(id, { color: '#22c55e' })
    const header = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-group-header]')!
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={2} completed={1} layout="list" editable first last />)
    expect(header(r.container).getAttribute('data-hue')).toBe('green')
    expect(header(r.container).className).toContain('ui-group-tint')
    expect(header(r.container).className).not.toContain('bg-raised')
    await r.rerender(<SectionHeader section={(await db.sections.get(id))!} count={0} completed={1} layout="board" editable first last />)
    expect(header(r.container).getAttribute('data-hue')).toBe('green')
    expect(header(r.container).className).toContain('ui-group-tint')
    // Show stays in a tone measured on the tint (no accent text there).
    expect(r.container.querySelector('[data-reveal-completed]')!.className).toContain('text-default')
    // No colour, and "No section": the plain bar, no tint.
    const plain = await createSection('p1', 'Plain')
    for (const section of [(await db.sections.get(plain))!, null]) {
      await r.rerender(<SectionHeader section={section} count={0} completed={1} layout="list" editable first last />)
      expect(header(r.container).hasAttribute('data-hue')).toBe(false)
      expect(header(r.container).className).not.toContain('ui-group-tint')
      expect(header(r.container).className).toContain('bg-raised')
      expect(r.container.querySelector('[data-reveal-completed]')!.className).toContain('text-accent')
    }
    await r.unmount()
  })

  it('a viewer sees the style but gets no menu to change it', async () => {
    const id = await createSection('p1', 'Waiting')
    await setSectionStyle(id, { icon: 'hourglass', color: '#eab308' })
    const r = await render(<SectionHeader section={(await db.sections.get(id))!} count={0} layout="list" editable={false} first last />)
    expect(r.container.querySelector('[data-section-mark="icon"] svg[data-icon="hourglass"]')).not.toBeNull()
    expect(r.container.querySelector('button[aria-label="Section menu for Waiting"]')).toBeNull()
    await r.unmount()
  })
})

// Move to project (move-section-to-project, #3119): offered while another project of the user's own can take it.
describe('Move to project', () => {
  const noop = { rename: () => {}, move: () => {}, remove: () => {} }
  const section = { id: 's1', name: 'Outside', project_id: 'p1', position: 0, created_at: 0, deleted_at: null, _clock: { ts: 0, device: 'd' } } as never
  const project = (id: string, name: string, parent_id: string | null = null, archived = false) => ({ id, name, parent_id, archived, deleted_at: null }) as never

  it('lists the other live projects of the user with their paths, and none from a shared project', async () => {
    const { sectionTargets } = await import('./Sections')
    const projects = [project('p1', 'Home'), project('p2', 'Garden'), project('p3', 'Beds', 'p2'), project('p4', 'Old', null, true), project('p5', 'Team')]
    const shared = new Map([['p5', { projectId: 'p5', role: 'owner', ownerId: 'u1', members: [] }]]) as never
    expect(sectionTargets('p1', projects, shared)).toEqual([{ id: 'p2', name: 'Garden', path: [] }, { id: 'p3', name: 'Beds', path: ['Garden'] }])
    expect(sectionTargets('p5', projects, shared)).toEqual([])
    expect(sectionTargets('', projects, shared)).toEqual([])
  })

  it('is a picker after the moves, before Delete, only with a target', () => {
    const labels = (targets: { id: string; name: string; path: string[] }[]) => sectionMenuGroups('Outside', { first: true, last: true, layout: 'list', count: 2 }, { ...noop, section, moveTo: { targets, pick: () => {} } }).flatMap((g) => g.items).map((i) => `${i.kind}:${i.label}`)
    expect(labels([{ id: 'p2', name: 'Garden', path: [] }])).toEqual(['action:Rename', 'step:Appearance', 'picker:Move to project', 'confirm:Delete section'])
    expect(labels([])).not.toContain('picker:Move to project')
  })
})

// native-list-menus D2: a native list's section menu and Add a section open the web ones.
describe('asked by a native list', () => {
  it('opens the section\'s menu, and only that section\'s', async () => {
    const a = await createSection('p1', 'Doing')
    const b = await createSection('p1', 'Done')
    const r = await render(<>
      <SectionHeader section={(await db.sections.get(a))!} count={0} layout="list" editable first last={false} />
      <SectionHeader section={(await db.sections.get(b))!} count={0} layout="list" editable first={false} last />
    </>)
    await act(async () => { requestSection(b, 'menu') })
    await waitFor(() => r.container.querySelector('button[aria-label="Section menu for Done"]')?.getAttribute('aria-expanded') === 'true', 'the menu of Done')
    expect(r.container.querySelector('button[aria-label="Section menu for Doing"]')!.getAttribute('aria-expanded')).toBe('false')
    await r.unmount()
  })

  it('opens the new section\'s name field of that project', async () => {
    const r = await render(<AddSection projectId="p1" layout="list" />)
    await act(async () => { requestSection('p2', 'add') })
    expect(r.container.querySelector('input')).toBeNull()
    await act(async () => { requestSection('p1', 'add') })
    await waitFor(() => !!r.container.querySelector('input[aria-label="New section name"]'), 'the name field')
    await r.unmount()
  })
})
