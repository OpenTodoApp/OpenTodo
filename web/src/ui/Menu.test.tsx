// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { Menu } from './overlay/Menu'
import { MenuItem, nextIndex } from './Menu'
import { setSingleKeys } from '../lib/singleKeys'
import * as stories from './Menu.stories'
import { storiesOf } from './storyTest'
import { click, key, render, waitFor } from './test-utils'

// The fixture is the workbench's UI/Menu story, left uncontrolled so it opens from its trigger;
// `calls` records the id of each chosen item (rename, up, down, pin, start, delete).
const { Open: ViewMenu } = storiesOf(stories)

async function shortcutMenu(calls: string[]) {
  const r = await render(<Menu label="Actions" trigger="Open menu" kind="menu">
    <MenuItem label="Check in" shortcut="Space" onSelect={() => calls.push('check')} />
    <MenuItem label="Complete" shortcut="c" onSelect={() => calls.push('complete')} />
    <MenuItem label="Rename" shortcut="F2" onSelect={() => calls.push('rename')} />
    <MenuItem label="Move up" shortcut="Alt+↑" onSelect={() => calls.push('up')} />
    <MenuItem label="Move down" shortcut="Alt+↓" disabled onSelect={() => calls.push('down')} />
    <MenuItem label="Delete" shortcut="Delete / Backspace" onSelect={() => calls.push('delete')} />
    <MenuItem label="Help" shortcut="g ?" onSelect={() => calls.push('help')} />
    <MenuItem label="Keyboard shortcuts" shortcut="?" onSelect={() => calls.push('shortcuts')} />
    <MenuItem label="Shifted action" shortcut="Shift+Space" onSelect={() => calls.push('shifted')} />
    <MenuItem label="Expand" shortcut="→" onSelect={() => calls.push('expand')} />
    <MenuItem label="Priority" shortcut="1" onSelect={() => calls.push('priority')} />
    <input aria-label="Search field" />
  </Menu>)
  const trigger = r.container.querySelector('button')!
  trigger.focus()
  await click(trigger)
  await waitFor(() => document.activeElement?.getAttribute('data-menu-label') === 'Check in', 'the first item has focus')
  return { ...r, trigger }
}

async function open(calls: string[]) {
  const r = await render(<ViewMenu open={undefined} onSelect={(id) => calls.push(id)} />)
  const trigger = r.container.querySelector('button')!
  trigger.focus()
  await click(trigger)
  await waitFor(() => !!document.querySelector('[role="menu"]'), 'the open menu')
  return { ...r, trigger, menu: document.querySelector('[role="menu"]')! }
}

