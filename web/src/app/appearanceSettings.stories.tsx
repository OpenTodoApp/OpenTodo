import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { FIXED_DESTINATIONS, PROMOTABLE, type Appearance, type DestinationId, type HideablePrimary, type Promotable, type SidebarCounts } from '../lib/appearance'
import { deriveAccent } from '../lib/accentDerive'
import type { TextSize } from '../lib/textSize'
import { AppearanceView, SidebarView, TaskDetailsView } from './AppearanceSection'
import { TaskFieldsView } from './TaskFieldsSettings'
import { defaultLayout, type FieldLayout, taskFieldsOf } from '../lib/taskFields'
import { TabBarView, type PlaceOption } from './TabBarSettings'
import type { TabPlace } from '../lib/tabBar'
import type { IconName } from '../ui'

function Panel({ initial }: { initial: Appearance }) {
  const [v, setV] = useState(initial)
  const [size, setSize] = useState<TextSize>('default')
  const [own, setOwn] = useState(false)
  const values = v.custom ? deriveAccent(v.custom) : null
  return <AppearanceView value={v} ownColours={{ on: own, onChange: setOwn }} onMode={(mode) => setV({ ...v, mode })} onAccent={(accent) => setV({ ...v, accent })}
    custom={{ values, onPick: (hex) => setV({ ...v, accent: 'custom', custom: hex }) }} textSize={{ value: size, onChange: setSize }} />
}

// OpenSpec theming D9: checked by the a11y gate in light and dark; no screenshot
// baselines (tag no-visual), so CI keeps one baseline set.
const meta: Meta = { title: 'Settings/App/Appearance', tags: ['no-visual'] }
export default meta
export const Default: StoryObj = { render: () => <Panel initial={{ mode: 'system', accent: 'emerald' }} /> }
export const VioletDark: StoryObj = { render: () => <Panel initial={{ mode: 'dark', accent: 'violet' }} /> }
/** accent-colour D5: the Custom tile with a stored colour, while Teal is chosen. */
export const CustomKept: StoryObj = { render: () => <Panel initial={{ mode: 'light', accent: 'teal', custom: '#1f6feb' }} /> }

/** The sidebar card (sidebar-polish D1, D3): the counts choice, then the ordered destinations with handles, menus and switches. */
function Sidebar({ arranged = false }: { arranged?: boolean }) {
  const [promoted, setPromoted] = useState<Promotable[]>(['completed'])
  const [hidden, setHidden] = useState<HideablePrimary[]>([])
  const [schedule, setSchedule] = useState(true)
  const [counts, setCounts] = useState<SidebarCounts>('all')
  const [order, setOrder] = useState<DestinationId[]>(['today', 'inbox', 'completed', ...FIXED_DESTINATIONS.slice(2), ...PROMOTABLE.filter((p) => p !== 'completed')])
  return <SidebarView promoted={promoted} hidden={hidden} schedule={{ on: schedule, onChange: setSchedule }} arranged={arranged} counts={counts} onCounts={setCounts} order={order}
    onPromote={(id, on) => setPromoted((p) => (on ? [...p, id] : p.filter((x) => x !== id)))}
    onToggle={(id, on) => {
      if (id === 'inbox') return
      if ((PROMOTABLE as readonly string[]).includes(id)) setPromoted((p) => (on ? [...p, id as Promotable] : p.filter((x) => x !== id)))
      else setHidden((h) => (on ? h.filter((x) => x !== id) : [...h, id as HideablePrimary]))
    }}
    onMove={async (id, delta) => setOrder((o) => { const n = [...o]; const i = n.indexOf(id); n.splice(i + delta, 0, ...n.splice(i, 1)); return n })} />
}
export const SidebarCard: StoryObj = { render: () => <Sidebar /> }
export const SidebarCardArranged: StoryObj = { render: () => <Sidebar arranged /> }

/** The tab bar card (tab-bar-places D1): the four places, a saved view among them, Reset once chosen. */
function TabBarCard({ chosen = false }: { chosen?: boolean }) {
  const label = (id: TabPlace) => OPTIONS.find((o) => o.id === id)?.label ?? id
  const [ids, setIds] = useState<TabPlace[]>(chosen ? ['today', 'calendar', 'view:v1', 'projects'] : ['inbox', 'today', 'upcoming', 'projects'])
  const places = ids.map((id) => ({ id, label: label(id), icon: OPTIONS.find((o) => o.id === id)?.icon ?? 'rows-3' }))
  return <TabBarView places={places} options={OPTIONS} chosen={ids.join() !== 'inbox,today,upcoming,projects'}
    onChange={setIds} onReset={() => setIds(['inbox', 'today', 'upcoming', 'projects'])} />
}
const OPTIONS: (PlaceOption & { icon: IconName })[] = [
  { id: 'inbox', label: 'Inbox', group: 'place', icon: 'inbox' }, { id: 'today', label: 'Today', group: 'place', icon: 'sun' },
  { id: 'upcoming', label: 'Upcoming', group: 'place', icon: 'calendar-days' }, { id: 'calendar', label: 'Calendar', group: 'place', icon: 'calendar-range' },
  { id: 'projects', label: 'Projects', group: 'place', icon: 'folder' }, { id: 'view:v1', label: 'Next few days', group: 'view', icon: 'rows-3' },
  { id: 'project:p1', label: 'Home', group: 'project', icon: 'hash' },
]
export const TabBarDefault: StoryObj = { render: () => <TabBarCard /> }
export const TabBarChosen: StoryObj = { render: () => <TabBarCard chosen /> }

/** Task details with Fields (task-fields D5): the layout as the person left it, Start, Do, Deadline and Labels always, Energy hidden. */
function TaskDetailsCard({ chosen = false }: { chosen?: boolean }) {
  const [layout, setLayout] = useState<FieldLayout>(chosen ? taskFieldsOf({ task_fields: '+start,+do,+deadline,+labels,reminder,project,-energy,-location' }) : defaultLayout())
  return <TaskDetailsView value="panel" onChange={() => {}}
    fields={<TaskFieldsView layout={layout} onChange={(l) => setLayout({ ...l, chosen: true })} onReset={() => setLayout(defaultLayout())} />} />
}
export const TaskFieldsDefault: StoryObj = { render: () => <TaskDetailsCard /> }
export const TaskFieldsChosen: StoryObj = { render: () => <TaskDetailsCard chosen /> }
