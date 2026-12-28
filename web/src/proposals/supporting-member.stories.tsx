import type { Meta, StoryObj } from '@storybook/react-vite'
import { useId, useState, type PointerEvent, type ReactNode } from 'react'
import { DISCORD_URL } from '../app/WelcomeDialog'
import { CoffeeButton } from '../app/WelcomeNote'
import { Avatar, Button, Dialog, Field, Input, LinkButton, SettingRow, SettingsSection, SidebarItem, Switch } from '../ui'

// Supporting member: an optional thank-you for whoever has paid once, one-off or monthly, through
// GitHub Sponsors or Buy Me a Coffee. It unlocks nothing and lasts forever. The maintainer chose the
// stamp of the year (a heart on the avatar and a member's card were not chosen) and asked for more
// decoration around it: the arrival with a letter, the album, the postcard and the postmark on a
// finished day. The letter says what the maintainer listed on 2026-12-28, English first; they
// approve the words before it ships.
const NAME = 'Ada Lovelace'
const INK = '#0f172a'
const noop = () => {}

// Decoration only, still when motion is reduced.
const MOTION = `
@media (prefers-reduced-motion: no-preference) {
  .sm-land { animation: sm-land 420ms cubic-bezier(0.22, 1, 0.36, 1) both; transform-box: fill-box; transform-origin: center; }
  .sm-press { animation: sm-press 200ms cubic-bezier(0.5, 0, 0.9, 0.5) 700ms both; transform-box: fill-box; transform-origin: center; }
  .sm-press-now { animation: sm-press 200ms cubic-bezier(0.5, 0, 0.9, 0.5) 250ms both; }
  .sm-open { animation: sm-open 520ms cubic-bezier(0.22, 1, 0.36, 1) both; }
  .sm-flip { transition: transform 600ms cubic-bezier(0.22, 1, 0.36, 1); }
  .sm-tilt { transition: transform 160ms ease-out; }
  .sm-worn { transition: transform 160ms ease-out; }
}
.sm-worn-link:hover .sm-worn, .sm-worn-link:focus-visible .sm-worn { transform: rotate(-8deg) scale(1.25); }
@keyframes sm-land { from { transform: translateY(-46px) rotate(9deg) scale(1.15); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes sm-open { from { transform: translateY(48px) scale(0.96); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes sm-press { from { transform: scale(1.7); opacity: 0; } to { transform: none; opacity: 1; } }
`
const Motion = () => <style>{MOTION}</style>

// ---- The stamps: a new drawing each year, always the tray and its tick ----
type Year = 2026 | 2027 | 2028 | 2029
const YEARS: Year[] = [2026, 2027, 2028, 2029]
const TRAY = 'M6 11.5 4.5 13v4.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V13L18 11.5'
const TICK = 'm8 8 4 4 7.5-7.5'
const ART: Record<Year, { name: string; ground: string; light: string; scene: ReactNode; front?: ReactNode }> = {
  2026: {
    name: 'Sunrise', ground: '#065f46', light: '#6ee7b7',
    scene: <path d="M48 20v7M28 27l4 6M68 27l-4 6M17 43l7 3M79 43l-7 3" strokeWidth="2" opacity="0.8" />,
  },
  2027: {
    name: 'Night', ground: '#1e3a8a', light: '#93c5fd',
    scene: <><path d="M33 18a9 9 0 1 0 9 13 8 8 0 0 1-9-13Z" fill="#fde68a" stroke="none" /><path d="M56 19v4M54 21h4M76 24v3M74.5 25.500h3M20 44v3M18.5 45.500h3M78 47v3M76.5 48.500h3" strokeWidth="1.5" /></>,
  },
  2028: {
    name: 'Garden', ground: '#9f1239', light: '#fda4af',
    scene: <><path d="M66.75 40.250c0-9 5-14 14-14 0 9-5 14-14 14Z" fill="#86efac" stroke="none" /><path d="M38 49c-8 0-12-4-12-12 8 0 12 4 12 12Z" fill="#86efac" stroke="none" /><circle cx="36" cy="22" r="3" fill="#fde68a" stroke="none" /><path d="M36 15v2M36 27v2M29 22h2M41 22h2" stroke="#fde68a" strokeWidth="1.5" /></>,
  },
  2029: {
    name: 'Sea', ground: '#0e7490', light: '#a5f3fc',
    scene: <><circle cx="30" cy="28" r="7" fill="#fdba74" stroke="none" /><path d="M60 21c2-3 5-3 6 0 1-3 4-3 6 0" strokeWidth="1.5" /></>,
    front: <><path d="M9 74c6.5-6 13 0 19.5 0s13-6 19.5 0 13 6 19.5 0 13-6 19.5 0v37H9Z" fill="#155e75" stroke="none" /><path d="M9 74c6.5-6 13 0 19.5 0s13-6 19.5 0 13 6 19.5 0 13-6 19.5 0" strokeWidth="2" /></>,
  },
}
const HOLES: [number, number][] = []
for (let x = 0; x <= 96; x += 8) HOLES.push([x, 0], [x, 120])
for (let y = 8; y < 120; y += 8) HOLES.push([0, y], [96, y])

