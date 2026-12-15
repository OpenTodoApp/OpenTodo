// The overlay module in the workbench (OpenSpec change web-layering): it moved
// from src/app into the design system, so its pieces have stories here. They are
// a11y-checked; the open Menu has its screenshot in UI/Menu, and these carry no
// baseline yet (tag no-visual) until `make ui-baselines` records them, except
// Dialog/Sheet, which has its own (lean-chrome D8).
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useRef, useState } from 'react'
import { expect, within } from 'storybook/test'
import { Button } from '../Button'
import { Field, Input } from '../Field'
import { Icon } from '../Icon'
import { MenuItem } from '../MenuItem'
import { Tooltip } from '../Tooltip'
import { Dialog, DialogFooter } from './Dialog'
import { FloatingPanel } from './FloatingPanel'
import { Menu } from './Menu'
import { Popover } from './Popover'
import { ToastRegion } from './Toasts'

function DialogDemo() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      {open && (
        <Dialog title="Rename project" onClose={() => setOpen(false)}>
          <p className="text-body text-muted">A centred card from 640 px up, a full-screen sheet below.</p>
        </Dialog>
      )}
    </>
  )
}

/**
 * DialogFooter: Cancel first, the primary action last, at the end of the line. In a form
 * the primary is the submit button, so Enter submits; a busy one ignores repeated presses.
 */
function FooterDemo({ tone }: { tone: 'primary' | 'danger' }) {
  const [open, setOpen] = useState(true)
  const [name, setName] = useState('Groceries')
  const danger = tone === 'danger'
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      {open && (
        <Dialog title={danger ? 'Delete Groceries?' : 'Rename project'} onClose={() => setOpen(false)} role={danger ? 'alertdialog' : 'dialog'} dismissable={!danger}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setOpen(false) }}>
            {danger
              ? <p className="text-body text-default">Its 12 tasks move to the trash.</p>
              : <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} data-autofocus /></Field>}
            <DialogFooter>
              <Button variant="secondary" onClick={() => setOpen(false)} data-autofocus={danger || undefined}>Cancel</Button>
              <Button type="submit" variant={danger ? 'danger' : 'primary'} className={danger ? 'border border-current' : undefined} disabled={!danger && !name.trim()}>{danger ? 'Delete project' : 'Save'}</Button>
            </DialogFooter>
          </form>
        </Dialog>
      )}
    </>
  )
}

/**
 * placement="sheet" (lean-chrome D3): a bottom sheet of at most two thirds of a phone, the page visible above; the centred card from 640 px.
 * Below 640 px it has a handle and is dragged down to close (sheet-drag-dismiss); with `dismissable={false}` it has neither.
 */
function SheetDemo() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <p className="text-body">The page behind the sheet stays visible above it.</p>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      {open && (
        <Dialog title="Add your first task" placement="sheet" size="md" onClose={() => setOpen(false)}>
          <p className="text-meta text-muted">Step 1 of 3</p>
          <p className="mt-1 text-body text-muted">Type a line here and press Enter; it goes to your Inbox.</p>
          <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" variant="secondary">Skip this step</Button><Button size="sm" variant="ghost">Skip all</Button></div>
        </Dialog>
      )}
    </>
  )
}

/** placement="bottom" (routines-dynamic-data D13): a bottom sheet at every width, sized to its content. */
function BottomDemo() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <p className="text-body">An editor that belongs to a place on the page opens from the bottom.</p>
      <Button onClick={() => setOpen(true)}>Open bottom sheet</Button>
      {open && (
        <Dialog title="Condition" placement="bottom" onClose={() => setOpen(false)}>
          <p className="text-body text-muted">Only for tasks that are due earlier and have the label waiting.</p>
          <div className="mt-3 flex justify-end"><Button size="sm" variant="primary" onClick={() => setOpen(false)}>Done</Button></div>
        </Dialog>
      )}
    </>
  )
}

/** placement="side" (Help, the assistant): a full-height sheet at the end edge from 640 px, full screen below; the body scrolls above `footer`. */
function SideDemo() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open side sheet</Button>
      {open && (
        <Dialog title="Assistant" placement="side" size="md" onClose={() => setOpen(false)} actions={<Button size="sm" variant="ghost">New chat</Button>}
          footer={<Input aria-label="Message" placeholder="Ask about your tasks" />}>
          <p className="text-body text-muted">You have three tasks due today.</p>
        </Dialog>
      )}
    </>
  )
}

function PopoverDemo() {
  const anchor = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)
  return (
    <div style={{ minHeight: 240 }}>
      <Button ref={anchor} onClick={() => setOpen(true)}>Open popover</Button>
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} label="Details" className="p-3">
        <p className="text-body">Placed next to its trigger, a bottom sheet on phones.</p>
      </Popover>
    </div>
  )
}

