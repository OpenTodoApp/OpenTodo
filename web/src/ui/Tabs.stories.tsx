import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Tabs } from './Tabs'

const meta: Meta<typeof Tabs> = { title: 'UI/Tabs', component: Tabs }
export default meta

function Simple() {
  const [tab, setTab] = useState('comments')
  return (
    <Tabs label="Task sections" value={tab} onChange={setTab} tabs={[{ value: 'comments', label: 'Comments', count: 3 }, { value: 'activity', label: 'Activity' }, { value: 'history', label: 'History' }]}>
      <p className="text-body">Panel: {tab}</p>
    </Tabs>
  )
}

export const Default: StoryObj = { render: () => <Simple /> }

const PHASED = [
  { value: 'inbox', label: 'Inbox', count: 3, group: 'Get clear' }, { value: 'sweep', label: 'Mind sweep', group: 'Get clear' },
  { value: 'back', label: 'Look back', count: 2, group: 'Get current' }, { value: 'waiting', label: 'Waiting', group: 'Get current' },
  { value: 'projects', label: 'Projects', count: 5, group: 'Get current' }, { value: 'ahead', label: 'Look ahead', group: 'Get current' },
  { value: 'someday', label: 'Someday', group: 'Get creative' },
]

function GroupedTabs() {
  const [tab, setTab] = useState('projects')
  return (
    <div className="max-w-sm">
      <Tabs label="Review steps" value={tab} onChange={setTab} tabs={PHASED}>
        <p className="text-body">Panel: {tab}</p>
      </Tabs>
    </div>
  )
}

/** Tabs in groups (the review's phases), wider than the column: the row scrolls sideways and keeps the selected tab in view. */
export const GroupedTabsAtPhoneWidth: StoryObj = { render: () => <GroupedTabs /> }