/** The drawing, 96 by 120; `small` leaves only the mark, for the 18 px one beside a name. */
function StampArt({ year, small = false }: { year: Year; small?: boolean }) {
  const id = useId()
  const a = ART[year]
  return (
    <g>
      <mask id={id}><rect width="96" height="120" fill="#fff" />{!small && HOLES.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" fill="#000" />)}</mask>
      <rect width="96" height="120" fill="#fff" mask={`url(#${id})`} />
      <rect x="9" y="9" width="78" height="102" fill={a.ground} />
      <g fill="none" stroke={a.light} strokeLinecap="round" strokeLinejoin="round">
        {!small && a.scene}
        <g transform={small ? 'translate(9 21) scale(3.25)' : 'translate(18 29) scale(2.5)'} strokeWidth={small ? 2.6 : 2}><path d={TRAY} stroke="#fff" /><path d={TICK} /></g>
        {!small && a.front}
      </g>
      {!small && <text x="48" y="103" textAnchor="middle" fontSize="13" fontWeight="700" letterSpacing="1.5" fill="#fff">{year}</text>}
    </g>
  )
}
const PAPER_EDGE = { filter: 'drop-shadow(0 0 0.6px rgb(15 23 42 / 0.7)) drop-shadow(0 2px 4px rgb(15 23 42 / 0.2))' }
function Stamp({ year, width = 96 }: { year: Year; width?: number }) {
  return (
    <svg viewBox="0 0 96 120" width={width} height={width * 1.25} aria-hidden="true" className="shrink-0 overflow-visible" style={PAPER_EDGE}>
      <StampArt year={year} small={width < 40} />
    </svg>
  )
}

/** A round postmark, 80 by 80, in the current colour. */
function PostmarkArt({ around, day, waves }: { around: string; day: string; waves?: 'left' | 'right' }) {
  const id = useId()
  return (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="40" cy="40" r="37" /><circle cx="40" cy="40" r="23" strokeWidth="1.2" />
      <path id={id} d="M40 67.500a27.5 27.5 0 1 1 .01 0" stroke="none" />
      <text fontSize="8.5" fontWeight="700" fill="currentColor" stroke="none"><textPath href={`#${id}`} textLength="166" lengthAdjust="spacing">{around}</textPath></text>
      <text x="40" y="38" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" stroke="none">{day}</text>
      <path d="m33 47 5 5 9-9" strokeWidth="2.4" />
      {waves && [24, 35, 46, 57].map((y) => <path key={y} d={`M${waves === 'left' ? -48 : 80} ${y}q6-6 12 0t12 0 12 0 12 0`} />)}
    </g>
  )
}
const THANKS = 'OPENTODO · THANK YOU · '

/** The first stamp of a member, cancelled across its corner: dark on the paper, white on the picture. */
function PostedStamp({ year = 2026, width = 200, animate = false, side = 'left' }: { year?: Year; width?: number; animate?: boolean; side?: 'left' | 'right' }) {
  const id = useId()
  // On the settings page the stamp comes first; on an envelope it sits at the right, the waves before it.
  const x = side === 'left' ? 10 : 100
  const press = animate ? 'sm-press' : ''
  const mark = side === 'left'
    ? <g transform="rotate(-10 110 48) translate(64 6)"><PostmarkArt around={THANKS} day="28 DEC" waves="right" /></g>
    : <g transform="rotate(-10 90 48) translate(56 14)"><PostmarkArt around={THANKS} day="28 DEC" waves="left" /></g>
  return (
    <svg viewBox="0 0 206 140" width={width} height={width * 0.68} role="img" aria-label={`Your ${year} stamp, postmarked 28 December`} className="max-w-full shrink-0 overflow-visible">
      <clipPath id={`${id}p`}><rect x={x} y="10" width="96" height="120" /></clipPath>
      <clipPath id={`${id}a`}><rect x={x + 9} y="19" width="78" height="102" /></clipPath>
      <g className={`${side === 'left' ? 'text-muted' : ''} ${press}`}>{mark}</g>
      <g className={animate ? 'sm-land' : ''} style={PAPER_EDGE}><g transform={`translate(${x} 10)`}><StampArt year={year} /></g></g>
      <g clipPath={`url(#${id}p)`} style={{ color: INK }}><g className={press}>{mark}</g></g>
      <g clipPath={`url(#${id}a)`}><g className={press}><g style={{ color: '#fff' }}>{mark}</g></g></g>
    </svg>
  )
}

// ---- 1. The arrival and the letter ----
const LETTER = {
  en: {
    dear: 'Dear Ada,',
    body: [
      'Thank you. I really appreciate your generosity.',
      'You could have used all of this for free, and you decided to support it anyway.',
      'OpenTodo is close to my heart, and it makes me very happy to know that it can be useful to someone else.',
      'OpenTodo is free and open source, and it always will be. Every feature is always available to everyone.',
      "So here is a stamp with your year on it. It does nothing at all, except say that you helped. It's yours for good.",
      "If you run into a bug, a difficulty or a doubt, or you simply have feedback for OpenTodo, I'm always here. You can find me by email, on Discord and on Reddit.",
    ],
  },
  it: {
    dear: 'Ciao Ada,',
    body: [
      'Grazie. Apprezzo molto la tua generosità.',
      'Potevi usare tutto questo gratuitamente, e hai deciso lo stesso di sostenerlo.',
      'OpenTodo mi sta a cuore, e mi rende molto felice sapere che può essere utile a qualcun altro.',
      'OpenTodo è e sarà sempre gratuito e open source. Tutte le funzionalità sono sempre disponibili per tutti.',
      'Ecco quindi un francobollo con il tuo anno. Non fa assolutamente nulla, tranne dire che hai aiutato. È tuo per sempre.',
      'Se incontri un bug, una difficoltà o un dubbio, o hai semplicemente un feedback per OpenTodo, sono sempre a disposizione. Mi trovi per email, su Discord e su Reddit.',
    ],
  },
}
export type LetterLanguage = keyof typeof LETTER

function Letter({ language = 'en' }: { language?: LetterLanguage }) {
  const l = LETTER[language]
  return (
    <article lang={language} aria-label="Letter" data-theme="light" className="sm-open w-full max-w-[34rem] rounded-card px-6 py-8 text-start text-prose sm:px-12 sm:py-11" style={{ background: '#fff', color: INK, ...PAPER_EDGE }}>
      <div className="mb-5 flex items-start justify-between gap-4"><p className="pt-2 font-semibold">{l.dear}</p><PostedStamp width={132} side="right" /></div>
      <div className="space-y-4">{l.body.map((p) => <p key={p}>{p}</p>)}</div>
      <div className="mt-5 flex flex-wrap gap-2">
        <LinkButton href="mailto:info@open-todo.app" icon="mail">Email</LinkButton>
        <LinkButton href={DISCORD_URL} external icon="messages-square">Discord</LinkButton>
        {/* The maintainer has not given the Reddit address yet. */}
        <Button icon="message-circle" onClick={noop}>Reddit</Button>
      </div>
      <p className="mt-7 text-h2 italic">Raffaele</p>
    </article>
  )
}
function Envelope() {
  return (
    <div className="relative aspect-[1.6] w-full max-w-[27rem] rounded-card" style={{ background: '#fff', color: INK, ...PAPER_EDGE }}>
      <div className="absolute end-[4%] top-[6%] w-[48%]"><PostedStamp width={206} side="right" animate /></div>
      <div className="absolute bottom-[14%] start-[9%] text-start text-prose"><p className="font-semibold">{NAME}</p><p>Supporting member</p><p>since 2026</p></div>
    </div>
  )
}
export function Arrival({ language, opened = false }: { language?: LetterLanguage; opened?: boolean }) {
  const [open, setOpen] = useState(opened)
  return (
    <div className="flex flex-col items-center gap-6 py-2 text-center">
      <Motion />
      {open ? <Letter language={language} /> : <Envelope />}
      {open
        ? <Button size="sm" icon="rotate-ccw" onClick={() => setOpen(false)}>Play again</Button>
        : <><p className="text-h2 text-strong">You have mail, Ada</p><Button variant="primary" onClick={() => setOpen(true)}>Open the letter</Button></>}
    </div>
  )
}

// ---- 2. The album ----
/** A stamp that leans towards the pointer and catches the light. */
function ShinyStamp({ year }: { year: Year }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
  }
  const lean = at ? `perspective(600px) rotateY(${(at.x - 0.5) * 26}deg) rotateX(${(0.5 - at.y) * 26}deg)` : 'none'
  const light = at ?? { x: 0.25, y: 0.15 }
  return (
    <div className="touch-none" onPointerMove={move} onPointerLeave={() => setAt(null)} data-shiny>
      <div className="sm-tilt relative" style={{ transform: lean }}>
        <Stamp year={year} width={184} />
        <span aria-hidden="true" className="pointer-events-none absolute"
          style={{ inset: '7.5% 9.4%', mixBlendMode: 'screen', opacity: at ? 0.75 : 0.25, background: `radial-gradient(circle at ${light.x * 100}% ${light.y * 100}%, rgb(255 255 255 / 0.75), transparent 42%), linear-gradient(${100 + light.x * 60}deg, transparent ${light.x * 60}%, #f0abfc66, #67e8f966, #fde68a66, transparent ${40 + light.x * 60}%)` }} />
      </div>
    </div>
  )
}
export function Album({ until = 2029 }: { until?: Year }) {
  const have = YEARS.filter((y) => y <= until)
  const [chosen, setChosen] = useState<Year>(until)
  const worn = have.includes(chosen) ? chosen : until
  return (
    <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
      <Motion />
      <div className="flex shrink-0 justify-center"><ShinyStamp year={worn} /></div>
      <div className="min-w-0">
        <p className="text-h2 text-strong">{ART[worn].name}, {worn}</p>
        <p className="mb-4 mt-1 text-body text-muted">The one you pick goes beside your name.</p>
        <div className="flex flex-wrap gap-3">
          {have.map((y) => (
            <button key={y} type="button" aria-pressed={y === worn} aria-label={`${ART[y].name}, ${y}`} onClick={() => setChosen(y)}
              className={`rounded-control p-2 focus-visible:outline-2 focus-visible:outline-focus ${y === worn ? 'bg-selected' : 'hover:bg-hover'}`}><Stamp year={y} width={52} /></button>
          ))}
          {until < 2029 && <span className="m-2 flex h-[65px] w-[52px] items-center justify-center border border-dashed border-default text-meta text-muted">{until + 1}</span>}
        </div>
        <div className="mt-5 w-60 max-w-full rounded-card border border-soft bg-sidebar p-2">
          <SidebarItem className="sm-worn-link" leading={<Avatar id="u-ada" name={NAME} />} label={NAME} badge={<span className="sm-worn inline-flex"><Stamp year={worn} width={18} /></span>} />
        </div>
      </div>
    </div>
  )
}

