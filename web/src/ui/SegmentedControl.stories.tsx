import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { SegmentedControl } from './SegmentedControl'

const meta: Meta = { title: 'UI/Segmented control', component: SegmentedControl }
export default meta

type Scope = 'this' | 'all'

function Scoped({ initial }: { initial: Scope }) {
  const [value, setValue] = useState<Scope>(initial)
  return (
    <SegmentedControl label="Edit scope" value={value} onChange={setValue}
      options={[{ value: 'this', label: 'This occurrence' }, { value: 'all', label: 'All occurrences' }]} />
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
        options={[{ value: 'this', label: 'This occurrence' }, { value: 'following', label: 'This and following' }, { value: 'all', label: 'All occurrences' }]} />
    </div>
  ),
}

/** Three options, and disabled (a viewer of the shared project). */
export const ThreeAndDisabled: StoryObj = {
  render: () => (
    <div className="flex w-96 flex-col items-start gap-3 bg-surface p-4">
      <SegmentedControl label="Span" value="week" onChange={() => {}}
        options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      <SegmentedControl label="Edit scope" value="this" onChange={() => {}} disabled
        options={[{ value: 'this', label: 'This occurrence' }, { value: 'all', label: 'All occurrences' }]} />
    </div>
  ),
}

const SPACES = {
  en: [{ value: 'tasks', label: 'Tasks', icon: 'list-checks' }, { value: 'notes', label: 'Notes', icon: 'notebook-pen' }, { value: 'habits', label: 'Habits', icon: 'leaf' }],
  de: [{ value: 'tasks', label: 'Aufgaben', icon: 'list-checks' }, { value: 'notes', label: 'Notizen', icon: 'notebook-pen' }, { value: 'habits', label: 'Gewohnheiten', icon: 'leaf' }],
} as const

function Spaces({ lang, count, initial }: { lang: 'en' | 'de'; count: 2 | 3; initial: string }) {
  const [value, setValue] = useState(initial)
  return <SegmentedControl label="Space" value={value} onChange={setValue} labels="selected" className="w-full" options={SPACES[lang].slice(0, count)} />
}

/** The sidebar's space switch (habits-space D1): icon squares, the selected space with its name; at the sidebar's width in English and German. */
export const IconsSelectedLabel: StoryObj = {
  render: () => (
    <div className="flex w-58 flex-col gap-3 bg-surface p-3">
      <Spaces lang="en" count={2} initial="tasks" />
      <Spaces lang="en" count={3} initial="habits" />
      <Spaces lang="de" count={2} initial="notes" />
      <Spaces lang="de" count={3} initial="habits" />
    </div>
  ),
}
