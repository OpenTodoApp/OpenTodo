// @vitest-environment happy-dom
// Action menus as data (OpenSpec change labels-and-menus, tasks 1.2–1.4).
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { click, key, render, waitFor } from './test-utils'
import { ActionMenu, orderGroups, useConfirm, withEllipsis, type ActionGroup } from './ActionMenu'

const targets = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }, { id: 'c', name: 'Current' }]

function groups(calls: string[]): ActionGroup[] {
  return [
    { items: [{ kind: 'confirm', id: 'delete', label: 'Delete thing', icon: 'trash-2', tone: 'danger', shortcut: 'Delete',
      confirm: { title: 'Delete thing?', body: () => '3 open tasks are affected.', confirmLabel: 'Delete thing', onConfirm: () => { calls.push('deleted') } } }] },
    { items: [
      { kind: 'action', id: 'rename', label: 'Rename', icon: 'pencil', shortcut: 'F2', onSelect: () => { calls.push('rename') } },
      { kind: 'action', id: 'up', label: 'Move up', icon: 'arrow-up', shortcut: 'Alt+↑', disabled: true, reason: 'Already first', onSelect: () => { calls.push('up') } },
    ] },
    { items: [
      { kind: 'check', id: 'pin', label: 'Pinned to sidebar', checked: true, onSelect: () => { calls.push('pin') } },
      { kind: 'picker', id: 'move', label: 'Move to', icon: 'folder-input', shortcut: 'm', picker: {
        title: 'Move to', source: targets.filter((t) => t.id !== 'c'), getKey: (t) => t.id, getLabel: (t) => t.name,
        onPick: (t) => { calls.push(`move:${t.id}`) },
      } },
    ] },
  ]
}

async function openMenu(calls: string[]) {
  const r = await render(<ActionMenu label="Menu for thing" groups={groups(calls)} />)
  const trigger = r.container.querySelector('button')!
  trigger.focus()
  await click(trigger)
  await waitFor(() => items().length > 0, 'the open menu')
  return { ...r, trigger }
}

