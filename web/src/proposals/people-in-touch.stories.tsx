import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { Avatar, Badge, Button, Icon, IconButton, SegmentedControl, type HueName, type IconName } from '../ui'

// Design proposal for OpenSpec change people-in-touch (docs/design-system.md "Proposing a
// design"): birthdays and the people to hear from in Today, in three drawings; then what is
// the same in all of them: a person's dates, gift ideas and circles, and All people by circle.
// Drawn with the shared primitives and fixture data; deleted when the change is archived.

const P: Record<string, { name: string; hue: HueName }> = {
  marta: { name: 'Marta Ferri', hue: 'orange' }, priya: { name: 'Priya Nair', hue: 'violet' }, jonas: { name: 'Jonas Weber', hue: 'lime' }, giulia: { name: 'Giulia', hue: 'pink' }, mum: { name: 'Mum', hue: 'indigo' }, tom: { name: 'Tom Okafor', hue: 'teal' }, yusuf: { name: 'Yusuf Demir', hue: 'green' },
}
const Face = ({ id, size = 'sm' }: { id: string; size?: 'sm' | 'md' | 'xl' | 'hero' }) => <Avatar id={id} name={P[id]!.name} hue={P[id]!.hue} size={size} />

const Task = ({ title, meta }: { title: string; meta?: string }) => (
  <li className="flex min-h-11 items-start gap-3 py-2">
    <span className="mt-0.5 h-4.5 w-4.5 shrink-0 rounded-full border-2 border-input" />
    <span className="min-w-0"><span className="block text-body text-default">{title}</span>{meta && <span className="block text-meta text-muted">{meta}</span>}</span>
  </li>
)
const Group = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => (
  <section className="mb-6">
    <h2 className="border-b border-soft py-2 text-meta font-semibold text-muted">{title}{count !== undefined && <span className="ps-2 font-normal text-faint">{count}</span>}</h2>
    {children}
  </section>
)
const Today = ({ above, lead, children }: { above?: ReactNode; lead?: ReactNode; children?: ReactNode }) => (
  <div className="min-h-[44rem] bg-canvas p-4 sm:p-8">
    <h1 className="text-display text-strong">Today</h1>
    <p className="mb-5 mt-1 text-body text-muted">{lead ?? <><b className="font-semibold text-default">4 tasks today.</b> Site visit at 14:00.</>}</p>
    {above}
    <Group title="Today" count={4}>
      <ul><Task title="Send Marco the floor plan" meta="Home renovation" /><Task title="Book the ferry" meta="17:00" /><Task title="Water the plants" /><Task title="Pay the deposit" meta="Home renovation" /></ul>
    </Group>
    {children}
  </div>
)

const Pill = ({ id, icon, say }: { id: string; icon?: IconName; say: string }) => (
  <li className="flex h-9 items-center gap-2 rounded-full bg-sunken pe-3 ps-1.5 text-body text-default">
    <Face id={id} />{icon && <Icon name={icon} className="text-muted" />}{P[id]!.name}<span className="text-meta text-muted">{say}</span>
  </li>
)
const Pills = () => (
  <ul aria-label="People" className="mb-6 flex flex-wrap gap-2">
    <Pill id="marta" icon="gift" say="turns 41 today" /><Pill id="priya" say="2 months" /><Pill id="mum" say="9 days" />
  </ul>
)
const PersonRow = ({ id, icon, say, actions = true }: { id: string; icon?: IconName; say: string; actions?: boolean }) => (
  <li className="flex min-h-14 items-center gap-3 py-2">
    <Face id={id} size="md" />
    <span className="min-w-0 flex-1"><span className="block truncate text-body text-strong">{P[id]!.name}</span><span className="flex items-center gap-1.5 text-meta text-muted">{icon && <Icon name={icon} />}{say}</span></span>
    {actions && <span className="flex items-center gap-1"><Button size="sm" variant="secondary" icon="check">In touch</Button><IconButton icon="ellipsis" size="sm" label="More" /></span>}
  </li>
)

const Heading = ({ children, plus }: { children: ReactNode; plus?: boolean }) => <h2 className="flex items-center justify-between pb-1 text-meta font-semibold text-muted">{children}{plus && <IconButton icon="plus" size="sm" label="Add" />}</h2>
const Fact = ({ name, say, soon }: { name: string; say: string; soon?: string }) => <li className="py-1.5"><span className="block text-body text-default">{name}</span><span className="text-meta text-muted">{say}{soon && <span className="text-accent"> · {soon}</span>}</span></li>

