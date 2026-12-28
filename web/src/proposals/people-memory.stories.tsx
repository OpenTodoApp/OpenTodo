import type { Meta, StoryObj } from '@storybook/react-vite'
import type { ReactNode } from 'react'
import { Avatar, Button, Icon, type HueName, type IconName } from '../ui'

// Design proposal for OpenSpec change people-memory (docs/design-system.md "Proposing a
// design"): the moments a person keeps with the people in their life. The Diary, a page of
// the People space, in three drawings, and the same moments on a person's page.
// Drawn with the shared primitives and fixture data; deleted when the change is archived.

const PEOPLE: Record<string, { name: string; hue: HueName }> = {
  marta: { name: 'Marta Ferri', hue: 'orange' }, tom: { name: 'Tom Okafor', hue: 'teal' }, giulia: { name: 'Giulia', hue: 'pink' }, mum: { name: 'Mum', hue: 'violet' }, yusuf: { name: 'Yusuf Demir', hue: 'green' },
}
type Scene = 'river' | 'hills' | 'sail'
interface Moment { id: string; icon: IconName; what: string; day: string; num: string; who: string[]; place?: string; text: string; photo?: Scene }
const MONTHS: { month: string; moments: Moment[] }[] = [
  { month: 'December', moments: [
    { id: 'a', icon: 'phone', what: 'Call', day: 'Fri', num: '25', who: ['giulia'], text: 'Night shifts until the end of the month. The tomatoes are doing well.' },
    { id: 'b', icon: 'users', what: 'Together', day: 'Sun', num: '20', who: ['giulia', 'mum'], place: 'Bologna', text: 'Sunday lunch. Mum’s knee is better, and she wants to see the hills again in spring.', photo: 'hills' },
    { id: 'c', icon: 'users', what: 'Together', day: 'Wed', num: '16', who: ['yusuf'], place: 'Milan', text: 'He left a pot of lentils on the doormat.' },
  ] },
  { month: 'July', moments: [
    { id: 'd', icon: 'users', what: 'Together', day: 'Sat', num: '18', who: ['marta', 'tom'], place: 'Cascais', text: 'First time sailing. Marta steered, Tom sang.', photo: 'sail' },
  ] },
]
const YEAR_AGO: Moment = { id: 'y', icon: 'users', what: 'Together', day: '28 December', num: '2025', who: ['marta', 'tom'], place: 'Lisbon', text: 'She showed me the river from the roof. We stayed until the lights came on.', photo: 'river' }

