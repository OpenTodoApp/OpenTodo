import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { Button, Icon, type IconName, SegmentedControl, SettingRow, SettingsSection, Switch } from '../ui'

// Design proposal for OpenSpec change settings-see-and-try (docs/design-system.md "Proposing a design").
// The direction chosen in the clickable prototypes: "A · See while you choose", plus B's
// "Try something new" on the Settings home. One line per row (no description), the scope
// said once beside the title, a live preview from sample data beside the controls, provider
// choices with Try it, and the features that are off offered with a sample. Fixture data;
// deleted when the change is archived.

type Choice<T extends string> = readonly { id: T; label: string }[]

function Scope({ children }: { children: ReactNode }) {
  return <span className="rounded-full border border-soft px-2.5 py-0.5 text-meta text-muted">{children}</span>
}
function Tag({ children }: { children: ReactNode }) {
  return <span className="ms-2 rounded-full border border-soft px-1.5 py-px text-hint font-normal text-muted">{children}</span>
}

function Page({ title, scope, children, preview, width = 1040 }: { title: string; scope: string; children: ReactNode; preview?: ReactNode; width?: number }) {
  return (
    <div className="overflow-hidden rounded-[12px] border border-soft bg-canvas text-default" style={{ width }}>
      <div className="flex items-center gap-3 px-8 pb-2 pt-7">
        <h1 className="text-h2 font-semibold text-strong">{title}</h1>
        <Scope>{scope}</Scope>
        <span className="flex-1" />
        <button type="button" aria-label="Help" className="flex size-8 items-center justify-center rounded-control text-muted"><Icon name="circle-help" size="sm" /></button>
      </div>
      <div className="flex flex-wrap items-start gap-8 px-8 pb-8">
        <div className="min-w-0 flex-[1_1_380px]">{children}</div>
        {preview && <aside aria-label="Preview" className="sticky top-4 w-[340px] shrink-0"><p className="mb-2 text-meta text-muted">Preview</p>{preview}</aside>}
      </div>
    </div>
  )
}

function Seg<T extends string>({ label, options, value, onChange, tag }: { label: string; options: Choice<T>; value: T; onChange: (v: T) => void; tag?: string }) {
  return <SettingRow label={<>{label}{tag && <Tag>{tag}</Tag>}</>} control={<SegmentedControl label={label} options={options} value={value} onChange={onChange} />} />
}
function Sw({ label, on, set, tag }: { label: string; on: boolean; set: (v: boolean) => void; tag?: string }) {
  return <SettingRow label={<>{label}{tag && <Tag>{tag}</Tag>}</>} control={<Switch checked={on} onChange={set} label={label} hideLabel />} />
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <button type="button" className="flex w-full items-center gap-3 border-t border-soft py-4 text-start">
      <span className="flex-1 text-body font-medium text-strong">{label}</span>
      <span className="text-meta text-muted">{value}</span>
      <Icon name="chevron-right" size="sm" />
    </button>
  )
}

// ------------------------------------------------------------ sample preview

const PRIO = { 1: '#dc2626', 2: '#ea580c', 3: '#2563eb' } as const
const SAMPLE = [
  { t: 'Renew passport before the trip to Lisbon in March', p: 1, meta: 'Personal · Admin', when: 'Today', part: 'Morning' },
  { t: 'Call the plumber about the kitchen sink', p: 2, meta: 'Home renovation · Calls', when: '09:30', part: 'Morning' },
  { t: 'Draft the Q1 plan for the team', p: 3, meta: 'Work · Planning', when: '14:00', part: 'Afternoon' },
  { t: 'Book the car service', p: 0, meta: 'Personal', when: '16:00', part: 'Afternoon' },
  { t: 'Water the plants', p: 0, meta: 'Home', when: 'Today', part: 'Evening' },
] as const

interface ListLook { compact?: boolean; detailed?: boolean; outline?: boolean; full?: boolean; brief?: boolean; parts?: boolean; holds?: number; done?: boolean; dark?: boolean; count?: number }

