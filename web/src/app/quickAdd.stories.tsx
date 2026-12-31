import type { Meta, StoryObj } from '@storybook/react-vite'
import { type ReactNode, useEffect, useRef } from 'react'
import { QuickAdd } from './QuickAdd'
import { LineDatePicker } from './quickadd/LineDatePicker'
import { ReadOnlyQuickAdd } from './task-list/ListChrome'
import { PasteOfferPanel } from './quickadd/PasteOffer'
import { HEX, label, withClock } from './stories/fixtures'

// Core screen: quick add (OpenSpec change ux-overhaul, task 8.7; natural-language
// quick add "Chips for recognised attributes").
// Static props and a frozen clock: a prefilled line is parsed like typed text, so
// the chips (date, project, label, priority, estimate) are the same on every run.
const meta: Meta = { title: 'Screens/Quick add', decorators: [withClock] }
export default meta

const noop = async () => {}
const projects = [
  { id: 'p-work', name: 'Work', parent_id: null },
  { id: 'p-web', name: 'Website launch', parent_id: 'p-work' },
  { id: 'p-home', name: 'Home', parent_id: null },
]
const labels = [label('l-errand', 'errand', HEX.orange), label('l-deep', 'deep-work', HEX.violet)]

/** The quick add sits under the page header, in the list's width. */
function Frame({ children }: { children: ReactNode }) {
  return <div className="max-w-3xl rounded-card border border-default bg-surface px-3 py-2 shadow-1">{children}</div>
}

/** Empty: the placeholder names the list; nothing under the field (lean-chrome D1). */
export const Empty: StoryObj = {
  render: () => <Frame><QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint /></Frame>,
}

/** The filled field (quick-add-field-surface) and the viewer's disabled one; the workbench shows each story in light and dark. */
function SurfaceFrame() {
  return (
    <div className="grid max-w-3xl gap-3">
      <Frame><QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint /></Frame>
      <Frame><ReadOnlyQuickAdd /></Frame>
    </div>
  )
}
export const Surface: StoryObj = { render: () => <SurfaceFrame /> }

/** The same under the high-contrast presentation, where the fill cannot differ from the page and a border carries the field. */
function HighContrastSurface() {
  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-contrast', 'high')
    return () => root.removeAttribute('data-contrast')
  }, [])
  return <SurfaceFrame />
}
export const SurfaceHighContrast: StoryObj = { render: () => <HighContrastSurface /> }

/** A typed line with every attribute: the date, a nested project, a label, the priority and an estimate become chips. */
export const WithChips: StoryObj = {
  render: () => (
    <Frame>
      <QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint
        initialValue="Call the bank tomorrow 3pm #Website @errand p1 +30m" />
    </Frame>
  ),
}

/** A label the account does not have yet: the chip says "new", and × keeps the word as text. */
export const NewLabel: StoryObj = {
  render: () => (
    <Frame>
      <QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint initialValue="Book the dentist @health" />
    </Frame>
  ),
}

/** Typing `#web`: the project list under the field, Create last (smart-title-tokens). */
function Suggesting({ line }: { line: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(line.length, line.length)
    el.dispatchEvent(new Event('select', { bubbles: true }))
    el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))
  }, [line])
  return (
    <Frame>
      <div className="pb-48">
        <QuickAdd ref={ref} placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint initialValue={line} />
      </div>
    </Frame>
  )
}

export const ProjectSuggestions: StoryObj = { render: () => <Suggesting line="Plan the launch #web" /> }

/** A field button pressed (floating-surfaces D4): its list, or the calendar, floats under the button on the overlay surface. */
function FromButton({ button }: { button: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => ref.current?.querySelector<HTMLButtonElement>(button)?.click(), 50)
    return () => clearTimeout(timer)
  }, [button])
  return (
    <div ref={ref} className="pb-[26rem]">
      <Frame>
        <QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint initialValue="Plan the trip" />
      </Frame>
    </div>
  )
}

export const PriorityFromButton: StoryObj = { render: () => <FromButton button='[data-quick-add-tool="priority"]' /> }
export const CalendarFromButton: StoryObj = { render: () => <FromButton button="[data-quick-add-calendar]" /> }

/** A #token that names no project stays in the title, and a grey chip says so; a new label is named. */
export const UnmatchedToken: StoryObj = {
  render: () => (
    <Frame>
      <QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint
        initialValue="Rake leaves #gardn @urgent tomorrow" />
    </Frame>
  ),
}

