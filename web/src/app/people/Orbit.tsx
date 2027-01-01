// Everyone the user wants to hear from, around them (OpenSpec change people-orbit, design D2 and
// D5, drawing A): the ring is how often, the way out from it how long it has been. Beside it, the
// same people in words, the furthest first. The lines are ties. On a phone each ring has the
// faces that fit, and a tapped one lists its people (people-on-a-phone D2).
import { useMemo, useState } from 'react'
import { agoWords } from '../../lib/ago'
import { t } from '../../lib/i18n'
import { usePersonTieRows } from '../../lib/localData'
import { around, orbit, phoneOrbit, RINGS, type Around, type Star } from '../../lib/orbit'
import { inCircle, pausedUntil } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { DESKTOP_HEADER_QUERY, EmptyState, Icon, Menu, MenuItem, Select, Tooltip, useMediaQuery } from '../../ui'
import { navigate } from '../router'
import { PeopleList, type Listed } from './PeopleList'
import { setOrbitRing, useOrbitRing } from './peopleViewStore'
import { PersonFace } from './PersonFace'
import { PersonRow } from './PersonRow'
import { everyWords, firstName, RING_LABEL } from './words'

const ROOM = { face: 74, label: 110 }

const at = (n: number) => `${n / 10}%`

function Face({ star, face, onNear }: { star: Star; face: number; onNear: (id: string) => void }) {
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
      {star.size === 1 && <span aria-hidden="true" className="user-text pointer-events-none absolute start-1/2 top-full max-w-20 -translate-x-1/2 truncate rounded-control bg-canvas/80 px-1 md:bg-(--ot-surface)/80 text-meta text-default rtl:translate-x-1/2">{firstName(person)}</span>}
    </li>
  )
}

/** The circles with a rhythm that have somebody in them. */
const withRhythm = (people: readonly Person[], circles: readonly Circle[]) => circles.filter((c) => !!c.every && people.some((p) => inCircle(p, c)))

interface CircleChoice { people: readonly Person[]; circles: readonly Circle[]; value: string; onChange: (id: string) => void }