/** A drawn stand-in for a photo. */
function Photo({ scene, className = '' }: { scene: Scene; className?: string }) {
  const sky = { river: ['#2b3566', '#d98b83'], hills: ['#bfe0ee', '#f6e7c1'], sail: ['#f2a65a', '#f7d9a0'] }[scene]
  return (
    <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" role="img" aria-label="A photo" className={`block w-full ${className}`}>
      <defs><linearGradient id={`sky-${scene}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={sky[0]} /><stop offset="1" stopColor={sky[1]} /></linearGradient></defs>
      <rect width="320" height="200" fill={`url(#sky-${scene})`} />
      {scene === 'river' && <><circle cx="232" cy="42" r="12" fill="#fdf1cf" /><path d="M0 104h34v-18h30v26h26V80h36v30h30V90h28v22h34V84h34v22h32V94h36v30H0z" fill="#1d2342" /><rect y="120" width="320" height="80" fill="#3b4a82" /><path d="M20 128v60M66 128v44M112 128v64M160 128v40M206 128v58M252 128v46M298 128v60" stroke="#f3c77b" strokeOpacity=".5" strokeWidth="4" /></>}
      {scene === 'hills' && <><circle cx="60" cy="48" r="16" fill="#fff6d6" /><path d="M0 130 80 80l70 44 70-60 100 70v66H0z" fill="#9db8cf" /><path d="M0 156q80-46 160-10t160-14v68H0z" fill="#6f9c7c" /><path d="M0 180q100-30 320-4v24H0z" fill="#4b7a5e" /></>}
      {scene === 'sail' && <><circle cx="240" cy="96" r="22" fill="#fff0cf" /><rect y="118" width="320" height="82" fill="#2f6f8f" /><path d="M118 40v84H70z" fill="#fff" /><path d="M126 56v68h40z" fill="#f4e6d8" /><path d="M64 130h112l-16 18H82z" fill="#7a3e2b" /></>}
    </svg>
  )
}

const Who = ({ ids }: { ids: string[] }) => (
  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
    {ids.map((id) => <span key={id} className="inline-flex items-center gap-1.5 text-meta text-default"><Avatar id={id} name={PEOPLE[id].name} hue={PEOPLE[id].hue} size="sm" />{PEOPLE[id].name}</span>)}
  </span>
)

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="min-h-[50rem] bg-canvas p-4 sm:p-8">
    <header className="mb-6 flex items-center justify-between gap-3">
      <h1 className="text-display text-strong">{title}</h1>
      <Button variant="primary" size="sm" icon="plus">Keep a moment</Button>
    </header>
    {children}
  </div>
)

/** The same day in another year, over the diary. */
const YearAgo = () => (
  <section aria-label="A year ago" className="relative mb-8 overflow-hidden rounded-card">
    <Photo scene="river" className="h-64 sm:h-72" />
    <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 to-transparent p-4 pt-20 text-white sm:p-6 sm:pt-24">
      <p className="text-meta">A year ago today · {YEAR_AGO.place}</p>
      <p className="mt-1 max-w-[36rem] text-h2">{YEAR_AGO.text}</p>
      <p className="mt-1 text-meta">With Marta Ferri and Tom Okafor</p>
    </div>
  </section>
)

function Thread({ months = MONTHS, showWho = true }: { months?: typeof MONTHS; showWho?: boolean }) {
  return months.map(({ month, moments }) => (
    <section key={month} className="mb-8">
      <h2 className="mb-3 text-h2 text-strong">{month}</h2>
      <ol className="relative before:absolute before:inset-y-2 before:start-5 before:w-px before:bg-hue-solid/30" data-hue="slate">
        {moments.map((m) => (
          <li key={m.id} className="relative flex gap-4 pb-6 last:pb-0">
            <span data-hue={PEOPLE[m.who[0]].hue} className="z-1 flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full bg-canvas"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-hue-soft text-body font-semibold text-hue">{m.num}</span></span>
            <div className="min-w-0 flex-1 space-y-2 pt-2">
              <p className="text-meta text-muted">{[m.day, m.what, m.place].filter(Boolean).join(' · ')}</p>
              <p className="max-w-[40rem] text-body text-default">{m.text}</p>
              {m.photo && <Photo scene={m.photo} className="h-52 max-w-[30rem] rounded-card" />}
              {showWho && <Who ids={m.who} />}
            </div>
          </li>
        ))}
      </ol>
    </section>
  ))
}

const Wall = () => MONTHS.map(({ month, moments }) => (
  <section key={month} className="mb-8">
    <h2 className="mb-3 text-h2 text-strong">{month}</h2>
    <div className="gap-4 sm:columns-2 lg:columns-3">
      {moments.map((m) => (
        <article key={m.id} className="mb-4 break-inside-avoid overflow-hidden rounded-card border border-soft bg-surface shadow-1">
          {m.photo && <Photo scene={m.photo} className="h-44" />}
          <div className="space-y-2 p-4">
            <p className="text-meta text-muted">{[`${m.day} ${m.num}`, m.place].filter(Boolean).join(' · ')}</p>
            <p className="text-body text-default">{m.text}</p>
            <Who ids={m.who} />
          </div>
        </article>
      ))}
    </div>
  </section>
))

const Journal = () => (
  <div className="mx-auto max-w-[40rem] divide-y divide-soft">
    {MONTHS.flatMap(({ month, moments }) => moments.map((m) => (
      <article key={m.id} className="py-8 first:pt-0">
        <h2 className="text-h1 text-strong">{m.num} {month}</h2>
        <p className="mb-3 mt-1 flex items-center gap-1.5 text-meta text-muted"><Icon name={m.icon} />{[m.what, m.place].filter(Boolean).join(' in ')}</p>
        {m.photo && <Photo scene={m.photo} className="mb-4 h-72 rounded-card" />}
        <p className="mb-4 text-h3 font-normal text-default">{m.text}</p>
        <Who ids={m.who} />
      </article>
    )))}
  </div>
)

const PersonStory = () => (
  <div className="min-h-[50rem] bg-canvas p-4 sm:p-8">
    <div data-hue="orange">
      <div className="h-20 rounded-card bg-hue-solid/30" />
      <div className="-mt-9 mb-6 flex items-end gap-4 px-4"><Avatar id="marta" name="Marta Ferri" hue="orange" size="hero" className="ring-4 ring-canvas" /><h1 className="text-display text-strong">Marta Ferri</h1></div>
    </div>
    <div className="mb-6 flex gap-6 border-b border-soft text-body"><span className="pb-2 text-muted">Open 3</span><span aria-current="page" className="border-b-2 border-accent pb-2 font-semibold text-strong">Story</span><span className="pb-2 text-muted sm:hidden">Details</span></div>
    <div className="flex gap-6">
      <div className="min-w-0 flex-1">
        <Thread showWho={false} months={[MONTHS[1], { month: 'December 2025', moments: [{ ...YEAR_AGO, day: 'Sun', num: '28' }] }]} />
      </div>
      <aside className="hidden w-72 shrink-0 space-y-6 border-s border-soft ps-6 sm:block">
        <section><h2 className="pb-2 text-meta font-semibold text-muted">Dates</h2><p className="text-body text-default">Turns 41 on 5 January</p><p className="text-meta text-muted">In 8 days</p></section>
        <section><h2 className="pb-2 text-meta font-semibold text-muted">Her life</h2><ul className="space-y-3 text-body text-default"><li>Opened Studio Ferri<span className="block text-meta text-muted">2021</span></li><li>From Bologna to Lisbon<span className="block text-meta text-muted">2018</span></li></ul></section>
      </aside>
    </div>
  </div>
)

const meta: Meta = { title: 'Proposals/people-memory', tags: ['no-visual', '!autodocs'], parameters: { layout: 'fullscreen' } }
export default meta
export const AThread: StoryObj = { name: 'A: Thread', render: () => <Page title="Diary"><YearAgo /><Thread /></Page> }
export const BWall: StoryObj = { name: 'B: Wall', render: () => <Page title="Diary"><YearAgo /><Wall /></Page> }
export const CJournal: StoryObj = { name: 'C: Journal', render: () => <Page title="Diary"><Journal /></Page> }
export const DPerson: StoryObj = { name: 'D: On a person’s page', render: () => <PersonStory /> }