describe('Menu kind="menu"', () => {
  it.each([
    ['c', {}, 'complete'],
    ['F2', {}, 'rename'],
    ['ArrowUp', { altKey: true }, 'up'],
    ['Backspace', {}, 'delete'],
    ['Delete', {}, 'delete'],
    [' ', { shiftKey: true }, 'shifted'],
    ['ф', { code: 'KeyC' }, 'complete'],
    ['&', { code: 'Digit1' }, 'priority'],
  ] as const)('runs the advertised shortcut %s (%j) from another item', async (k, init, expected) => {
    const calls: string[] = []
    const { trigger, unmount } = await shortcutMenu(calls)
    await key(document.activeElement!, k, init)
    expect(calls).toEqual([expected])
    expect(document.activeElement).toBe(trigger)
    expect(document.querySelector('[role="menu"]')).toBeNull()
    await unmount()
  })

  it('handles direction-aware arrows through the same registry rules', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    const menu = document.querySelector('[role="menu"]')!
    menu.setAttribute('dir', 'rtl')
    await key(document.activeElement!, 'ArrowLeft')
    expect(calls).toEqual(['expand'])
    await unmount()
  })

  it('runs shortcuts when focus rests on the menu overlay itself', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    const panel = document.querySelector<HTMLElement>('[data-overlay]')!
    panel.focus()
    await key(panel, 'F2')
    expect(calls).toEqual(['rename'])
    await unmount()
  })

  it('matches a sequence before its final key as a standalone shortcut, and cancels wrong continuations', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    await key(document.activeElement!, 'g')
    await key(document.activeElement!, 'c')
    expect(calls).toEqual([])
    await key(document.activeElement!, 'g')
    await key(document.activeElement!, 'Shift', { shiftKey: true })
    await key(document.activeElement!, '?', { shiftKey: true })
    expect(calls).toEqual(['help'])
    await unmount()
  })

  it.each(['focus change', 'expiry', 'reopening'])('drops a prefix on %s', async (reason) => {
    const calls: string[] = []
    const { trigger, unmount } = await shortcutMenu(calls)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      await key(document.activeElement!, 'g')
      if (reason === 'focus change') document.querySelector<HTMLElement>('[data-menu-label="Complete"]')!.focus()
      if (reason === 'expiry') vi.setSystemTime(Date.now() + 801)
      if (reason === 'reopening') {
        await key(document.activeElement!, 'Escape')
        await click(trigger)
        await waitFor(() => document.activeElement?.getAttribute('data-menu-label') === 'Check in', 'the reopened menu')
      }
      await key(document.activeElement!, '?')
      expect(calls).toEqual(['shortcuts'])
    } finally { vi.useRealTimers(); await unmount() }
  })

  it('leaves input, composition, disabled items and held shortcuts alone', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    const first = document.activeElement as HTMLElement
    const input = document.querySelector<HTMLInputElement>('[aria-label="Search field"]')!
    input.focus()
    await key(input, 'c')
    expect(document.activeElement).toBe(input)
    first.focus()
    await key(first, 'c', { isComposing: true })
    await key(first, 'c', { repeat: true })
    await key(first, 'ArrowDown', { altKey: true })
    expect(calls).toEqual([])
    expect(document.activeElement).toBe(first)
    await unmount()
  })

  it('keeps type-ahead and named keys with single-key shortcuts off', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    setSingleKeys(false)
    try {
      await key(document.activeElement!, 'c')
      expect(document.activeElement?.getAttribute('data-menu-label')).toBe('Complete')
      await key(document.activeElement!, 'g')
      await key(document.activeElement!, '?')
      expect(calls).toEqual([])
      await key(document.activeElement!, 'F2')
      expect(calls).toEqual(['rename'])
    } finally { setSingleKeys(true); await unmount() }
  })

  it('keeps plain Space and Enter for focused-item activation', async () => {
    const calls: string[] = []
    const { unmount } = await shortcutMenu(calls)
    await key(document.activeElement!, 'ArrowDown')
    await key(document.activeElement!, ' ')
    await key(document.activeElement!, 'Enter')
    expect(calls).toEqual([])
    expect(document.activeElement?.getAttribute('data-menu-label')).toBe('Complete')
    await click(document.activeElement!) // Happy DOM does not synthesize native activation.
    expect(calls).toEqual(['complete'])
    await unmount()
  })

  it('opens on the first item; Down twice then Enter runs the third enabled item and returns focus', async () => {
    const calls: string[] = []
    const { trigger, menu, unmount } = await open(calls)
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
    expect(document.activeElement?.textContent).toContain('Rename')
    await key(document.activeElement!, 'ArrowDown') // Move up is disabled: skipped
    await key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('Pin to sidebar')
    await key(document.activeElement!, 'Enter')
    await click(document.activeElement!) // Enter on a native button activates it
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
    expect(calls).toEqual(['pin'])
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    expect(menu).toBeTruthy()
    await unmount()
  })

  it('type-ahead moves to the next item starting with the letter; Home and End jump', async () => {
    const calls: string[] = []
    const { unmount } = await open(calls)
    await key(document.activeElement!, 'd')
    expect(document.activeElement?.textContent).toContain('Delete view')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- the type-ahead buffer resets after 500 ms of real time
    await new Promise((r) => setTimeout(r, 550))
    await key(document.activeElement!, 'm') // wraps; "Move up" is disabled and skipped
    expect(document.activeElement?.textContent).toContain('Move down')
    await key(document.activeElement!, 'Home')
    expect(document.activeElement?.textContent).toContain('Rename')
    await key(document.activeElement!, 'End')
    expect(document.activeElement?.textContent).toContain('Delete view')
    await key(document.activeElement!, 'ArrowDown')
    expect(document.activeElement?.textContent).toContain('Rename')
    await unmount()
  })

  it('announces the shortcut and the reason an item is unavailable', async () => {
    const { unmount } = await open([])
    const items = [...document.querySelectorAll('[role^="menuitem"]')]
    const rename = items.find((i) => i.textContent?.includes('Rename'))!
    const desc = rename.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' ')
    expect(desc).toBe('R')
    expect(rename.getAttribute('aria-keyshortcuts')).toBe('R')
    const up = items.find((i) => i.textContent?.includes('Move up'))!
    expect(up.hasAttribute('disabled')).toBe(true)
    expect(up.textContent).toContain('Already first')
    expect(items.find((i) => i.textContent?.includes('Pin'))!.getAttribute('role')).toBe('menuitemcheckbox')
    await unmount()
  })

  it('shows its own pressed colour on touch: the selected surface, the soft danger for a destructive item', async () => {
    const { unmount } = await open([])
    const items = [...document.querySelectorAll('[role^="menuitem"]')]
    expect(items.find((i) => i.textContent?.includes('Rename'))!.className).toContain('press-selected')
    const del = items.find((i) => i.textContent?.includes('Delete view'))!
    expect(del.className).toContain('press-danger-soft')
    expect(del.className).not.toContain('press-selected')
    await unmount()
  })
})

describe('nextIndex', () => {
  it('wraps and jumps', () => {
    expect(nextIndex('ArrowDown', 2, 3)).toBe(0)
    expect(nextIndex('ArrowUp', 0, 3)).toBe(2)
    expect(nextIndex('ArrowDown', -1, 3)).toBe(0)
    expect(nextIndex('End', 0, 3)).toBe(2)
    expect(nextIndex('x', 0, 3)).toBeNull()
  })
})

describe('Menu kind="dialog" (default)', () => {
  it('keeps the dialog semantics for panels with form controls', async () => {
    const r = await render(<Menu label="Label actions" trigger="…"><select aria-label="Merge into"><option>x</option></select></Menu>)
    expect(r.container.querySelector('button')!.getAttribute('aria-haspopup')).toBe('dialog')
    await r.unmount()
    void vi
  })
})
