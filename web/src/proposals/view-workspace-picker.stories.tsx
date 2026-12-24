import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Icon, type IconName } from '../ui'

const meta: Meta = { title: 'Proposals/view-workspace-picker', tags: ['no-visual', '!autodocs'] }
export default meta

const lists = [['Heute', 'sun'], ['Demnächst', 'calendar-check'], ['Eingang', 'inbox']] as const
const scopes = ['Alle Arbeitsbereiche', 'Privat', 'Arbeit', 'Verein']
function Mark({ on }: { on: boolean }) {
  return <span className={'grid size-5 place-items-center rounded-md border ' + (on ? 'bg-accent border-accent text-on-accent' : 'border-strong')}>{on && <Icon name="check" />}</span>
}
function Picker({ chips = false }: { chips?: boolean }) {
  function row(name: string, icon: IconName, on: boolean, value?: string) {
    return <div className="flex items-center gap-3 px-3.5 py-3.5 text-body font-medium text-strong">
      <Icon name={icon} size="md" className={on ? 'text-accent' : 'text-muted'}/>
      <div className="flex-1">{name}</div>
      {value && !chips && <span className="flex items-center gap-1 text-meta text-accent">{value}<Icon name="chevron-down" className={name === 'Heute' ? 'rotate-180' : ''}/></span>}
      <Mark on={on}/>
    </div>
  }
  return <div lang="de" className="mx-auto max-w-[390px] rounded-t-3xl bg-surface px-4 pb-6 pt-2 shadow-lg">
    <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted opacity-40"/>
    <div className="mb-4 flex items-center justify-between"><h2 className="text-xl font-semibold text-strong">Ansichten wählen</h2><Button variant="primary">Speichern</Button></div>
    <div className="divide-y divide-soft overflow-hidden rounded-2xl border border-soft bg-raised">
      {lists.map(([name, icon], i) => <div key={name}>
        {row(name, icon, i !== 1, i === 0 ? 'Privat, Verein' : i === 2 ? 'Arbeit' : undefined)}
        {chips && i !== 1 && <div className="flex flex-wrap gap-2 px-3 pb-3">{scopes.map((s, j) => <span key={s} className={'rounded-full border px-3 py-1.5 text-meta font-medium '+ ((i === 0 ? j % 2 : j === 2) ? 'border-accent bg-accent-soft text-accent' : 'border-soft text-muted')}>{s}</span>)}</div>}
        {!chips && i === 0 && <div className="bg-surface px-4 pb-1 pl-11">{scopes.map((s,j) => <div key={s} className="flex items-center justify-between py-3 text-body">{s}<Mark on={j % 2 === 1}/></div>)}</div>}
      </div>)}
    </div>
    {['Privat','Arbeit'].map((s, i) => <div key={s}>
      <h3 className="mb-2 mt-5 text-meta font-semibold text-muted">{s}</h3>
      <div className="divide-y divide-soft rounded-2xl border border-soft bg-raised">
        {row(i ? 'Produktstart' : 'Garten','folder',false)}
        {row(i ? 'Fokus' : 'Diese Woche','list-checks',!!i)}
      </div>
    </div>)}
  </div>
}
export const A: StoryObj = { name: 'A · Expand a view', render: () => <Picker /> }
export const B: StoryObj = { name: 'B · Always show choices', render: () => <Picker chips /> }