function SampleToday(l: ListLook) {
  const rows = SAMPLE.slice(0, Math.min(l.count ?? 4, l.holds ?? 99))
  let last = ''
  return (
    <div className={`rounded-[14px] border border-soft p-4 shadow-sm ${l.dark ? 'bg-[#151b2c] text-[#eef0f6]' : 'bg-surface text-default'}`}>
      <div className="flex items-baseline gap-2"><span className="text-[18px] font-semibold">Today</span><span className="text-meta opacity-70">{SAMPLE.length} tasks</span></div>
      {l.brief && <p className="mb-2 text-meta opacity-70">5 tasks, the first at 09:30. A light afternoon.</p>}
      {rows.map((r) => {
        const head = l.parts && r.part !== last ? r.part : ''
        last = r.part
        const c = r.p ? PRIO[r.p] : 'currentColor'
        return (
          <div key={r.t}>
            {head && <p className="pb-0.5 pt-2.5 text-hint font-semibold opacity-70">{head}</p>}
            <div className={`flex items-start gap-2.5 border-t border-soft ${l.compact ? 'py-1.5' : 'py-2.5'}`}>
              <span className="mt-0.5 size-4 shrink-0 rounded-full border-[1.6px]" style={{ borderColor: c, background: r.p && !l.outline ? `color-mix(in oklab, ${c} 20%, transparent)` : 'transparent', opacity: r.p ? 1 : 0.6 }} />
              <span className="min-w-0 flex-1">
                <span className={`block ${l.full ? '' : 'truncate'}`}>{r.t}</span>
                {l.detailed && <span className="block text-hint opacity-70">{r.meta}</span>}
              </span>
              <span className={`text-hint ${r.when === 'Today' ? 'text-accent' : 'opacity-70'}`}>{r.when}</span>
            </div>
          </div>
        )
      })}
      {l.holds !== undefined && l.holds < SAMPLE.length && <p className="border-t border-soft pt-2.5 text-meta opacity-70">+{SAMPLE.length - l.holds} waiting, they come in as you finish</p>}
      {l.done && <p className="mt-1 border-t border-soft pt-2.5 text-meta opacity-70">› Done today · 2</p>}
    </div>
  )
}

// ------------------------------------------------------------ pages

const THEMES = [['OpenTodo', '#ffffff', '#14171c'], ['Catppuccin', '#eff1f5', '#4c4f69'], ['Gruvbox', '#fbf1c7', '#3c3836'], ['Rosé Pine', '#faf4ed', '#575279'], ['Solarized', '#fdf6e3', '#073642'], ['Tokyo Night', '#e1e2e7', '#343b58']] as const
const ACCENTS = [['Emerald', '#11775a'], ['Blue', '#2563eb'], ['Indigo', '#4f46e5'], ['Violet', '#7c3aed'], ['Rose', '#e11d48'], ['Orange', '#c2410c'], ['Teal', '#0f766e'], ['Graphite', '#374151']] as const