const Details = () => (
  <div className="space-y-6">
    <section>
      <Heading>In touch</Heading>
      <p className="py-1 text-body text-default">3 weeks ago<span className="text-muted"> · every month</span></p>
      <div className="mt-1 flex flex-wrap items-center gap-2"><Button size="sm" variant="secondary" icon="check">In touch today</Button></div>
    </section>
    <section>
      <Heading>Circles</Heading>
      <p className="flex flex-wrap gap-1.5 py-1"><Badge hue="orange">Close friends</Badge><Badge hue="teal">Sailing</Badge></p>
    </section>
    <section>
      <Heading>Dates</Heading>
      <ul><Fact name="Birthday" say="5 January 1986" soon="in 8 days, turns 41" /><Fact name="Moved to Lisbon" say="12 September" /></ul>
    </section>
    <section>
      <Heading>Gift ideas</Heading>
      <p className="whitespace-pre-line text-body text-default">{'The book on azulejos\nA ticket for the jazz festival'}</p>
    </section>
    <section>
      <Heading>To remember</Heading>
      <p className="text-body text-default">Vegetarian. Her brother is Paolo.</p>
    </section>
  </div>
)

const PersonPage = () => (
  <div className="min-h-[50rem] bg-canvas p-4 sm:p-8" data-hue="orange">
    <div className="h-20 rounded-card bg-hue-solid/30" />
    <div className="-mt-9 mb-6 flex items-end gap-4 px-4"><span className="rounded-full ring-4 ring-canvas"><Face id="marta" size="hero" /></span><p className="flex-1 text-display text-strong">Marta Ferri</p></div>
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="min-w-0 flex-1">
        <Group title="To talk about" count={2}><ul><Task title="The jazz festival in July: go together?" /><Task title="How is the kiln in the new studio?" /></ul></Group>
        <Group title="To do" count={1}><ul><Task title="Send her the book about Lisbon tiles" /></ul></Group>
      </div>
      <aside className="sm:w-72 sm:border-s sm:border-soft sm:ps-6"><Details /></aside>
    </div>
  </div>
)

const CIRCLES: { name: string; hue: HueName; every: string; who: [string, string][] }[] = [
  { name: 'Family', hue: 'red', every: 'Every week', who: [['mum', '9 days ago'], ['giulia', '3 days ago']] },
  { name: 'Close friends', hue: 'orange', every: 'Every month', who: [['priya', '2 months ago'], ['marta', '3 weeks ago'], ['tom', '3 weeks ago']] },
  { name: 'Work', hue: 'blue', every: '', who: [['jonas', '2 months ago'], ['yusuf', '6 weeks ago']] },
]
const Circles = () => (
  <div className="min-h-[50rem] bg-canvas p-4 sm:p-8">
    <header className="mb-6 flex items-center justify-between gap-3"><h1 className="text-display text-strong">People</h1><Button variant="primary" size="sm" icon="plus">New person</Button></header>
    <SegmentedControl label="Show" value="circles" onChange={() => {}} options={[{ id: 'all', label: 'Everyone' }, { id: 'circles', label: 'Circles' }]} className="mb-6" />
    {CIRCLES.map((c) => (
      <section key={c.name} data-hue={c.hue} className="mb-5 rounded-card bg-hue-soft p-4 sm:p-5">
        <h2 className="flex items-baseline gap-2 text-h2 text-strong">{c.name}<span className="text-meta font-normal text-hue">{c.every}</span></h2>
        <ul className="mt-3 flex flex-wrap gap-x-2 gap-y-4">
          {c.who.map(([id, when]) => <li key={id} className="flex w-28 flex-col items-start gap-1.5"><span className="rounded-full ring-4 ring-canvas"><Face id={id} size="xl" /></span><span className="mt-1 w-full truncate text-body text-strong">{P[id]!.name}</span><span className="text-meta text-default">{when}</span></li>)}
        </ul>
      </section>
    ))}
  </div>
)

const meta: Meta = { title: 'Proposals/people-in-touch', tags: ['no-visual', '!autodocs'], parameters: { layout: 'fullscreen' } }
export default meta
export const APills: StoryObj = { name: 'A: Pills above the tasks', render: () => <Today above={<Pills />} /> }
export const BGroup: StoryObj = { name: 'B: A group under the tasks', render: () => <Today><Group title="People" count={3}><ul><PersonRow id="marta" icon="gift" say="Turns 41 today" actions={false} /><PersonRow id="priya" say="2 months ago, every month" /><PersonRow id="mum" say="9 days ago, every week" /></ul></Group></Today> }
export const CSentence: StoryObj = { name: 'C: In the day’s sentence', render: () => <Today lead={<><b className="font-semibold text-default">4 tasks today.</b> Site visit at 14:00. <u className="underline-offset-2">Marta turns 41</u>, and it is time to hear from <u className="underline-offset-2">Priya</u> and <u className="underline-offset-2">Mum</u>.</>} /> }
export const DPerson: StoryObj = { name: 'D: A person’s page', render: () => <PersonPage /> }
export const ECircles: StoryObj = { name: 'E: Circles', render: () => <Circles /> }