const items = () => [...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')] as HTMLElement[]

describe('orderGroups', () => {
  it('moves danger items after every other group and drops empty groups', () => {
    const out = orderGroups(groups([]))
    expect(out.map((g) => g.items.map((i) => i.id))).toEqual([['rename', 'up'], ['pin', 'move'], ['delete']])
  })

  it('keeps a closing group whole and last, with its danger items at its end (menus-one-order)', () => {
    const noop = () => {}
    const out = orderGroups([
      { items: [{ kind: 'action', id: 'archive', label: 'Archive', onSelect: noop }, { kind: 'action', id: 'delete', label: 'Delete', tone: 'danger', onSelect: noop }], end: true },
      { items: [{ kind: 'action', id: 'rename', label: 'Rename', onSelect: noop }] },
    ])
    expect(out.map((g) => g.items.map((i) => i.id))).toEqual([['rename'], ['archive', 'delete']])
  })
})

describe('withEllipsis', () => {
  it('adds one "…" to a label that needs another step and never a second (#2028)', () => {
    expect(withEllipsis('Move to workspace')).toBe('Move to workspace…')
    expect(withEllipsis('Move to workspace…')).toBe('Move to workspace…')
  })
})

describe('ActionMenu', () => {
  it('activates a displayed shortcut in the menu and skips disabled items', async () => {
    const calls: string[] = []
    const { trigger, unmount } = await openMenu(calls)
    await key(document.activeElement!, 'ArrowUp', { altKey: true })
    expect(calls).toEqual([])
    await key(document.activeElement!, 'ArrowDown')
    await key(document.activeElement!, 'F2')
    expect(calls).toEqual(['rename'])
    await waitFor(() => items().length === 0, 'the menu closed')
    expect(document.activeElement).toBe(trigger)
    await unmount()
  })

  it('uses only the advertised shortcuts of the open submenu', async () => {
    const calls: string[] = []
    const menu: ActionGroup[] = [{ items: [
      { kind: 'action', id: 'complete', label: 'Complete', shortcut: 'c', onSelect: () => calls.push('complete') },
      { kind: 'submenu', id: 'priority', label: 'Priority', shortcut: 'p', items: [
        { kind: 'action', id: 'urgent', label: 'Urgent', shortcut: '1', onSelect: () => calls.push('urgent') },
      ] },
    ] }]
    const r = await render(<ActionMenu label="Menu" groups={menu} />)
    await click(r.container.querySelector('button')!)
    await waitFor(() => document.activeElement?.getAttribute('data-action') === 'complete', 'the action menu')
    await key(document.activeElement!, 'p')
    await waitFor(() => document.activeElement?.getAttribute('data-action') === 'urgent', 'the submenu')
    await key(document.activeElement!, 'c')
    expect(calls).toEqual([])
    await key(document.activeElement!, '1')
    expect(calls).toEqual(['urgent'])
    await r.unmount()
  })

  it('startPicker opens a step item too, and headless draws no trigger and opens only at an anchor (quick-filters D1, D7)', async () => {
    const step: ActionGroup[] = [{ items: [{ kind: 'step', id: 'custom', label: 'Custom', step: { title: 'Custom', render: () => <input data-step-field /> } }] }]
    const nowhere = { current: null }
    const lost = await render(<ActionMenu label="Filter" groups={step} open startPicker="custom" headless anchor={nowhere} onOpenChange={() => {}} />)
    expect(document.querySelector('[data-overlay]')).toBeNull()
    await lost.unmount()
    const at = document.createElement('button')
    document.body.append(at)
    const r = await render(<ActionMenu label="Filter" groups={step} open startPicker="custom" headless anchor={{ current: at }} onOpenChange={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-step-field]'), 'the step')
    expect(r.container.querySelector('button[aria-label="Filter"]')).toBeNull()
    await r.unmount()
    at.remove()
  })

  it('a step with its own width widens the panel only while the step is open (#3822)', async () => {
    const menu: ActionGroup[] = [{ items: [{ kind: 'step', id: 'appearance', label: 'Appearance', step: { title: 'Appearance', width: 'sm:w-[22rem]', render: () => <div data-step-body /> } }] }]
    const r = await render(<ActionMenu label="Menu" groups={menu} width="sm:w-60" />)
    await click(r.container.querySelector('button')!)
    await waitFor(() => items().length > 0, 'the open menu')
    expect(document.querySelector('[data-overlay]')!.className).toContain('sm:w-60')
    await click(items()[0])
    await waitFor(() => !!document.querySelector('[data-step-body]'), 'the step')
    expect(document.querySelector('[data-overlay]')!.className).toContain('sm:w-[22rem]')
    expect(document.querySelector('[data-overlay]')!.className).not.toContain('sm:w-60')
    await r.unmount()
  })

  it('shows one "…" on a picker whose label already ends in one (#2028)', async () => {
    const menu: ActionGroup[] = [{ items: [{ kind: 'picker', id: 'move-workspace', label: 'In Arbeitsbereich verschieben…', picker: {
      title: 'Move to workspace', source: targets, getKey: (t) => t.id, getLabel: (t) => t.name, onPick: () => {} } }] }]
    const r = await render(<ActionMenu label="Menu" groups={menu} />)
    await click(r.container.querySelector('button')!)
    await waitFor(() => items().length > 0, 'the open menu')
    expect(items().map((b) => b.getAttribute('data-menu-label'))).toEqual(['In Arbeitsbereich verschieben…'])
    await r.unmount()
  })

  it('renders groups in order with separators, danger last, reasons and checked state', async () => {
    const calls: string[] = []
    const { unmount } = await openMenu(calls)
    expect(items().map((b) => b.getAttribute('data-menu-label'))).toEqual(['Rename', 'Move up', 'Pinned to sidebar', 'Move to…', 'Delete thing…'])
    expect(document.querySelectorAll('[role="separator"]').length).toBe(2)
    const up = items()[1]
    expect(up.hasAttribute('disabled')).toBe(true)
    const desc = document.getElementById(up.getAttribute('aria-describedby')!.split(' ').find((id) => id.endsWith('-d'))!)
    expect(desc?.textContent).toBe('Already first')
    expect(items()[2].getAttribute('aria-checked')).toBe('true')
    expect(items()[4].className).toContain('text-danger')
    await unmount()
  })

  it('a picker step lists only valid targets; the first Escape goes back, the second closes', async () => {
    const calls: string[] = []
    const { unmount } = await openMenu(calls)
    await key(document.activeElement!, 'm')
    await waitFor(() => !!document.querySelector('[data-picker-step]'), 'the picker step')
    expect(document.querySelector('[data-picker-step]')).toBeTruthy()
    const options = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)
    expect(options.join(' ')).toContain('Alpha')
    expect(options.join(' ')).not.toContain('Current')
    await key(document, 'Escape')
    await waitFor(() => !document.querySelector('[data-picker-step]'), 'back from the picker')
    expect(document.querySelector('[data-picker-step]')).toBeNull()
    expect(items().length).toBe(5)
    await key(document, 'Escape')
    await waitFor(() => !document.querySelector('[role="menu"]'), 'the menu closed')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    expect(calls).toEqual([])
    await unmount()
  })

  it('picking a target applies it and closes the menu', async () => {
    const calls: string[] = []
    const { unmount } = await openMenu(calls)
    await click(items()[3])
    await waitFor(() => document.querySelectorAll('[role="option"]').length > 0, 'the picker options')
    const beta = [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes('Beta')) as HTMLElement
    await act(async () => { beta.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); beta.click() })
    await waitFor(() => calls.length > 0, 'the pick applied')
    expect(calls).toEqual(['move:b'])
    expect(document.querySelector('[data-picker-step]')).toBeNull()
    await unmount()
  })

  it('creating from the query applies it and closes the menu (copy-subtasks)', async () => {
    const calls: string[] = []
    const menu: ActionGroup[] = [{ items: [{ kind: 'picker', id: 'copy', label: 'Copy to', picker: {
      title: 'Copy to', source: targets, getKey: (t) => t.id, getLabel: (t) => t.name,
      onPick: (t) => { calls.push(`pick:${t.id}`) }, onCreate: (q: string) => { calls.push(`create:${q}`) },
    } }] }]
    const r = await render(<ActionMenu label="Menu" groups={menu} />)
    await click(r.container.querySelector('button')!)
    await waitFor(() => items().length > 0, 'the open menu')
    await click(items()[0])
    await waitFor(() => !!document.querySelector('[data-picker-step] input'), 'the picker step')
    const input = document.querySelector('[data-picker-step] input') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Shopping')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await waitFor(() => [...document.querySelectorAll('[role="option"]')].some((o) => o.textContent?.includes('Shopping')), 'the Create option')
    const create = [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent?.includes('Shopping')) as HTMLElement
    await act(async () => { create.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); create.click() })
    await waitFor(() => calls.length > 0, 'the create applied')
    expect(calls).toEqual(['create:Shopping'])
    await waitFor(() => !document.querySelector('[data-picker-step]'), 'the menu closed')
    await r.unmount()
  })

  it('a confirm item closes the menu and opens an alert dialog focused on Cancel; Cancel has no side effect', async () => {
    const calls: string[] = []
    const { unmount } = await openMenu(calls)
    await key(document.activeElement!, 'Delete')
    await waitFor(() => !!document.querySelector('[role="alertdialog"]'), 'the confirm dialog')
    expect(document.querySelector('[role="menu"]')).toBeNull()
    const dialog = document.querySelector('[role="alertdialog"]')!
    expect(dialog.textContent).toContain('3 open tasks are affected.')
    expect(document.activeElement?.textContent).toBe('Cancel')
    const confirm = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Delete thing')
    expect(confirm).toBeTruthy()
    await click(document.activeElement!)
    await waitFor(() => !document.querySelector('[role="alertdialog"]'), 'the dialog closed')
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(calls).toEqual([])
    await unmount()
  })

  it('confirming runs the action', async () => {
    const calls: string[] = []
    const { unmount } = await openMenu(calls)
    await click(items()[4])
    await waitFor(() => !!document.querySelector('[role="alertdialog"]'), 'the confirm dialog')
    const confirm = [...document.querySelectorAll('[role="alertdialog"] button')].find((b) => b.textContent === 'Delete thing')!
    await click(confirm)
    await waitFor(() => calls.length > 0, 'the action run')
    expect(calls).toEqual(['deleted'])
    await unmount()
  })
})

describe('useConfirm', () => {
  it('Escape resolves without running the action', async () => {
    const calls: string[] = []
    function Host() {
      const c = useConfirm()
      return <><button onClick={() => c.ask({ title: 'Merge?', body: 'Two labels become one.', confirmLabel: 'Merge', onConfirm: () => { calls.push('merged') } })}>ask</button>{c.element}</>
    }
    const r = await render(<Host />)
    await click(r.container.querySelector('button')!)
    await waitFor(() => !!document.querySelector('[role="alertdialog"]'), 'the confirm dialog')
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Two labels become one.')
    await key(document, 'Escape')
    await waitFor(() => !document.querySelector('[role="alertdialog"]'), 'the dialog closed')
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(calls).toEqual([])
    await r.unmount()
  })
})