// ---- 3. The postcard ----
export function Postcard() {
  const [back, setBack] = useState(false)
  const face = 'absolute inset-0 overflow-hidden rounded-card [backface-visibility:hidden]'
  return (
    <div className="flex flex-col items-center gap-4">
      <Motion />
      <div className="w-full max-w-[34rem]" style={{ perspective: '1400px', ...PAPER_EDGE }}>
        <div className="sm-flip relative aspect-[1.5] w-full [transform-style:preserve-3d]" style={{ transform: back ? 'rotateY(180deg)' : 'none' }}>
          <div className={face} aria-hidden={back}>
            <svg viewBox="0 0 540 360" role="img" aria-label="Greetings from your to-do list" className="h-full w-full">
              <rect width="540" height="360" fill="#fff" /><rect x="14" y="14" width="512" height="332" fill="#065f46" />
              <g stroke="#6ee7b7" strokeWidth="4" strokeLinecap="round" opacity="0.7"><path d="M270 40v26M160 66l14 24M380 66l-14 24M88 142l26 13M452 142l-26 13" /></g>
              <path d="M14 262c90-46 170-40 256-12s170 26 256-16v112H14Z" fill="#047857" /><path d="M14 300c120-34 210-8 300 2s150 0 212-20v64H14Z" fill="#064e3b" />
              <g transform="translate(174 62) scale(8)" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={TRAY} stroke="#fff" /><path d={TICK} stroke="#6ee7b7" /></g>
              <text x="270" y="318" textAnchor="middle" fontSize="27" fontWeight="700" fill="#fff">Greetings from your to-do list</text>
            </svg>
          </div>
          <div className={face} aria-hidden={!back} style={{ transform: 'rotateY(180deg)', background: '#fff', color: INK }}>
            <svg viewBox="0 0 540 360" role="img" aria-label="Dear Ada, thank you. You could have used OpenTodo for free, and you helped anyway. Raffaele" className="h-full w-full">
              <path d="M282 34v292" stroke="#cbd5e1" strokeWidth="1.5" />
              <g fontSize="17" fill={INK}>
                {['Dear Ada,', '', 'thank you.', '', 'You could have used', 'OpenTodo for free, and', 'you helped anyway.'].map((l, i) => <text key={i} x="34" y={62 + i * 26}>{l}</text>)}
                <text x="34" y="300" fontSize="20" fontWeight="650" fontStyle="italic">Raffaele</text>
              </g>
              <g transform="translate(424 30) scale(.86)"><StampArt year={2026} /><rect width="96" height="120" fill="none" stroke="#cbd5e1" strokeWidth="0.6" /></g>
              <g transform="rotate(-10 376 72) translate(318 34)" style={{ color: '#475569' }}><PostmarkArt around={THANKS} day="28 DEC" /></g>
              <g stroke="#cbd5e1" strokeWidth="1.5"><path d="M312 224h196M312 262h196M312 300h196" /></g>
              <g fontSize="17" fill={INK}><text x="314" y="216">{NAME}</text><text x="314" y="254">Supporting member</text><text x="314" y="292">since 2026</text></g>
            </svg>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" icon="rotate-ccw" onClick={() => setBack(!back)}>Turn over</Button>
        <Button size="sm" icon="download" onClick={noop}>Save picture</Button>
      </div>
    </div>
  )
}

