import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState, type ComponentType } from 'react'
import { ActionMenu, type ActionGroup } from './ActionMenu'

// An object menu described as data: actions with icons and shortcuts, a disabled item with
// its reason, a toggle, the steps that end in "…" (picker, submenu, step, confirm) and the
// danger group, which always comes last. `Opens in` scripts the state a click would reach.

type Opens = 'items' | 'picker' | 'submenu' | 'step' | 'confirm'

interface Args {
  open: boolean
  opens: Opens
  align: 'start' | 'end'
  header: boolean
  disabled: boolean
  danger: boolean
  pending: boolean
}

const PROJECTS = [{ id: 'inbox', name: 'Inbox' }, { id: 'work', name: 'Work' }, { id: 'home', name: 'Home' }, { id: 'garden', name: 'Garden' }]
const noop = () => {}

function groups({ disabled, danger }: Args): ActionGroup[] {
  return [
    { items: [
      { kind: 'action', id: 'rename', label: 'Rename', icon: 'pencil', shortcut: 'F2', onSelect: noop },
      { kind: 'action', id: 'duplicate', label: 'Duplicate', icon: 'copy', onSelect: noop },
      { kind: 'action', id: 'up', label: 'Move up', icon: 'arrow-up', disabled, reason: 'Already first in the sidebar', onSelect: noop },
    ] },
    { label: 'Sidebar', items: [
      { kind: 'check', id: 'pin', label: 'Pin to sidebar', icon: 'pin', checked: true, onSelect: noop },
    ] },
    { items: [
      { kind: 'picker', id: 'move', label: 'Move to', icon: 'folder-input', shortcut: 'M', picker: {
        title: 'Move to', placeholder: 'Find a project', source: PROJECTS, getKey: (p) => p.id, getLabel: (p) => p.name, onPick: noop,
      } },
      { kind: 'submenu', id: 'priority', label: 'Priority', icon: 'flag', items: [
        { kind: 'check', id: 'p1', label: 'Urgent', description: 'Shown first in Today', checked: false, onSelect: noop },
        { kind: 'check', id: 'p2', label: 'High', checked: true, onSelect: noop },
        { kind: 'check', id: 'p3', label: 'Normal', checked: false, onSelect: noop },
      ] },
      { kind: 'step', id: 'colour', label: 'Colour', icon: 'palette', step: {
        title: 'Colour', render: () => <p className="px-2 py-1 text-meta text-muted">A palette goes here.</p>,
      } },
    ] },
    ...(danger ? [{ items: [
      { kind: 'confirm' as const, id: 'delete', label: 'Delete project', icon: 'trash-2' as const, danger: true, confirm: {
        title: 'Delete project?', body: 'Its 12 open tasks move to the trash.', confirmLabel: 'Delete project', onConfirm: noop,
      } },
    ] }] : []),
  ]
}

// What the workbench waits for before it captures each state.
const SETTLED: Record<Opens, string> = {
  items: '[role="menu"]',
  picker: '[data-picker-step]',
  submenu: '[data-submenu-back]',
  step: '[data-menu-step]',
  confirm: '[data-testid="confirm-dialog"]',
}
const CLICKS: Partial<Record<Opens, string>> = { submenu: 'priority', step: 'colour', confirm: 'delete' }

function Demo(args: Args) {
  const [open, setOpen] = useState(args.open)
  const [settled, setSettled] = useState(!args.open || args.pending)
  useEffect(() => setOpen(args.open), [args.open])
  // Clicks the item that leads to the chosen state, then stays data-story-pending until it shows
  // and is still there one frame later (as src/app/stories/pendingUntil.tsx does), so a busy
  // runner never captures a half-drawn overlay. Keyed on the args, not on `open`: a confirm
  // item closes the menu before its dialog shows.
  useEffect(() => {
    setSettled(!args.open || args.pending)
    if (!args.open || args.pending) return
    let frame = 0
    let seen = false
    const click = CLICKS[args.opens]
    const look = () => {
      const found = !!document.querySelector(SETTLED[args.opens])
      if (found && seen) return setSettled(true)
      seen = found
      if (click && !found) document.querySelector<HTMLElement>(`[data-action="${click}"]`)?.click()
      frame = requestAnimationFrame(look)
    }
    frame = requestAnimationFrame(look)
    return () => cancelAnimationFrame(frame)
  }, [args.open, args.opens, args.pending])
  return (
    <div className={`flex items-start ${args.align === 'end' ? 'justify-end' : 'justify-start'}`} style={{ minHeight: 560 }}>
      <ActionMenu label="Project actions" groups={groups(args)} align={args.align} open={open} onOpenChange={setOpen} pending={args.pending}
        startPicker={args.opens === 'picker' ? 'move' : null}
        header={args.header ? <p className="px-2 py-1 text-meta text-muted">Work · 12 open tasks</p> : undefined} />
      {!settled && <span data-story-pending />}
    </div>
  )
}

const meta: Meta<Args> = {
  title: 'UI/Action menu', component: ActionMenu as unknown as ComponentType<Args>,
  parameters: { layout: 'padded' },
  render: (args) => <Demo key={args.opens} {...args} />,
  args: { open: true, opens: 'items', align: 'end', header: false, disabled: true, danger: true, pending: false },
  argTypes: {
    opens: { name: 'Opens in', control: 'inline-radio', options: ['items', 'picker', 'submenu', 'step', 'confirm'] },
    align: { control: 'inline-radio', options: ['start', 'end'] },
  },
}
export default meta
type Story = StoryObj<Args>

/** Every kind of item: icons, shortcuts, a disabled item saying why, a toggle, steps ending in "…", danger last. */
export const Items: Story = {}

/** Content above the first group (the project colour swatches) and the menu placed from the start of the trigger. */
export const HeaderAndStart: Story = { name: 'Header, start aligned', args: { header: true, align: 'start' } }

/** Opened by a keyboard shortcut straight into a picker step (the project menu's `m`). */
export const KeyboardPicker: Story = { name: 'Keyboard shortcut into a picker', args: { opens: 'picker' } }

/** A submenu swaps the items for its own; its first item and Escape go back. */
export const Submenu: Story = { args: { opens: 'submenu' } }

/** A step swaps the items for its own content in the same overlay. */
export const Step: Story = { args: { opens: 'step' } }

/** A confirm item closes the menu and asks first. */
export const Confirm: Story = { args: { opens: 'confirm' } }

/** Closed: the default trigger. */
export const Closed: Story = { args: { open: false } }

/** The groups still wait for data: the open menu is held back until they are final. It draws what Closed draws, so only the a11y gate checks it. */
export const Pending: Story = { args: { pending: true }, tags: ['no-visual'] }
