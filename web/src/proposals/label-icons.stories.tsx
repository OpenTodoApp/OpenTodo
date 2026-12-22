import type { Meta, StoryObj } from '@storybook/react-vite'
import { CatalogueIcon, HUES, hueFor, Icon, ToneText, type HueName } from '../ui'
import { ProjectMark } from '../app/ProjectMark'

// OpenSpec change label-icons: a label may carry an optional icon from the same catalogue as
// projects, sections and views. A label without an icon looks exactly as today. The open
// question is where the icon shows:
//   A  the sidebar, the Labels page and the label's page header, in place of the colour dot;
//      the chips on task rows stay as they are (name on a tint);
//   B  as A, and the chips on rows show the icon before the name;
//   C  as B on wide screens; on the phone a chip with an icon shows the icon only.
// Deleted when the change is archived.
const hex = (name: HueName) => HUES.find((h) => h.name === name)!.hex
type L = { id: string; name: string; color: string; icon: string | null; count: number }
const LABELS: L[] = [
  { id: 'errand', name: 'errand', color: hex('green'), icon: 'shopping-cart', count: 4 },
  { id: 'call', name: 'call', color: hex('violet'), icon: 'phone', count: 2 },
  { id: 'home', name: 'home', color: hex('orange'), icon: 'house', count: 6 },
  { id: 'deep', name: 'deep work', color: hex('blue'), icon: null, count: 3 },
]
const by = (id: string) => LABELS.find((l) => l.id === id)!
const TASKS = [
  { title: 'Buy batteries for the smoke alarm', date: 'Today', labels: ['errand', 'home'] },
  { title: 'Call the dentist to move the appointment', date: 'Today', labels: ['call'] },
  { title: 'Write the quarterly plan', date: 'Tomorrow', labels: ['deep'] },
  { title: 'Pick up the parcel at the post office', date: 'Fri 26 Dec', labels: ['errand'] },
]

type Variant = 'A' | 'B' | 'C'

function Chip({ label, variant }: { label: L; variant: Variant }) {
  const icon = variant !== 'A' && label.icon
  return (
    <span data-hue={hueFor(label.color)} className="inline-flex max-w-32 min-w-0 items-center gap-1 rounded-chip bg-hue-soft px-1.5 py-px text-meta text-hue">
      {icon && <CatalogueIcon name={label.icon} size="xs" />}
      <span className={`truncate${icon && variant === 'C' ? ' max-sm:sr-only' : ''}`}>{label.name}</span>
    </span>
  )
}

function Sidebar() {
  return (
    <nav aria-label="Labels" className="w-full shrink-0 sm:w-56">
      <p className="px-1.5 pb-1 text-meta font-medium text-faint">Labels</p>
      {LABELS.map((l) => (
        <div key={l.id} className={`flex items-center gap-2 rounded-control px-1.5 py-1.5 text-body ${l.id === 'errand' ? 'bg-sunken font-medium text-strong dark:bg-raised' : 'text-muted'}`}>
          <span className="flex w-4 justify-center"><ProjectMark project={l} /></span>
          <span className="flex-1 truncate">{l.name}</span>
          <span className="text-meta text-faint">{l.count}</span>
        </div>
      ))}
    </nav>
  )
}

function Page({ variant }: { variant: Variant }) {
  const errand = by('errand')
  return (
    <div className="min-w-0 flex-1">
      <h1 className="flex items-center gap-2 text-title font-semibold text-strong">
        <ProjectMark project={errand} size="md" />{errand.name}
      </h1>
      <p className="mb-3 mt-4 text-meta font-medium text-faint">Today</p>
      <ul className="divide-y divide-default">
        {TASKS.map((task) => (
          <li key={task.title} className="flex items-start gap-3 py-2.5">
            <span className="mt-0.5 size-4 shrink-0 rounded-full border border-strong" />
            <div className="min-w-0 flex-1">
              <p className="text-body text-strong">{task.title}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <ToneText tone={task.date === 'Today' ? 'accent' : 'muted'}>{task.date}</ToneText>
                {task.labels.map((id) => <Chip key={id} label={by(id)} variant={variant} />)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Picker() {
  return (
    <div className="max-w-80 rounded-card border border-default bg-raised p-2 shadow-far">
      <p className="px-1.5 pb-1 text-meta font-medium text-faint">Appearance of errand</p>
      <div className="flex flex-wrap gap-1 px-1.5 py-1">
        {HUES.slice(0, 8).map((h) => <span key={h.name} data-hue={h.name} className={`size-5 rounded-full bg-hue-solid ${h.name === 'green' ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''}`} />)}
      </div>
      <div className="flex flex-wrap gap-1 px-1.5 py-1 text-muted">
        <span className="flex size-7 items-center justify-center rounded-control border border-dashed border-strong"><span data-hue="green" className="size-2.5 rounded-full bg-hue-solid" /></span>
        {['shopping-cart', 'phone', 'house', 'briefcase', 'book-open', 'brain'].map((n) => (
          <span key={n} data-hue="green" className={`flex size-7 items-center justify-center rounded-control ${n === 'shopping-cart' ? 'bg-hue-soft text-hue-solid' : ''}`}><CatalogueIcon name={n} /></span>
        ))}
        <span className="flex size-7 items-center justify-center rounded-control"><Icon name="search" size="sm" /></span>
      </div>
    </div>
  )
}

function Proposal({ variant }: { variant: Variant }) {
  return (
    <div className="flex max-w-[60rem] flex-col gap-8 sm:flex-row">
      <div className="flex flex-col gap-6"><Sidebar /><Picker /></div>
      <Page variant={variant} />
    </div>
  )
}

const meta: Meta = { title: 'Proposals/label-icons', tags: ['no-visual', '!autodocs'] }
export default meta
export const AListsOnly: StoryObj = { name: 'A: Sidebar and page only', render: () => <Proposal variant="A" /> }
export const BChipsToo: StoryObj = { name: 'B: Chips too', render: () => <Proposal variant="B" /> }
export const CIconOnPhone: StoryObj = { name: 'C: Icon only on phone', render: () => <Proposal variant="C" /> }