// ---- 4. A finished day ----
export function FinishedDay() {
  const [left, setLeft] = useState(['Water the plants', 'Call the dentist'])
  return (
    <div className="mx-auto w-full max-w-md">
      <Motion />
      <p className="mb-3 text-h2 text-strong">Today</p>
      <div className="flex min-h-56 flex-col">
        {left.length > 0
          ? left.map((task) => (
            <button key={task} type="button" onClick={() => setLeft(left.filter((x) => x !== task))}
              className="group flex min-h-11 items-center gap-3 border-b border-soft px-1 text-start text-body text-default hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus">
              <span aria-hidden="true" className="h-4.5 w-4.5 rounded-full border-2 border-strong group-hover:bg-accent-soft" />{task}
            </button>
          ))
          : (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
              <svg viewBox="0 0 80 80" width="136" height="136" aria-hidden="true" className="-rotate-12 text-accent"><g className="sm-press-now" style={{ transformOrigin: '40px 40px' }}><PostmarkArt around="ALL DONE · ALL DONE · " day="28 DEC" /></g></svg>
              <p className="text-body font-medium text-strong">Nothing left for today.</p>
              <Button size="sm" icon="rotate-ccw" onClick={() => setLeft(['Water the plants', 'Call the dentist'])}>Play again</Button>
            </div>
          )}
      </div>
    </div>
  )
}

