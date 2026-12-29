// Everyone the user wants to hear from, around them (OpenSpec change people-orbit, design D2 and
// D5, drawing A): the ring is how often, the way out from it how long it has been. Beside it, the
// same people in words, the furthest first. The lines are ties.
import { useMemo, useState } from 'react'
import { agoWords } from '../../lib/ago'
import { t } from '../../lib/i18n'
import { usePersonTieRows } from '../../lib/localData'
import { around, orbit, RINGS, type Star } from '../../lib/orbit'
import { inCircle, pausedUntil } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { DESKTOP_HEADER_QUERY, EmptyState, Select, Tooltip, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { PersonFace } from './PersonFace'
import { PersonRow } from './PersonRow'
import { everyWords, RING_LABEL } from './words'

/** A face and a ring's name are larger against a picture as wide as a phone. */
const WIDE = { face: 74, label: 110 }
const NARROW = { face: 100, label: 160 }

const at = (n: number) => `${n / 10}%`

function Face({ star, face, named, onNear }: { star: Star; face: number; named: boolean; onNear: (id: string) => void }) {
  const { person } = star
  const size = star.size * face
  const words = star.heard ? `${person.name}, ${agoWords(star.days)}` : person.name
  return (
    <li className="absolute aspect-square -translate-1/2" style={{ /* physical: the picture's own coordinates, as its lines */ left: at(star.x), top: at(star.y), width: at(size) }}>
      <Tooltip label={words}><button type="button" onClick={() => navigate({ view: 'people', id: person.id })} data-orbit-person={person.id}
        onPointerEnter={() => onNear(person.id)} onPointerLeave={() => onNear('')} onFocus={() => onNear(person.id)} onBlur={() => onNear('')}
        aria-label={words}
        className="block h-full w-full rounded-full p-[6%] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-focus motion-reduce:transition-none"
        style={{ fontSize: `${size * 0.032}cqw` }}>
        <PersonFace person={person} size="fill" />
      </button></Tooltip>
      {named && star.size === 1 && <span aria-hidden="true" className="user-text pointer-events-none absolute start-1/2 top-full max-w-20 -translate-x-1/2 truncate rounded-control bg-canvas/80 px-1 md:bg-(--ot-surface)/80 text-meta text-default rtl:translate-x-1/2">{person.name.split(' ')[0]}</span>}
    </li>
  )
}

/** The circles with a rhythm that have somebody in them. */
const withRhythm = (people: readonly Person[], circles: readonly Circle[]) => circles.filter((c) => !!c.every && people.some((p) => inCircle(p, c)))

/** Limits the picture to one circle, once there are two to choose from. */
export function OrbitCircle({ people, circles, value, onChange }: { people: readonly Person[]; circles: readonly Circle[]; value: string; onChange: (id: string) => void }) {
  const choices = withRhythm(people, circles)
  if (choices.length < 2) return null
  return (
    <Select aria-label={t('Circle')} value={choices.some((c) => c.id === value) ? value : ''} onChange={(e) => onChange(e.target.value)} className="w-auto max-w-full" data-orbit-circle>
      <option value="">{t('All circles')}</option>
      {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  )
}

export function Orbit({ people, circles, circle, today, onNewCircle }: { people: readonly Person[]; circles: readonly Circle[]; circle: string; today: string; onNewCircle: () => void }) {
  const wide = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [near, setNear] = useState('')
  const ties = usePersonTieRows()
  const only = withRhythm(people, circles).find((c) => c.id === circle)
  const all = useMemo(() => around(only ? people.filter((p) => inCircle(p, only)) : people, circles, today), [people, circles, today, only])
  const room = wide ? WIDE : NARROW
  const stars = useMemo(() => orbit(all, circles, room), [all, circles, room])
  const lines = useMemo(() => {
    const on = new Map(stars.map((s) => [s.person.id, s]))
    return (ties ?? []).flatMap((tie) => {
      const [a, b] = [on.get(tie.person_id ?? ''), on.get(tie.other_id ?? '')]
      return !tie.deleted_at && a && b ? [{ id: tie.id, a, b }] : []
    })
  }, [ties, stars])

  if (!all.length) return <EmptyState title={t('A circle with a rhythm puts its people here.')} action={{ label: t('New circle'), onClick: onNewCircle }} />
  return (
    <div className="@container" data-people-orbit>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div role="group" aria-label={t('Orbit')} className="@container relative mx-auto aspect-square w-full max-w-[44rem]">
          <svg viewBox="0 0 1000 1000" aria-hidden="true" className="absolute inset-0 h-full w-full">
            {RINGS.map((r) => <circle key={r.id} cx="500" cy="500" r={r.radius} fill="none" stroke="var(--ot-line-strong)" strokeWidth="1.5" strokeDasharray="6 9" strokeLinecap="round" opacity="0.7" />)}
            {/* On a phone the lines would run behind the faces. */}
            {wide && lines.map(({ id, a, b }) => {
              const on = near === a.person.id || near === b.person.id
              return <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? 'var(--ot-accent)' : 'var(--ot-line-strong)'} strokeWidth={on ? 3 : 1.5} data-orbit-tie={id} />
            })}
          </svg>
          <span aria-hidden="true" className="absolute inset-s-1/2 top-1/2 flex h-[9%] w-[9%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-meta font-semibold text-on-accent rtl:translate-x-1/2">{t('You')}</span>
          {RINGS.filter((r) => stars.some((s) => s.ring === r.id)).map((r) => (
            <span key={r.id} aria-hidden="true" className="absolute start-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-canvas px-1.5 md:bg-(--ot-surface) text-meta text-muted rtl:translate-x-1/2" style={{ top: at(500 + r.radius) }}>{RING_LABEL[r.id]()}</span>
          ))}
          <ul>{stars.map((s) => <Face key={s.person.id} star={s} face={room.face} named={wide} onNear={setNear} />)}</ul>
        </div>
        <section>
          <h2 className="pb-1 text-meta font-semibold text-muted">{t('Furthest away')}</h2>
          <ul className="-mx-2" data-orbit-list>{all.map((a) => <li key={a.person.id} className="row-offscreen"><PersonRow person={a.person} due={a.away >= 1 && !pausedUntil(a.person, today)} under={[a.heard && agoWords(a.days), everyWords(a.every)].filter(Boolean).join(' · ')} /></li>)}</ul>
        </section>
      </div>
    </div>
  )
}