function MenuDemo() {
  return (
    <div className="flex justify-end" style={{ minHeight: 200 }}>
      <Menu label="Task actions" trigger={<Icon name="ellipsis" size="md" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--md ui-btn--icon" kind="menu" open>
        <MenuItem label="Rename" icon="pencil" onSelect={() => {}} />
        <MenuItem label="Delete" icon="trash-2" danger onSelect={() => {}} />
      </Menu>
    </div>
  )
}

/** FloatingPanel (floating-surfaces D4): a non-modal panel under its trigger; the focus stays in the field, a press outside closes it. */
function FloatingPanelDemo() {
  const [open, setOpen] = useState(true)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <div className="flex h-72 items-start justify-end gap-2">
      <Input aria-label="Task" defaultValue="Plan the trip" className="max-w-xs" />
      <Button ref={trigger} variant="secondary" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>Pick</Button>
      {open && (
        <FloatingPanel anchor={trigger} onClose={() => setOpen(false)} className="w-56 p-1" role="group" aria-label="Quick dates">
          {['Today', 'Tomorrow', 'This weekend', 'Next week'].map((d) => <button key={d} type="button" className="pop-option w-full text-start hover:bg-hover">{d}</button>)}
        </FloatingPanel>
      )}
    </div>
  )
}

const meta: Meta = { title: 'UI/Overlay', component: Dialog, parameters: { layout: 'padded' }, tags: ['no-visual'] }
export default meta
// The play functions assert the state the story shows, in the portal (document.body), so the
// unit test that composes this story checks the same thing as the workbench.
export const DialogOpen: StoryObj = {
  render: () => <DialogDemo />,
  play: async () => {
    expect(await within(document.body).findByRole('dialog')).toBeTruthy()
  },
}
export const DialogWithFooter: StoryObj = {
  name: 'Dialog/Footer',
  render: () => <FooterDemo tone="primary" />,
  play: async () => {
    const dialog = await within(document.body).findByRole('dialog', { name: 'Rename project' })
    await expect(within(dialog).getByRole('button', { name: 'Save' })).toBeEnabled()
    await expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  },
}
export const DialogDangerFooter: StoryObj = {
  name: 'Dialog/Footer, danger',
  render: () => <FooterDemo tone="danger" />,
  play: async () => {
    const dialog = await within(document.body).findByRole('alertdialog', { name: 'Delete Groceries?' })
    await expect(within(dialog).getByRole('button', { name: 'Delete project' })).toBeEnabled()
  },
}
// Recorded at 375 and 1280 px like the patterns, so the sheet has its own baselines.
export const DialogSheet: StoryObj = {
  name: 'Dialog/Sheet',
  tags: ['!no-visual'],
  render: () => <SheetDemo />,
  play: async () => {
    await expect(await within(document.body).findByRole('dialog', { name: 'Add your first task' })).toHaveAttribute('data-placement', 'sheet')
  },
}
export const DialogBottom: StoryObj = {
  name: 'Dialog/Bottom',
  tags: ['!no-visual'],
  render: () => <BottomDemo />,
  play: async () => {
    await expect(await within(document.body).findByRole('dialog', { name: 'Condition' })).toHaveAttribute('data-placement', 'bottom')
  },
}
export const DialogSide: StoryObj = {
  name: 'Dialog/Side',
  render: () => <SideDemo />,
  play: async () => {
    await expect(await within(document.body).findByRole('dialog', { name: 'Assistant' })).toHaveAttribute('data-placement', 'side')
  },
}
export const PopoverOpen: StoryObj = {
  render: () => <PopoverDemo />,
  play: async () => {
    expect(await within(document.body).findByText(/Placed next to its trigger/)).toBeTruthy()
  },
}

/** Side by side: a dialog, a popover and a tooltip open in each frame, so each takes its frame's theme (design-workbench-hardening D2). */
export const OverlaysSideBySide: StoryObj = {
  name: 'Overlays, side by side',
  // Two frames at once: the document has no single data-theme to restyle in place, so the
  // visual gate reloads it for each theme (reload-per-theme).
  tags: ['reload-per-theme'],
  globals: { theme: 'side-by-side' },
  render: () => (
    <div className="space-y-3">
      <Tooltip label="Save" open><Button>Save</Button></Tooltip>
      <PopoverDemo />
      <DialogDemo />
    </div>
  ),
  // A modal dialog covers the viewport, so two cannot be seen at once and the story carries no
  // baseline (the meta's no-visual). It asserts the placement instead: each frame holds its own
  // dialog, popover and tooltip, so each takes the tokens of that frame's data-theme.
  play: async ({ canvasElement }) => {
    const frames = [...canvasElement.querySelectorAll<HTMLElement>('[data-theme]')]
    await expect(frames.map((f) => f.dataset.theme)).toEqual(['light', 'dark'])
    for (const frame of frames) {
      // hidden: a modal dialog marks everything outside itself, the other frame's too, as inert.
      const inFrame = within(frame)
      // Two: the dialog and the popover, which is a dialog role too.
      await expect(await inFrame.findAllByRole('dialog', { hidden: true })).toHaveLength(2)
      await expect(inFrame.getByRole('tooltip', { hidden: true })).toBeInTheDocument()
      await expect(inFrame.getByText(/Placed next to its trigger/)).toBeInTheDocument()
    }
  },
}
export const FloatingPanelOpen: StoryObj = { name: 'Floating panel', tags: ['!no-visual'], render: () => <FloatingPanelDemo /> }
export const MenuOpen: StoryObj = {
  render: () => <MenuDemo />,
  play: async () => {
    expect(await within(document.body).findAllByRole('menuitem')).toHaveLength(2)
  },
}
export const Toasts: StoryObj = {
  render: () => (
    <ToastRegion label="Notifications">
      <div className="rounded-control bg-raised p-3 text-body shadow">Task completed</div>
    </ToastRegion>
  ),
}