function Look() {
  const [mode, setMode] = useState<'system' | 'light' | 'dark'>('system')
  const [theme, setTheme] = useState('OpenTodo')
  const [accent, setAccent] = useState('Emerald')
  const [density, setDensity] = useState<'comfy' | 'compact'>('comfy')
  const [rows, setRows] = useState<'one' | 'detailed'>('one')
  const [prio, setPrio] = useState<'filled' | 'outline'>('filled')
  const [full, setFull] = useState(false)
  const [sound, setSound] = useState(true)
  const [haptics, setHaptics] = useState(true)
  return (
    <Page title="Look" scope="On all your devices"
      preview={<SampleToday compact={density === 'compact'} detailed={rows === 'detailed'} outline={prio === 'outline'} full={full} dark={mode === 'dark'} />}>
      <SettingsSection title="Colours">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2 py-3">
          {THEMES.map(([name, bg, fg]) => (
            <button key={name} type="button" role="radio" aria-checked={theme === name} onClick={() => setTheme(name)}
              className={`flex flex-col gap-2 rounded-[10px] bg-surface p-2 text-start text-meta ${theme === name ? 'ring-2 ring-accent' : 'border border-soft'}`}>
              <span className="flex h-[22px] overflow-hidden rounded-[6px] border border-soft"><span className="flex-[2]" style={{ background: bg }} /><span className="flex-1" style={{ background: fg }} /><span className="flex-1 bg-accent" /></span>
              {name}
            </button>
          ))}
        </div>
        <SettingRow label="Accent" control={
          <span role="radiogroup" aria-label="Accent" className="flex gap-2">
            {ACCENTS.map(([name, c]) => <button key={name} type="button" role="radio" aria-checked={accent === name} aria-label={name} onClick={() => setAccent(name)} className="size-7 rounded-full" style={{ background: c, boxShadow: accent === name ? `0 0 0 2px var(--color-canvas), 0 0 0 4px ${c}` : undefined }} />)}
          </span>} />
      </SettingsSection>
      <SettingsSection title="Light and dark">
        <Seg label="Mode" value={mode} onChange={setMode} options={[{ id: 'system', label: 'System' }, { id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }]} />
      </SettingsSection>
      <SettingsSection title="Lists">
        <Seg label="Density" value={density} onChange={setDensity} options={[{ id: 'comfy', label: 'Comfortable' }, { id: 'compact', label: 'Compact' }]} />
        <Seg label="Task rows" value={rows} onChange={setRows} options={[{ id: 'one', label: 'One line' }, { id: 'detailed', label: 'Detailed' }]} />
        <Seg label="Priority circles" value={prio} onChange={setPrio} options={[{ id: 'filled', label: 'Filled' }, { id: 'outline', label: 'Outline' }]} />
        <Sw label="Full task titles" on={full} set={setFull} />
      </SettingsSection>
      <SettingsSection title="Feel">
        <Sw label="Sound when you complete" on={sound} set={setSound} />
        <Sw label="Vibration" tag="This device" on={haptics} set={setHaptics} />
        <Detail label="Sidebar destinations" value="6" />
        <Detail label="Your themes" value="None" />
      </SettingsSection>
    </Page>
  )
}

function Today() {
  const [launch, setLaunch] = useState<'inbox' | 'today' | 'upcoming'>('today')
  const [brief, setBrief] = useState(true)
  const [parts, setParts] = useState(true)
  const [holds, setHolds] = useState<'all' | '3' | '5'>('3')
  const [done, setDone] = useState(true)
  return (
    <Page title="Today" scope="On all your devices"
      preview={<SampleToday count={5} brief={brief} parts={parts} holds={holds === 'all' ? undefined : Number(holds)} done={done} />}>
      <SettingsSection title="Opening the app">
        <Seg label="Open on" tag="This device" value={launch} onChange={setLaunch} options={[{ id: 'inbox', label: 'Inbox' }, { id: 'today', label: 'Today' }, { id: 'upcoming', label: 'Upcoming' }]} />
        <Sw label="Briefing under the title" on={brief} set={setBrief} />
      </SettingsSection>
      <SettingsSection title="The day">
        <Sw label="Morning, afternoon, evening" on={parts} set={setParts} />
        <Seg label="Today holds" value={holds} onChange={setHolds} options={[{ id: 'all', label: 'All' }, { id: '3', label: '3' }, { id: '5', label: '5' }]} />
        <Sw label="Done today at the end" on={done} set={setDone} />
      </SettingsSection>
    </Page>
  )
}

