import type { Meta, StoryObj } from '@storybook/react-vite'
import { useEffect, useState } from 'react'
import { setShortcutHints } from '../lib/shortcutHints'
import { SegmentedControl } from './SegmentedControl'

const meta: Meta = { title: 'UI/Segmented control' }
export default meta

type Scope = 'this' | 'all'

function Scoped({ initial }: { initial: Scope }) {
  const [value, setValue] = useState<Scope>(initial)
  return (
    <SegmentedControl label="Edit scope" value={value} onChange={setValue}
      options={[{ id: 'this', label: 'This occurrence' }, { id: 'all', label: 'All occurrences' }]} />
  )
}

/** The occurrence panel's scope (series-exceptions D5): This occurrence selected, as opened from a projection. */
export const ThisOccurrence: StoryObj = {
  render: () => <div className="w-80 bg-surface p-4"><Scoped initial="this" /></div>,
}

/** Opened from the series row: All occurrences selected; arrow keys move the choice. */
export const AllOccurrences: StoryObj = {
  render: () => <div className="w-80 bg-surface p-4"><Scoped initial="all" /></div>,
}

/** Three scopes on a later occurrence (series-split D6): This and following between the two; long labels wrap on a phone. */
export const ThisAndFollowing: StoryObj = {
  render: () => (
    <div className="w-72 bg-surface p-4">
      <SegmentedControl label="Edit scope" value="following" onChange={() => {}} wrap
        options={[{ id: 'this', label: 'This occurrence' }, { id: 'following', label: 'This and following' }, { id: 'all', label: 'All occurrences' }]} />
    </div>
  ),
}

/** Three options, and disabled (a viewer of the shared project). */
export const ThreeAndDisabled: StoryObj = {
  render: () => (
    <div className="flex w-96 flex-col items-start gap-3 bg-surface p-4">
      <SegmentedControl label="Span" value="week" onChange={() => {}}
        options={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
      <SegmentedControl label="Edit scope" value="this" onChange={() => {}} disabled
        options={[{ id: 'this', label: 'This occurrence' }, { id: 'all', label: 'All occurrences' }]} />
    </div>
  ),
}

const SPACES = {
  en: [{ id: 'tasks', label: 'Tasks', icon: 'list-checks' }, { id: 'notes', label: 'Notes', icon: 'notebook-pen' }, { id: 'habits', label: 'Habits', icon: 'leaf' }, { id: 'goals', label: 'Goals', icon: 'flag' }, { id: 'people', label: 'People', icon: 'users' }],
  de: [{ id: 'tasks', label: 'Aufgaben', icon: 'list-checks' }, { id: 'notes', label: 'Notizen', icon: 'notebook-pen' }, { id: 'habits', label: 'Gewohnheiten', icon: 'leaf' }, { id: 'goals', label: 'Vorhaben', icon: 'flag' }, { id: 'people', label: 'Personen', icon: 'users' }],
} as const

function Spaces({ lang, count, initial, digits = false }: { lang: 'en' | 'de'; count: 2 | 3 | 5; initial: string; digits?: boolean }) {
  const [value, setValue] = useState(initial)
  const options = SPACES[lang].slice(0, count).map((o, i) => (digits ? { ...o, hint: String(i + 1) } : o))
  return <SegmentedControl label="Space" value={value} onChange={setValue} labels="selected" className="w-full" options={options} />
}

/** "Show shortcut hints" on while the story is shown, as the device setting turns it on. */
function HintsOn({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  useEffect(() => { setShortcutHints(true); setReady(true); return () => setShortcutHints(false) }, [])
  return ready ? children : null
}

/** The sidebar's space switch (habits-space D1): icon squares, the selected space with its name, only its icon when five leave no room for the name (space-switch-keys D2); at the sidebar's width in English and German. */
export const IconsSelectedLabel: StoryObj = {
  render: () => (
    <div className="flex w-58 flex-col gap-3 bg-surface p-3">
      <Spaces lang="en" count={2} initial="tasks" />
      <Spaces lang="en" count={3} initial="habits" />
      <Spaces lang="de" count={2} initial="notes" />
      <Spaces lang="de" count={3} initial="habits" />
      <Spaces lang="en" count={5} initial="people" />
      <Spaces lang="de" count={5} initial="people" />
    </div>
  ),
}

/** With "Show shortcut hints" on (space-switch-digits D2): each option's position digit in its corner, the switch as tall as without. */
export const IconsWithDigits: StoryObj = {
  render: () => (
    <HintsOn>
      <div className="flex w-58 flex-col gap-4 bg-surface p-3">
        <Spaces lang="en" count={3} initial="tasks" digits />
        <Spaces lang="en" count={5} initial="people" digits />
        <Spaces lang="de" count={5} initial="notes" digits />
      </div>
    </HintsOn>
  ),
}