// ---- Settings → About → Support OpenTodo ----
export function MemberPage() {
  const [show, setShow] = useState(true)
  const [days, setDays] = useState(true)
  return (
    <div className="max-w-[45rem]">
      <SettingsSection title="Support OpenTodo">
        <div className="flex flex-col items-start gap-5 py-6 sm:flex-row sm:items-center sm:gap-8">
          <PostedStamp width={176} />
          <div className="min-w-0">
            <p className="text-h2 text-strong">Thank you, Ada</p>
            <p className="mt-1 text-body text-muted">Supporting member since 2026</p>
            <div className="mt-4 flex flex-wrap gap-2"><Button size="sm" onClick={noop}>Read letter</Button><Button size="sm" onClick={noop}>Open album</Button><Button size="sm" onClick={noop}>See postcard</Button></div>
          </div>
        </div>
        <SettingRow label="Stamp beside my name" control={<Switch checked={show} onChange={setShow} label="Stamp beside my name" hideLabel />} />
        <SettingRow label="Postmark finished days" control={<Switch checked={days} onChange={setDays} label="Postmark finished days" hideLabel />} />
      </SettingsSection>
    </div>
  )
}

/** What somebody who does not support sees, only in the browser: no locked album, no preview. */
function Invite() {
  return (
    <div className="max-w-[45rem] p-4">
      <SettingsSection title="Support OpenTodo" description="Everything in OpenTodo is free and stays free. Support adds only a thank-you.">
        <div className="grid gap-2 py-4 sm:grid-cols-2">
          <CoffeeButton />
          <LinkButton href="https://github.com/sponsors" icon="heart" size="lg">Sponsor on GitHub</LinkButton>
        </div>
        <SettingRow label="Already a supporter?" control={<Button size="sm" onClick={noop}>Get my badge</Button>} />
      </SettingsSection>
    </div>
  )
}
function Claim() {
  return (
    <Dialog title="Get your badge" onClose={noop} size="sm">
      <div className="space-y-5 p-4">
        <p className="text-body text-default">One payment is enough, whenever it was. Your badge comes back here by itself.</p>
        <div className="grid gap-2">
          <LinkButton href="https://open-todo.app" external icon="heart">I sponsored on GitHub</LinkButton>
          <LinkButton href="https://open-todo.app" external icon="coffee">I bought a coffee</LinkButton>
        </div>
        <Field label="Or paste your key"><Input placeholder="OT-…" /></Field>
        <div className="flex justify-end"><Button variant="primary" onClick={noop}>Add badge</Button></div>
      </div>
    </Dialog>
  )
}