function Reminders() {
  const [timed, setTimed] = useState<'none' | '0' | '10' | '60'>('10')
  const [allday, setAllday] = useState<'none' | '08' | '09' | '18'>('09')
  const [push, setPush] = useState(false)
  const notes = [
    ...(timed !== 'none' ? [{ t: 'Call the plumber about the kitchen sink', sub: `At 09:30 · ${{ '0': 'now', '10': 'in 10 min', '60': 'in 1 hour' }[timed]}` }] : []),
    ...(allday !== 'none' ? [{ t: 'Renew passport', sub: `Today · reminded at ${allday}:00` }] : []),
  ]
  return (
    <Page title="Reminders" scope="On all your devices"
      preview={
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-[#1f2740] px-3.5 pb-5 pt-7 text-white">
          <p className="text-center text-[40px] font-light">09:20</p>
          <p className="mb-1 text-center text-meta opacity-75">Monday 28 December</p>
          {notes.map((n) => <div key={n.t} className="rounded-[14px] bg-white/15 px-3 py-2.5"><p className="text-hint opacity-80">OPENTODO</p><p className="font-semibold">{n.t}</p><p className="text-meta opacity-85">{n.sub}</p></div>)}
          {notes.length === 0 && <p className="py-4 text-center text-meta opacity-75">Nothing rings unless you add a reminder.</p>}
        </div>}>
      <SettingsSection title="When a task gets a date">
        <Seg label="With a time" value={timed} onChange={setTimed} options={[{ id: 'none', label: 'None' }, { id: '0', label: 'On time' }, { id: '10', label: '10 min before' }, { id: '60', label: '1 hour before' }]} />
        <Seg label="With no time" value={allday} onChange={setAllday} options={[{ id: 'none', label: 'None' }, { id: '08', label: '08:00' }, { id: '09', label: '09:00' }, { id: '18', label: '18:00' }]} />
      </SettingsSection>
      <SettingsSection title="How they reach you">
        <Sw label="Phone and computer" tag="This device" on={push} set={setPush} />
        <Detail label="Email" value="ada@example.com" />
        <Detail label="Telegram" value="Not connected" />
        <Detail label="Weekly digest" value="Off" />
      </SettingsSection>
    </Page>
  )
}

function ChoiceCards<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; name: string; line: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2 py-2">
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`flex items-center gap-3 rounded-[10px] bg-surface px-3.5 py-3 text-start ${value === o.id ? 'ring-2 ring-accent' : 'border border-soft'}`}>
          <span className={`size-4 shrink-0 rounded-full ${value === o.id ? 'border-[5px] border-accent' : 'border-[1.5px] border-[var(--color-muted)]'}`} />
          <span><span className="block text-body font-medium text-strong">{o.name}</span><span className="block text-meta text-muted">{o.line}</span></span>
        </button>
      ))}
    </div>
  )
}

function Maps() {
  const [tiles, setTiles] = useState<'ofm' | 'own'>('own')
  const [geo, setGeo] = useState<'photon' | 'geoapify' | 'own'>('photon')
  const [tried, setTried] = useState(true)
  return (
    <Page title="Maps" scope="Everyone on this server"
      preview={
        <div className="overflow-hidden rounded-[14px] border border-soft bg-surface">
          <div className="relative h-[200px] bg-[#eef1e6]">
            <span className="absolute inset-x-0 top-[90px] h-2.5 bg-white" /><span className="absolute inset-y-0 left-[150px] w-2.5 bg-white" />
            <span className="absolute left-10 top-7 h-12 w-20 rounded-md bg-[#cfe6c8]" />
            <span className="absolute left-[146px] top-[60px] size-5 rounded-full border-4 border-white bg-accent shadow" />
          </div>
          <div className="flex flex-col gap-1.5 p-3"><span className="rounded-control border border-soft px-2.5 py-2">Via Roma 1</span><span className="rounded-control bg-sunken px-2.5 py-2 text-meta">Via Roma 1, Milano <span className="text-muted">· {geo === 'geoapify' ? 'Geoapify' : 'Photon'}</span></span></div>
        </div>}>
      <SettingsSection title="Map style">
        <ChoiceCards label="Map style" value={tiles} onChange={(v) => { setTiles(v); setTried(false) }} options={[{ id: 'ofm', name: 'OpenFreeMap', line: 'Free, no key. Recommended.' }, { id: 'own', name: 'Your own map style', line: 'A style address you host' }]} />
        {tiles === 'own' && (
          <div className="flex flex-col gap-2 pb-2">
            <div className="flex gap-2"><input aria-label="Style address" defaultValue="https://maps.example.org/style.json" className="ui-input flex-1" /><Button onClick={() => setTried(true)}>Try it</Button></div>
            {tried && <p className="flex items-center gap-1.5 text-meta text-accent"><Icon name="check" size="sm" />Map loaded in 140 ms. Saved.</p>}
          </div>
        )}
      </SettingsSection>
      <SettingsSection title="Address search">
        <ChoiceCards label="Address search" value={geo} onChange={setGeo} options={[{ id: 'photon', name: 'Photon', line: 'Free, no key' }, { id: 'geoapify', name: 'Geoapify', line: 'Better results, needs a free key' }, { id: 'own', name: 'Your own Photon', line: 'An address you host' }]} />
      </SettingsSection>
    </Page>
  )
}

