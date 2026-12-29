// People by circle (OpenSpec change people-in-touch, design D4): a card in each circle's own
// colour with the people in it and how long it has been; who is in none comes last. One that
// fills itself (people-smart) says its conditions instead of a rhythm.
import { agoWords } from '../../lib/ago'
import { deleteCircle, moveCircle } from '../../lib/circleActions'
import { t } from '../../lib/i18n'
import { isSmart, membersOf, ruleOf, type Around } from '../../lib/smartCircles'
import { heardDays } from '../../lib/touch'
import type { Circle, Person } from '../../lib/types'
import { EmptyState, hueFor, Icon, Menu, MenuItem } from '../../ui'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { PersonFace } from './PersonFace'
import { everyWords, ruleWords } from './words'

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

export function Circles({ people, around, due, onEdit }: {
  people: readonly Person[]; around: Around; due: ReadonlySet<string>; onEdit: (circle: Circle | null) => void
}) {
  const { circles, today } = around
  if (circles.length === 0) return <EmptyState title={t('No circles yet.')} action={{ label: t('New circle'), onClick: () => onEdit(null) }} />
  const members = new Map(circles.map((c) => [c.id, membersOf(c, people, around)]))
  const placed = new Set([...members.values()].flat())
  const rest = people.filter((p) => !placed.has(p))
  return (
    <div className="space-y-4" data-people-circles>
      {circles.map((c, i) => {
        const inside = members.get(c.id)!
        const says = ruleWords(ruleOf(c), circles)
        return (
          <section key={c.id} data-hue={hueFor(c.color)} data-circle={c.id} aria-label={c.name} className="rounded-card bg-hue-soft p-4">
            <header className="flex items-center gap-2">
              <h2 className="user-text min-w-0 truncate text-h3 text-strong">{c.name}</h2>
              {!!c.every && !isSmart(c) && <span className="shrink-0 text-meta text-hue">{everyWords(c.every)}</span>}
              <Menu kind="menu" align="end" label={t('Actions for {name}', { name: c.name })} trigger={<Icon name="ellipsis" />} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm ui-btn--icon ms-auto">
                <MenuItem icon="pencil" label={t('Edit')} onSelect={() => onEdit(c)} />
                {i > 0 && <MenuItem icon="arrow-up" label={t('Move up')} onSelect={() => act(moveCircle(circles, c.id, -1).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) }))} />}
                {i < circles.length - 1 && <MenuItem icon="arrow-down" label={t('Move down')} onSelect={() => act(moveCircle(circles, c.id, 1).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) }))} />}
                <MenuItem icon="trash-2" danger label={t('Delete')} onSelect={() => act(deleteCircle(c).then((r) => { if (r.entry) showUndoToast(r.label, r.entry.id) }))} />
              </Menu>
            </header>
            {says && <p className="flex items-start gap-1.5 text-meta text-hue" data-circle-rule><Icon name="filter" size="xs" className="mt-0.5 shrink-0" /><span className="user-text min-w-0">{says}</span></p>}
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