const meta: Meta = { title: 'Proposals/supporting-member', tags: ['no-visual', '!autodocs'], excludeStories: ['Arrival', 'Album', 'Postcard', 'FinishedDay', 'MemberPage'] }
export default meta
export const Page: StoryObj = { name: 'Settings page', render: () => <MemberPage /> }
export const Arrives: StoryObj = { name: 'Extra 1: Arrival', render: () => <Arrival /> }
export const LetterOpen: StoryObj = { name: 'Extra 1: Letter', render: () => <Arrival opened /> }
export const LetterItalian: StoryObj = { name: 'Extra 1: Letter, Italian', render: () => <Arrival opened language="it" /> }
export const AlbumFirst: StoryObj = { name: 'Extra 2: Album, first year', render: () => <Album until={2026} /> }
export const AlbumLater: StoryObj = { name: 'Extra 2: Album, 2029', render: () => <Album /> }
export const Card: StoryObj = { name: 'Extra 3: Postcard', render: () => <Postcard /> }
export const Day: StoryObj = { name: 'Extra 4: Finished day', render: () => <FinishedDay /> }
export const Invitation: StoryObj = { name: 'Not a member', render: () => <Invite /> }
export const ClaimBadge: StoryObj = { name: 'Get your badge', render: () => <Claim /> }