/** Limits the picture to one circle, once there are two to choose from. */
export function OrbitCircle({ people, circles, value, onChange }: CircleChoice) {
  const choices = withRhythm(people, circles)
  if (choices.length < 2) return null
  return (
    <Select aria-label={t('Circle')} value={choices.some((c) => c.id === value) ? value : ''} onChange={(e) => onChange(e.target.value)} className="w-auto max-w-full" data-orbit-circle>
      <option value="">{t('All circles')}</option>
      {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  )
}

/** The same choice as a word beside the heading of the list, where a phone has room for it. */
function PhoneCircle({ people, circles, value, onChange }: CircleChoice) {
  const choices = withRhythm(people, circles)
  if (choices.length < 2) return null
  const name = choices.find((c) => c.id === value)?.name
  return (
    <Menu kind="menu" align="end" label={t('Circle')} title={t('Circle')} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm min-w-0 text-muted" triggerProps={{ 'data-orbit-circle': name ? value : '' }}
      trigger={<><span className="user-text truncate">{name ?? t('All circles')}</span><Icon name="chevron-down" size="xs" /></>}>
      <MenuItem radio checked={!name} label={t('All circles')} onSelect={() => onChange('')} />
      {choices.map((c) => <MenuItem key={c.id} radio checked={c.id === value} label={c.name} onSelect={() => onChange(c.id)} />)}
    </Menu>
  )
}

const BACK = 'opacity-40' // tone-lint-allow: a face, which may be a photo, stands back; its name is in the label
/** In the middle of a ring's name and of a face. */
const CENTRED = 'absolute -translate-1/2'

function PhoneOrbit({ all, listed, choice }: { all: readonly Around[]; listed: Listed; choice: CircleChoice }) {
  const { rings, face } = useMemo(() => phoneOrbit(all, listed.circles), [all, listed.circles])
  const picked = useOrbitRing()
  const ring = rings.find((r) => r.id === picked)?.id
  const pick = (id: typeof ring) => setOrbitRing(id === ring ? '' : id!)
  const [from, to] = [RINGS.findIndex((r) => r.id === ring), RINGS.find((r) => r.id === ring)]
  const shown = to ? all.filter((a) => a.every <= to.most && a.every > (RINGS[from - 1]?.most ?? 0)) : all
  return (
    <div data-people-orbit>
      <div role="group" aria-label={t('Orbit')} className="relative mx-auto aspect-square w-full max-w-[26rem]">
        <svg viewBox="0 0 1000 1000" aria-hidden="true" className="absolute inset-0 h-full w-full">
          {rings.map((r) => (
            <g key={r.id} onClick={() => pick(r.id)}>
              <circle cx="500" cy="500" r={r.radius} fill="none" stroke="transparent" strokeWidth="80" pointerEvents="stroke" />
              <circle cx="500" cy="500" r={r.radius} fill="none" stroke={r.id === ring ? 'var(--ot-accent)' : 'var(--ot-line-strong)'} strokeWidth={r.id === ring ? 6 : 3} strokeDasharray={r.id === ring ? undefined : '6 12'} strokeLinecap="round" />
            </g>
          ))}
        </svg>
        <span aria-hidden="true" className={`${CENTRED} left-1/2 top-1/2 flex h-[10%] w-[10%] items-center justify-center rounded-full bg-accent text-meta font-semibold text-on-accent`}>{t('You')}</span>
        {rings.map((r) => (
          <button key={r.id} type="button" aria-pressed={r.id === ring} onClick={() => pick(r.id)} data-orbit-ring={r.id} style={{ top: at(500 + r.radius) }}
            className={`${CENTRED} left-1/2 min-h-0! whitespace-nowrap rounded-control bg-canvas px-1.5 text-hint focus-visible:outline-2 focus-visible:outline-focus ${r.id === ring ? 'font-semibold text-accent' : 'text-muted'}`}>{RING_LABEL[r.id]()}</button>
        ))}
        <ul>
          {rings.flatMap((r) => [
            ...r.stars.map((s) => (
              <li key={s.person.id} className={`${CENTRED} aspect-square rounded-full bg-canvas`} style={{ /* physical: the picture's own coordinates */ left: at(s.x), top: at(s.y), width: at(face) }}>
                <button type="button" onClick={() => navigate({ view: 'people', id: s.person.id })} data-orbit-person={s.person.id} aria-label={s.heard ? `${s.person.name}, ${agoWords(s.days)}` : s.person.name}
                  className={`block h-full min-h-0! w-full min-w-0! rounded-full text-meta focus-visible:outline-2 focus-visible:outline-focus ${ring && r.id !== ring ? BACK : ''}`}><PersonFace person={s.person} size="fill" /></button>
              </li>
            )),
            ...(r.more ? [
              <li key={r.id} className={`${CENTRED} aspect-square`} style={{ /* physical: as the faces */ left: at(r.at.x), top: at(r.at.y), width: at(face) }}>
                <button type="button" onClick={() => setOrbitRing(r.id)} data-orbit-more={r.id} aria-label={t('+{n} more', { n: r.more })}
                  className={`flex h-full min-h-0! w-full min-w-0! items-center justify-center rounded-full border text-meta font-semibold focus-visible:outline-2 focus-visible:outline-focus ${ring && r.id !== ring ? 'border-soft bg-canvas text-muted' : 'border-default bg-surface text-default dark:bg-raised'}`}>+{r.more}</button>
              </li>,
            ] : []),
          ])}
        </ul>
      </div>
      <section className="mt-3">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h2 className="shrink-0 text-meta font-semibold text-muted">{ring ? RING_LABEL[ring]() : t('Furthest away')}{ring && <span className="ms-2 font-normal tabular-nums">{shown.length}</span>}</h2>
          <PhoneCircle {...choice} />
        </div>
        <div data-orbit-list><PeopleList label={ring ? RING_LABEL[ring]() : t('Furthest away')} people={shown.map((a) => a.person)} {...listed} /></div>
      </section>
    </div>
  )
}

export function Orbit({ people, circle, listed, onCircle, onNewCircle }: { people: readonly Person[]; circle: string; listed: Listed; onCircle: (id: string) => void; onNewCircle: () => void }) {
  const wide = useMediaQuery(DESKTOP_HEADER_QUERY)
  const { circles, today } = listed
  const [near, setNear] = useState('')
  const ties = usePersonTieRows()
  const only = withRhythm(people, circles).find((c) => c.id === circle)
  const all = useMemo(() => around(only ? people.filter((p) => inCircle(p, only)) : people, circles, today), [people, circles, today, only])
  const stars = useMemo(() => (wide ? orbit(all, circles, ROOM) : []), [all, circles, wide])
  const lines = useMemo(() => {
    const on = new Map(stars.map((s) => [s.person.id, s]))
    return (ties ?? []).flatMap((tie) => {
      const [a, b] = [on.get(tie.person_id ?? ''), on.get(tie.other_id ?? '')]
      return !tie.deleted_at && a && b ? [{ id: tie.id, a, b }] : []
    })
  }, [ties, stars])

  if (!all.length) return <EmptyState title={t('A circle with a rhythm puts its people here.')} action={{ label: t('New circle'), onClick: onNewCircle }} />
  if (!wide) return <PhoneOrbit all={all} listed={listed} choice={{ people, circles, value: circle, onChange: onCircle }} />
  return (
    <div className="@container" data-people-orbit>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 @4xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div role="group" aria-label={t('Orbit')} className="@container relative mx-auto aspect-square w-full max-w-[44rem]">
          <svg viewBox="0 0 1000 1000" aria-hidden="true" className="absolute inset-0 h-full w-full">
            {RINGS.map((r) => <circle key={r.id} cx="500" cy="500" r={r.radius} fill="none" stroke="var(--ot-line-strong)" strokeWidth="1.5" strokeDasharray="6 9" strokeLinecap="round" opacity="0.7" />)}
            {lines.map(({ id, a, b }) => {
              const on = near === a.person.id || near === b.person.id
              return <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? 'var(--ot-accent)' : 'var(--ot-line-strong)'} strokeWidth={on ? 3 : 1.5} data-orbit-tie={id} />
            })}
          </svg>
          <span aria-hidden="true" className="absolute inset-s-1/2 top-1/2 flex h-[9%] w-[9%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-meta font-semibold text-on-accent rtl:translate-x-1/2">{t('You')}</span>
          {RINGS.filter((r) => stars.some((s) => s.ring === r.id)).map((r) => (
            <span key={r.id} aria-hidden="true" className="absolute start-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap bg-canvas px-1.5 md:bg-(--ot-surface) text-meta text-muted rtl:translate-x-1/2" style={{ top: at(500 + r.radius) }}>{RING_LABEL[r.id]()}</span>
          ))}
          <ul>{stars.map((s) => <Face key={s.person.id} star={s} face={ROOM.face} onNear={setNear} />)}</ul>
        </div>
        <section>
          <h2 className="pb-1 text-meta font-semibold text-muted">{t('Furthest away')}</h2>
          <ul className="-mx-2" data-orbit-list>{all.map((a) => <li key={a.person.id} className="row-offscreen"><PersonRow person={a.person} due={a.away >= 1 && !pausedUntil(a.person, today)} under={[a.heard && agoWords(a.days), everyWords(a.every)].filter(Boolean).join(' · ')} /></li>)}</ul>
        </section>
      </div>
    </div>
  )
}