/** The quick-add palette (palette-quick-add D2): field rows with values, hints and the token that sets each. */
export const Palette: StoryObj = {
  render: () => (
    <div className="max-w-[40rem] overflow-hidden rounded-popover border border-strong bg-pop shadow-3">
      <QuickAdd layout="palette" placeholder="Add a task…" projects={projects} labels={labels} onAdd={noop} onAddAndOpen={noop} hideHint
        initialValue="Call the bank tomorrow 3pm #Website @errand p2" escape={{ label: 'Close', run: () => {} }} />
    </div>
  ),
}

/** The phone's sheet (palette-quick-add D7): neutral chips, a dashed placeholder for the label, the tool row and send. */
export const PhoneSheet: StoryObj = {
  render: () => (
    <div className="max-w-sm rounded-t-popover border-t border-strong bg-pop pt-3 shadow-3">
      <QuickAdd layout="sheet" placeholder="Add a task…" projects={projects} labels={labels} onAdd={noop} hideHint initialValue="Call the bank tomorrow 3pm #Home" />
    </div>
  ),
}

/** The sheet's date tool open (phone-quickadd-date-picker): tomorrow at 17:00 picked, on a fixed day. */
export const PhoneSheetDatePicker: StoryObj = {
  render: () => (
    <div className="max-w-sm rounded-t-popover border-t border-strong bg-pop pt-3 shadow-3">
      <LineDatePicker id="story-line-date" due={{ date: '2026-11-22', time: '17:00' }} onPick={() => {}} today="2026-11-21" />
    </div>
  ),
}

/** A long line wraps (quick-add-notes D1), and Shift+Enter opened the notes under it (D2). */
function WithNotesStory({ layout }: { layout: 'line' | 'sheet' }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => {
      ref.current?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true, cancelable: true }))
      const notes = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Notes"]')
      if (!notes) return
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(notes, 'https://example.com/the-long-read')
      notes.dispatchEvent(new Event('input', { bubbles: true }))
    })
    return () => clearTimeout(timer)
  }, [])
  const line = 'Read the long piece about local-first software and write down the three ideas worth trying in OpenTodo tomorrow #Work'
  return layout === 'sheet'
    ? <div className="max-w-sm rounded-t-popover border-t border-strong bg-pop pt-3 shadow-3"><QuickAdd ref={ref} layout="sheet" placeholder="Add a task…" projects={projects} labels={labels} onAdd={noop} hideHint initialValue={line} /></div>
    : <Frame><QuickAdd ref={ref} placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint initialValue={line} /></Frame>
}

export const WithNotes: StoryObj = { render: () => <WithNotesStory layout="line" /> }
export const PhoneSheetWithNotes: StoryObj = { render: () => <WithNotesStory layout="sheet" /> }

/** A pasted list (paste-to-tasks D1): the offer under the empty field, five lines as they will be titled and how many more. */
export const PasteOffer: StoryObj = {
  render: function PasteOfferStory() {
    const field = useRef<HTMLDivElement>(null)
    return (
      <Frame>
        <div ref={field}><QuickAdd placeholder="Add a task to Inbox" projects={projects} labels={labels} onAdd={noop} hideHint /></div>
        <PasteOfferPanel anchor={field} kind="tasks" lines={['Milk', 'Eggs', 'Bread', 'Butter', 'Strawberry jam', 'Tea', 'Rice']}
          onClose={() => {}} onConfirm={noop} onPasteAsLine={() => {}} />
      </Frame>
    )
  },
}

/** From 768 px the list's add field is the bar at the bottom of the column (bottom-bar D1): its raised surface over the page's fade. */
function BarFrame({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-72 max-w-3xl flex-col rounded-card border border-default bg-surface px-6">
      <div className="mt-auto bottom-bar" data-quick-add-row data-bottom-bar><div className="bottom-bar-inner">{children}</div></div>
    </div>
  )
}
export const InTheBar: StoryObj = {
  render: () => <BarFrame><QuickAdd placeholder="Add a task for today…" projects={projects} labels={labels} onAdd={noop} hideHint /></BarFrame>,
}

/** The bar with a typed line: the chips sit above the field inside the bar's surface. */
export const InTheBarWithChips: StoryObj = {
  render: () => (
    <BarFrame>
      <QuickAdd placeholder="Add a task for today…" projects={projects} labels={labels} onAdd={noop} hideHint
        initialValue="Send the invoice friday #Work @errand p1" />
    </BarFrame>
  ),
}

/** The bar takes the tint of the project the line names (bottom-bar-tint). */
export const InTheBarWithProjectTint: StoryObj = {
  render: () => (
    <BarFrame>
      <QuickAdd placeholder="Add a task for today…" bar projects={[{ id: 'p-garden', name: 'Garden', parent_id: null, color: HEX.green }]} labels={labels} onAdd={noop} hideHint
        initialValue="Plant the tulips saturday #Garden" />
    </BarFrame>
  ),
}
