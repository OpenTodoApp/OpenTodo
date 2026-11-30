import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { SegmentedControl } from './SegmentedControl'
import { PERIOD_KINDS, PERIOD_LABELS, type DashboardPeriod } from '../lib/stats'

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

/** The Statistics period chooser at the narrowest column that keeps it (51 rem less the page's padding): every label whole. */
function Periods() {
  const [value, setValue] = useState<DashboardPeriod>('this-month')
  return (
    <div className="w-[47rem] bg-surface">
      <SegmentedControl label="Period" value={value} onChange={setValue} options={PERIOD_KINDS.map((p) => ({ id: p, label: PERIOD_LABELS[p] }))} />
    </div>
  )
}

export const FivePeriods: StoryObj = { name: 'Five periods (Statistics)', render: () => <Periods /> }

/** The same in French, the longest locale. */
export const FivePeriodsFrench: StoryObj = { name: 'Five periods (Statistics), French', globals: { locale: 'fr' }, render: () => <Periods /> }
