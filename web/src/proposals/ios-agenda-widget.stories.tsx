import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Icon, type HueName, type IconName } from '../ui'

// Design proposal for OpenSpec change ios-agenda-widget (docs/design-system.md "Proposing a design"):
// the iPhone's Agenda widget, what is next today with tasks and calendar events together, at 12:10.
// A "Line": the items on a line of their project's icons, as the Calendar's proposed Day line.
// B "List": the time first, then a bar in the project's colour, as the app's agenda.
// Each story has the medium (338 x 158 pt) and the large size (338 x 354 pt).
// Fixture data; deleted when the change is archived.

type Item = { id: string; title: string; at?: string; day?: string; hue: HueName; icon: IconName; event?: boolean }
// What is still to come, then what is left open (its time has passed, or it has none), then tomorrow.
const ITEMS: Item[] = [
  { id: '1', title: 'Lunch with Marta', at: '13:00', hue: 'slate', icon: 'calendar-days', event: true },
  { id: '2', title: 'Plan the team offsite', at: '14:00', hue: 'teal', icon: 'folder' },
  { id: '3', title: 'Call the plumber', at: '16:30', hue: 'orange', icon: 'folder' },
  { id: '4', title: 'Get three quotes for the kitchen', at: '10:00', hue: 'orange', icon: 'folder' },
  { id: '5', title: 'Renew passport', hue: 'pink', icon: 'folder' },
  { id: '6', title: 'Dentist', at: '9:00', day: 'Thu', hue: 'slate', icon: 'calendar-days', event: true },
]

function Widget({ large, line }: { large?: boolean; line?: boolean }) {
  const [done, setDone] = useState<Record<string, boolean>>({})
  const rows = large ? ITEMS : ITEMS.slice(0, 3)
  const left = ITEMS.filter((it) => !it.event && !done[it.id]).length
  return (
    <div className={`flex w-[338px] flex-col rounded-[24px] bg-surface p-4 shadow-2 ${large ? 'h-[354px]' : 'h-[158px]'}`}>
      <div className="mb-2 flex items-baseline gap-2"><span className="text-body font-semibold text-accent">Wed 14</span><span className="text-meta text-muted">{left} to do</span></div>
      <ol className="flex min-h-0 flex-1 flex-col justify-between">
        {rows.map((it, i) => {
          const when = [it.day, it.at].filter(Boolean).join(' ')
          return (
            <li key={it.id} className="flex items-center gap-2.5">
              {line ? (
                <span className="relative flex w-6 shrink-0 justify-center">
                  {i < rows.length - 1 && <span aria-hidden="true" className="absolute top-full h-4 border-s-2 border-default" />}
                  <span data-hue={it.hue} className="flex size-6 items-center justify-center rounded-full bg-[var(--hue-solid)] text-canvas"><Icon name={it.icon} size="xs" /></span>
                </span>
              ) : (
                <>
                  <span className="w-16 shrink-0 text-end text-meta tabular-nums text-muted">{when}</span>
                  <span data-hue={it.hue} className="h-7 w-1 shrink-0 rounded-full bg-[var(--hue-solid)]" />
                </>
              )}
              <span className={`min-w-0 flex-1 truncate text-body ${done[it.id] ? 'text-muted line-through' : 'text-strong'}`}>{it.title}</span>
              {line && <span className="shrink-0 text-meta tabular-nums text-muted">{when}</span>}
              {it.event ? <span className="w-5 shrink-0" /> : (
                <button type="button" role="checkbox" aria-checked={!!done[it.id]} aria-label={it.title} data-hue={it.hue} onClick={() => setDone({ ...done, [it.id]: !done[it.id] })}
                  className={`touch-target flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-[var(--hue-solid)] ${done[it.id] ? 'bg-[var(--hue-solid)] text-canvas' : ''}`}>
                  {done[it.id] && <Icon name="check" size="xs" />}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
const Sizes = ({ line }: { line?: boolean }) => <div className="-m-4 flex flex-wrap gap-6 bg-sunken p-6"><Widget line={line} /><Widget large line={line} /></div>

const meta: Meta = { title: 'Proposals/ios-agenda-widget', tags: ['no-visual', '!autodocs'] }
export default meta
export const ALine: StoryObj = { name: 'A: Line', render: () => <Sizes line /> }
export const BList: StoryObj = { name: 'B: List', render: () => <Sizes /> }
