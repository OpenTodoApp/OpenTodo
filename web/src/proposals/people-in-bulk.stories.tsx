import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState, type ReactNode } from 'react'
import { PersonFace } from '../app/people/PersonFace'
import { everyWords } from '../app/people/words'
import { currentLanguage } from '../lib/i18n'
import { Button, hueFor, Icon, IconButton, Input } from '../ui'

// Design proposal for OpenSpec change people-in-bulk (phase 4 of the People plan).
// Selection: as tasks and notes are selected, a box in the face's place and a bar at the foot.
// After an import, who is new goes into circles. A: one person at a time, a tap on a circle goes to
// the next. B: a list, tick several and tap their circle; they leave the list.
// Deleted when the change is archived.

/** The maintainer looks at these in Italian. */
const w = (en: string, it: string) => (currentLanguage() === 'it' ? it : en)
const nothing = () => undefined
const CIRCLES = () => [
  { id: 'family', name: w('Family', 'Famiglia'), color: '#ef4444', every: 14 },
  { id: 'close', name: w('Close friends', 'Amici stretti'), color: '#8b5cf6', every: 30 },
  { id: 'old', name: w('Old friends', 'Vecchi amici'), color: '#14b8a6', every: 90 },
  { id: 'work', name: w('Work', 'Lavoro'), color: '#3b82f6', every: 0 },
]
const NAMES = ['Ada Rossi', 'Bruno Conti', 'Carla Neri', 'Dana Weiss', 'Elif Kaya', 'Filippo Greco', 'Gita Shah', 'Hugo Martin', 'Ines Costa', 'Jonas Berg', 'Kim Novak', 'Lena Meyer', 'Milo Bruno', 'Nora Diaz', 'Olga Petrov', 'Quinn Harris', 'Rosa Lombardi', 'Sofia Orlando', 'Tom Baker', 'Ugo Fontana']
const PEOPLE = NAMES.map((name) => ({ id: `p-${name.toLowerCase().replace(' ', '-')}`, name, mail: `${name.split(' ')[0].toLowerCase()}@example.com` }))

