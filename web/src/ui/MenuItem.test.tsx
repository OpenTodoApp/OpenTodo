// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { Menu } from './overlay/Menu'
import { nextIndex } from './MenuItem'
import * as stories from './MenuItem.stories'
import { storiesOf } from './storyTest'
import { click, key, render, waitFor } from './test-utils'

// The fixture is the workbench's UI/Menu story, left uncontrolled so it opens from its trigger;
// `calls` records the id of each chosen item (rename, up, down, pin, start, delete).
const { Open: ViewMenu } = storiesOf(stories)

async function open(calls: string[]) {
  const r = await render(<ViewMenu open={undefined} onSelect={(id) => calls.push(id)} />)
  const trigger = r.container.querySelector('button')!
  trigger.focus()
  await click(trigger)
  await waitFor(() => !!document.querySelector('[role="menu"]'), 'the open menu')
  return { ...r, trigger, menu: document.querySelector('[role="menu"]')! }
}

describe('Menu kind="menu"', () => {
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
    const r = await render(<Menu kind="dialog" label="Label actions" trigger="…"><select aria-label="Merge into"><option>x</option></select></Menu>)
    expect(r.container.querySelector('button')!.getAttribute('aria-haspopup')).toBe('dialog')
    await r.unmount()
    void vi
  })
})