const FEATURES: { id: string; name: string; icon: IconName; sample: string; where: string }[] = [
  { id: 'routines', name: 'Routines', icon: 'rotate-ccw', sample: 'Every Friday at 17:00, add “Weekly review” and “Pay the rent”.', where: 'In the sidebar' },
  { id: 'habits', name: 'Habits', icon: 'leaf', sample: 'Read 20 pages · five days out of seven this week, no streak to lose.', where: 'On Today' },
  { id: 'focus', name: 'Focus timer', icon: 'timer', sample: '25 minutes on “Draft the Q1 plan”, then a 5 minute break.', where: 'On every task' },
]

function Home() {
  const [on, setOn] = useState<Record<string, boolean>>({})
  return (
    <div className="w-[1040px] overflow-hidden rounded-[12px] border border-soft bg-canvas px-8 pb-8 pt-7 text-default">
      <h1 className="mb-5 text-h2 font-semibold text-strong">Settings</h1>
      <h2 className="mb-1 text-body font-semibold text-strong">Needs attention</h2>
      <Detail label="Two-factor authentication is off" value="" />
      <Detail label="Push notifications are off for this device" value="" />
      <div className="mb-3 mt-8 flex items-baseline gap-2"><h2 className="text-body font-semibold text-strong">Try something new</h2><span className="text-meta text-muted">{FEATURES.filter((f) => !on[f.id]).length} features are off</span></div>
      <div className="grid grid-cols-3 gap-3">
        {FEATURES.map((f) => (
          <div key={f.id} className="flex flex-col gap-3 rounded-[14px] border border-dashed border-soft bg-surface p-4">
            <span className="flex items-center gap-2.5 font-semibold text-strong"><Icon name={f.icon} />{f.name}</span>
            <span className="rounded-[10px] bg-sunken px-3 py-2.5 text-meta">{f.sample}</span>
            <span className="flex items-center justify-between"><span className="text-hint text-muted">{f.where}</span>
              <Button variant={on[f.id] ? 'secondary' : 'primary'} aria-pressed={!!on[f.id]} onClick={() => setOn({ ...on, [f.id]: !on[f.id] })}>{on[f.id] ? 'On' : 'Turn on'}</Button></span>
          </div>
        ))}
      </div>
    </div>
  )
}

function PhoneLook() {
  const [rows, setRows] = useState<'one' | 'detailed'>('one')
  const [density, setDensity] = useState<'comfy' | 'compact'>('comfy')
  return (
    <div className="flex h-[844px] w-full max-w-[390px] flex-col overflow-hidden bg-canvas text-default">
      <div className="flex items-center gap-2 px-3 pb-2 pt-12"><Icon name="chevron-left" /><h1 className="flex-1 text-[20px] font-semibold text-strong">Look</h1><Scope>All devices</Scope></div>
      <div className="border-b border-soft px-4 pb-3"><SampleToday count={3} compact={density === 'compact'} detailed={rows === 'detailed'} /></div>
      <div className="flex-1 overflow-y-auto px-4 pt-2">
        <SettingsSection title="Lists">
          <Seg label="Density" value={density} onChange={setDensity} options={[{ id: 'comfy', label: 'Comfortable' }, { id: 'compact', label: 'Compact' }]} />
          <Seg label="Task rows" value={rows} onChange={setRows} options={[{ id: 'one', label: 'One line' }, { id: 'detailed', label: 'Detailed' }]} />
        </SettingsSection>
      </div>
    </div>
  )
}

const meta: Meta = { title: 'Proposals/settings-see-and-try', tags: ['no-visual', '!autodocs'], parameters: { layout: 'padded' } }
export default meta
export const ALook: StoryObj = { name: 'Look (computer)', render: () => <Look /> }
export const BToday: StoryObj = { name: 'Today (computer)', render: () => <Today /> }
export const CReminders: StoryObj = { name: 'Reminders (computer)', render: () => <Reminders /> }
export const DMaps: StoryObj = { name: 'Maps, provider choices (computer)', render: () => <Maps /> }
export const EHome: StoryObj = { name: 'Settings home, Try something new (computer)', render: () => <Home /> }
export const FPhoneLook: StoryObj = { name: 'Look (phone)', parameters: { layout: 'fullscreen' }, render: () => <PhoneLook /> }