/** The page Everyone, with a selection going on. */
function Selecting() {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set([PEOPLE[1].id, PEOPLE[4].id, PEOPLE[6].id]))
  const toggle = (id: string) => { const next = new Set(ticked); if (!next.delete(id)) next.add(id); setTicked(next) }
  const ago = [w('Yesterday', 'ieri'), w('12 days ago', '12 giorni fa'), w('4 months ago', '4 mesi fa')]
  return (
    <div className="relative mx-auto h-[46rem] max-w-3xl overflow-hidden max-md:h-[50rem]">
      <h1 className="pt-3 pb-4 text-display text-strong md:text-title">{w('People', 'Persone')}</h1>
      <Input type="search" aria-label={w('Find people', 'Trova persone')} placeholder={w('Find people', 'Trova persone')} className="mb-3 max-w-sm" />
      <ul>
        {PEOPLE.slice(0, 12).map((p, i) => (
          <li key={p.id}>
            <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-control px-2 ${ticked.has(p.id) ? 'bg-selected' : ''}`}>
              <input type="checkbox" className="row-tick size-5" checked={ticked.has(p.id)} onChange={() => toggle(p.id)} />
              <PersonFace person={p} size="md" />
              <span className="min-w-0 flex-1 text-body text-strong"><span className="block truncate">{p.name}</span><span className="block text-meta text-muted">{ago[i % 3]}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <div className="absolute inset-x-0 bottom-4 flex justify-center">
        <div className="flex w-full max-w-[40rem] items-center gap-1 rounded-control border border-default bg-selected px-3 py-1.5 text-body shadow-2">
          <span role="status" className="min-w-0 flex-1 font-medium text-strong">{w(`${ticked.size} selected`, `${ticked.size} selezionate`)}</span>
          <Button variant="ghost" size="sm" icon="users" onClick={nothing}>{w('Circle', 'Cerchia')}</Button>
          <span className="flex max-md:hidden"><Button variant="ghost" size="sm" icon="repeat" onClick={nothing}>{w('Rhythm', 'Ritmo')}</Button><Button variant="ghost" size="sm" icon="archive" onClick={nothing}>{w('Archive', 'Archivia')}</Button></span>
          <span className="md:hidden"><IconButton size="sm" icon="ellipsis" label={w('More', 'Altro')} onClick={nothing} /></span>
          <Button variant="ghost" size="sm" onClick={nothing}>{w('Close', 'Chiudi')}</Button>
        </div>
      </div>
    </div>
  )
}

/** A sheet on a phone, a dialog on a computer. */
function Frame({ title, children, foot }: { title: ReactNode; children: ReactNode; foot: ReactNode }) {
  return (
    <div className="mx-auto flex h-[47rem] max-w-lg flex-col md:h-[42rem] md:rounded-card md:border md:border-default md:bg-surface md:px-5 md:shadow-3">
      <header className="flex min-h-14 items-center gap-3"><h1 className="min-w-0 flex-1 text-h3 text-strong">{title}</h1><IconButton icon="x" label={w('Close', 'Chiudi')} onClick={nothing} /></header>
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      <footer className="pt-3 pb-4">{foot}</footer>
    </div>
  )
}

function OneAtATime() {
  const [at, setAt] = useState(2)
  const p = PEOPLE[at]
  const next = () => setAt((at + 1) % PEOPLE.length)
  return (
    <Frame title={<span className="tabular-nums">{w(`${at + 1} of ${PEOPLE.length}`, `${at + 1} di ${PEOPLE.length}`)}</span>}
      foot={<div className="flex gap-2"><Button variant="ghost" disabled={at === 0} onClick={() => setAt(Math.max(0, at - 1))}>{w('Back', 'Indietro')}</Button><Button className="ms-auto" onClick={next}>{w('Skip', 'Salta')}</Button></div>}>
      <div className="flex h-full flex-col">
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <PersonFace person={p} size="hero" />
          <div><p className="text-display text-strong">{p.name}</p><p className="text-body text-muted">{p.mail}</p></div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {CIRCLES().map((c) => (
            <button key={c.id} type="button" data-hue={hueFor(c.color)} onClick={next} className="flex min-h-20! flex-col justify-center rounded-card bg-hue-soft px-4 text-start focus-visible:outline-2 focus-visible:outline-focus">
              <span className="text-h3 text-strong">{c.name}</span><span className="text-meta text-hue">{everyWords(c.every)}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between pt-3">
          <Button variant="ghost" size="sm" icon="plus" onClick={nothing}>{w('New circle', 'Nuova cerchia')}</Button>
          <Button variant="ghost" size="sm" onClick={nothing}>{w('Another rhythm', 'Un altro ritmo')}<Icon name="chevron-down" size="xs" /></Button>
        </div>
      </div>
    </Frame>
  )
}

function AList() {
  const [left, setLeft] = useState(PEOPLE.slice(2))
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set([PEOPLE[3].id, PEOPLE[5].id, PEOPLE[8].id]))
  const toggle = (id: string) => { const next = new Set(ticked); if (!next.delete(id)) next.add(id); setTicked(next) }
  const put = () => { setLeft(left.filter((p) => !ticked.has(p.id))); setTicked(new Set()) }
  return (
    <Frame title={<>{w('Into which circle?', 'In quale cerchia?')} <span className="ms-1 font-normal tabular-nums text-muted">{left.length}</span></>}
      foot={
        <div className="flex flex-wrap gap-2 border-t border-default pt-3">
          {CIRCLES().map((c) => (
            <button key={c.id} type="button" data-hue={hueFor(c.color)} disabled={!ticked.size} onClick={put} className="min-h-11 rounded-control bg-hue-soft px-3 text-body font-medium text-hue focus-visible:outline-2 focus-visible:outline-focus">{c.name}</button>
          ))}
          <IconButton icon="plus" label={w('New circle', 'Nuova cerchia')} onClick={nothing} />
        </div>
      }>
      <ul>
        {left.map((p) => (
          <li key={p.id}>
            <label className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-control px-2 ${ticked.has(p.id) ? 'bg-selected' : ''}`}>
              <input type="checkbox" className="row-tick size-5" checked={ticked.has(p.id)} onChange={() => toggle(p.id)} />
              <PersonFace person={p} size="md" />
              <span className="min-w-0 flex-1 truncate text-body text-strong">{p.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </Frame>
  )
}

const meta: Meta = { title: 'Proposals/people-in-bulk', tags: ['no-visual', '!autodocs'] }
export default meta
export const Select: StoryObj = { name: 'Selecting people', render: () => <Selecting /> }
export const A: StoryObj = { name: 'A: One person at a time', render: () => <OneAtATime /> }
export const B: StoryObj = { name: 'B: A list', render: () => <AList /> }
