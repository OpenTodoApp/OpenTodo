// People by circle (OpenSpec change people-in-touch, design D4): a card in each circle's own
// colour with the people in it and how long it has been; who is in none comes last. One that
// fills itself (people-smart) says its conditions instead of a rhythm. On a phone a card has one
// line of faces and opens into the list's rows (people-on-a-phone D1).
import { useState, type ReactNode } from 'react'
import { agoWords } from '../../lib/ago'
import { deleteCircle, moveCircle } from '../../lib/circleActions'
import { t } from '../../lib/i18n'
import { around as byAway } from '../../lib/orbit'
import { isSmart, membersOf, ruleOf, type Around } from '../../lib/smartCircles'
import { heardDays } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { DESKTOP_HEADER_QUERY, EmptyState, hueFor, Icon, Menu, MenuItem, useMediaQuery } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { SPLIT_QUERY } from '../panel'
import { CircleTaskForm, openCircleTask } from './CircleTaskForm'
import { PeopleList } from './PeopleList'
import { setCircleOpen, useOpenCircles } from './peopleViewStore'
import { PersonFace } from './PersonFace'
import { everyWords, firstName, ruleWords } from './words'

function Faces({ people, today, due }: { people: readonly Person[]; today: string; due: ReadonlySet<string> }) {
  return (
    <ul className="-mx-2 mt-2 flex flex-wrap">
      {people.map((p) => {
        const days = heardDays(p, today)
        return (
          <li key={p.id}>
            <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-circle-person={p.id}
              className="flex w-24 flex-col items-center gap-1.5 rounded-card p-2 text-center hover:bg-hue-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus sm:w-28">
              <PersonFace person={p} size="xl" className="ring-4 ring-canvas" />
              <span className="user-text mt-1 line-clamp-2 w-full text-body text-strong">{p.name}</span>
              {days !== null && <span className={`text-meta ${due.has(p.id) ? 'text-warning' : 'text-muted'}`}>{agoWords(days)}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** What a circle's menu changes. */
function CircleMenu({ circle: c, circles, people, onEdit, className = '' }: { circle: Circle; circles: readonly Circle[]; people: readonly Person[]; onEdit: (circle: Circle) => void; className?: string }) {
  const [task, setTask] = useState(false)
  const split = useMediaQuery(SPLIT_QUERY)
  const i = circles.indexOf(c)
  const move = (by: 1 | -1) => act(moveCircle(circles, c.id, by).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) }))
  return (
    <>
      <Menu kind="menu" align="end" label={t('Actions for {name}', { name: c.name })} trigger={<Icon name="ellipsis" />} triggerClassName={`ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon ${className}`}>
        {people.length > 0 && <MenuItem icon="list-checks" label={t('Task for everyone…')} onSelect={() => (split ? openCircleTask(c, people) : setTask(true))} data-circle-task />}
        <MenuItem icon="pencil" label={t('Edit')} onSelect={() => onEdit(c)} />
        {i > 0 && <MenuItem icon="arrow-up" label={t('Move up')} onSelect={() => move(-1)} />}
        {i < circles.length - 1 && <MenuItem icon="arrow-down" label={t('Move down')} onSelect={() => move(1)} />}
        <MenuItem icon="trash-2" danger label={t('Delete')} onSelect={() => act(deleteCircle(c).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))} />
      </Menu>
      {task && <CircleTaskForm circle={c} people={people} onClose={() => setTask(false)} />}
    </>
  )
}

const Rule = ({ says }: { says: string }) => <p className="flex items-start gap-1.5 text-meta text-hue" data-circle-rule><Icon name="filter" size="xs" className="mt-0.5 shrink-0" /><span className="user-text min-w-0">{says}</span></p>

/** The faces that fit beside each other on a phone. */
const LINE = 5

/** Who stands on that line: those longest over their rhythm, as in Orbit, in the order of the circle. */
function onLine(people: readonly Person[], { circles, today }: Around): readonly Person[] {
  if (people.length <= LINE) return people
  const first = new Set([...byAway(people, circles, today).map((a) => a.person), ...people])
  const kept = new Set([...first].slice(0, LINE - 1))
  return people.filter((p) => kept.has(p))
}

/** A circle on a phone: one line of faces, or everybody in it as the list's rows. */
function Card({ id, name, color, every, says, menu, people, around, due }: {
  id: string; name: string; color?: string | null; every?: ReactNode; says?: string; menu?: ReactNode; people: readonly Person[]; around: Around; due: ReadonlySet<string>
}) {
  const open = useOpenCircles().has(id) && people.length > 0
  const shown = onLine(people, around)
  const more = people.length - shown.length
  const toggle = () => setCircleOpen(id, !open)
  const title = <><span className="user-text min-w-0 truncate text-h3 text-strong">{name}</span>{every && <span className="shrink-0 text-meta text-hue">{every}</span>}</>
  return (
    <section data-hue={color === undefined ? undefined : hueFor(color)} data-circle={id} aria-label={name} className={`rounded-card px-3 pt-1 pb-2 ${color === undefined ? 'border border-default' : 'bg-hue-soft'}`}>
      <header className="flex items-center gap-1">
        <h2 className="min-w-0 flex-1">
          {people.length > 0
            ? <button type="button" aria-expanded={open} onClick={toggle} data-circle-open className="flex min-h-11 w-full items-center gap-2 rounded-control px-1 text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">{title}<Icon name={open ? 'chevron-down' : 'chevron-right'} size="sm" className="ms-auto shrink-0 text-muted" /></button>
            : <span className="flex min-h-11 items-center gap-2 px-1">{title}</span>}
        </h2>
        {menu}
      </header>
      {says && <div className="px-1 pb-1"><Rule says={says} /></div>}
      {open ? (
        <div className="mb-1 rounded-card bg-surface px-3 py-1 dark:bg-raised"><PeopleList label={name} people={people} circles={around.circles} due={due} open={around.open} today={around.today} within={id !== ''} /></div>
      ) : people.length > 0 && (
        <ul className="grid grid-cols-[repeat(5,minmax(0,5rem))]">
          {shown.map((p) => (
            <li key={p.id} className="min-w-0">
              <button type="button" onClick={() => navigate({ view: 'people', id: p.id })} data-circle-person={p.id} aria-label={p.name}
                className="flex w-full flex-col items-center gap-1.5 rounded-card py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <PersonFace person={p} size="lg" className="ring-3 ring-canvas" />
                <span className="user-text w-full truncate text-center text-meta text-strong">{firstName(p)}</span>
              </button>
            </li>
          ))}
          {more > 0 && (
            <li>
              <button type="button" onClick={toggle} aria-label={t('+{n} more', { n: more })} data-circle-more className="flex w-full flex-col items-center rounded-card py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <span className="flex size-10 items-center justify-center rounded-full bg-canvas text-meta font-semibold text-hue ring-3 ring-canvas">+{more}</span>
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  )
}

export function Circles({ people, around, due, onEdit }: {
  people: readonly Person[]; around: Around; due: ReadonlySet<string>; onEdit: (circle: Circle | null) => void
}) {
  const wide = useMediaQuery(DESKTOP_HEADER_QUERY)
  const { circles, today } = around
  if (circles.length === 0) return <EmptyState title={t('No circles yet.')} action={{ label: t('New circle'), onClick: () => onEdit(null) }} />
  const members = new Map(circles.map((c) => [c.id, membersOf(c, people, around)]))
  const placed = new Set([...members.values()].flat())
  const rest = people.filter((p) => !placed.has(p))
  const everyOf = (c: Circle) => (!!c.every && !isSmart(c) ? everyWords(c.every) : undefined)
  const says = (c: Circle) => ruleWords(ruleOf(c), circles)
  if (!wide) {
    return (
      <div className="space-y-3" data-people-circles>
        {circles.map((c) => <Card key={c.id} id={c.id} name={c.name} color={c.color ?? null} every={everyOf(c)} says={says(c)} menu={<CircleMenu circle={c} circles={circles} people={members.get(c.id)!} onEdit={onEdit} />} people={members.get(c.id)!} around={around} due={due} />)}
        {rest.length > 0 && <Card id="" name={t('In no circle')} people={rest} around={around} due={due} />}
      </div>
    )
  }
  return (
    <div className="space-y-4" data-people-circles>
      {circles.map((c) => {
        const inside = members.get(c.id)!
        const every = everyOf(c)
        return (
          <section key={c.id} data-hue={hueFor(c.color)} data-circle={c.id} aria-label={c.name} className="rounded-card bg-hue-soft p-4">
            <header className="flex items-center gap-2">
              <h2 className="user-text min-w-0 truncate text-h3 text-strong">{c.name}</h2>
              {every && <span className="shrink-0 text-meta text-hue">{every}</span>}
              <CircleMenu circle={c} circles={circles} people={inside} onEdit={onEdit} className="ms-auto" />
            </header>
            {says(c) && <Rule says={says(c)} />}
            {inside.length > 0 && <Faces people={inside} today={today} due={due} />}
          </section>
        )
      })}
      {rest.length > 0 && (
        <section aria-label={t('In no circle')} className="px-4">
          <h2 className="text-meta font-semibold text-muted">{t('In no circle')}</h2>
          <Faces people={rest} today={today} due={due} />
        </section>
      )}
    </div>
  )
}
