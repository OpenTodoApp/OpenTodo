// The People screen (OpenSpec change people): everybody by name with what is open with
// each; /people/<id> opens a person's page.
import { useDeferredValue, useMemo, useState } from 'react'
import { t } from '../../lib/i18n'
import { usePeopleEnabled } from '../../lib/peoplePrefs'
import { agoWords } from '../../lib/ago'
import { heardDays } from '../../lib/touch'
import { inOrder, type PeopleOrder } from '../../lib/peopleList'
import { findPeople, openCount, personOf } from '../../lib/persons'
import type { Imported } from '../../lib/personActions'
import { saveContacts } from '../../lib/vcardWrite'
import type { Circle } from '../../lib/types'
import { Button, DESKTOP_HEADER_QUERY, EmptyState, Icon, Input, Menu, MenuItem, PageBody, PageHeader, SegmentedControl, useMediaQuery } from '../../ui'
import { showUndoToast } from '../bulk/toastStore'
import { navigate } from '../router'
import { useShortcutScope } from '../shortcuts'
import { useToday } from '../useViews'
import { CircleForm } from './CircleForm'
import { Circles } from './Circles'
import { FirstCircles } from './FirstCircles'
import { ImportPeople } from './ImportPeople'
import { Orbit, OrbitCircle } from './Orbit'
import { MaybeSame } from './MergePeople'
import { Open, PeopleList, TickBox } from './PeopleList'
import { usePeopleSelection } from './PeopleSelection'
import { PersonFace, personHue } from './PersonFace'
import { PersonForm } from './PersonForm'
import { PersonPage } from './PersonPage'
import { PhoneContacts } from './PhoneContacts'
import { Places } from './Places'
import { setPersonForm, usePersonForm } from './personFormStore'
import { ORDERS, setPeopleOrder, setPeopleView, usePeopleOrder, usePeopleView } from './peopleViewStore'
import { usePeopleModel, useTouch } from './usePeopleModel'

/** From this many people on, the list can be searched. */
const SEARCH_FROM = 9

function PeopleOff() {
  return (
    <PageBody width="form" data-people-off>
      <PageHeader title={t('People')} />
      <EmptyState title={t('People is off')}
        control={<Button size="sm" variant="secondary" onClick={() => navigate({ view: 'settings', section: 'features', page: 'all', anchor: 'people' })}>{t('Manage features')}</Button>} />
    </PageBody>
  )
}

const ORDER_LABEL: Record<PeopleOrder, () => string> = { name: () => t('Name'), quiet: () => t('Longest silence'), date: () => t('Next date') }

function Order({ value }: { value: PeopleOrder }) {
  return (
    <Menu kind="menu" align="end" label={t('Order by: {name}', { name: ORDER_LABEL[value]() })} title={t('Order by')} triggerClassName="ui-btn ui-btn--ghost ui-btn--sm shrink-0 text-muted" triggerProps={{ 'data-people-order': value }}
      trigger={<>{ORDER_LABEL[value]()}<Icon name="chevron-down" size="xs" /></>}>
      {ORDERS.map((o) => <MenuItem key={o} radio checked={o === value} label={ORDER_LABEL[o]()} onSelect={() => setPeopleOrder(o)} />)}
    </Menu>
  )
}

/** Moves the focus over the rows on the screen, from none to the first. */
function step(by: 1 | -1): void {
  const rows = [...document.querySelectorAll<HTMLElement>('[data-people-page] [data-person-row]')]
  const at = rows.findIndex((r) => r === document.activeElement || r.parentElement!.contains(document.activeElement))
  rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + by))]?.focus()
}

export default function PeopleScreen({ id }: { id?: string }) {
  const on = usePeopleEnabled()
  const model = usePeopleModel()
  const today = useToday()
  const touch = useTouch(model.persons, today)
  const view = usePeopleView()
  const adding = usePersonForm()
  const [circleForm, setCircleForm] = useState<{ circle: Circle | null; first?: readonly string[] } | null>(null)
  const [circle, setCircle] = useState('')
  const [importing, setImporting] = useState(false)
  const [added, setAdded] = useState<Imported | null>(null)
  const [onPhone, setOnPhone] = useState(false)
  const desktop = useMediaQuery(DESKTOP_HEADER_QUERY)
  const [query, setQuery] = useState('')
  const wanted = useDeferredValue(query)
  const [showAway, setShowAway] = useState(false)
  const due = useMemo(() => new Set(touch?.due.map((d) => d.person.id)), [touch])
  const shown = useMemo(() => findPeople(wanted.trim() ? model.everybody : model.people, wanted), [model, wanted])

  // While the faces of the pinned stand above, the list holds the others; a search looks among everybody.
  // So does another order, where the pinned have their place too (people-list D2).
  const chosen = usePeopleOrder()
  const order = model.everybody.length >= SEARCH_FROM ? chosen : 'name'
  const pinned = wanted.trim() || order !== 'name' ? [] : model.people.filter((p) => p.pinned)
  const rest = useMemo(() => inOrder(pinned.length ? shown.filter((p) => !p.pinned) : shown, order, today), [shown, pinned.length, order, today])

  const listedPeople = useMemo(() => [...pinned, ...rest], [rest]) // eslint-disable-line react-hooks/exhaustive-deps -- the pinned change with the rest
  const everyoneShown = on && !id && (view === 'all' || model.people.length === 0)
  const selection = usePeopleSelection({ people: listedPeople, circles: touch?.circles ?? [], enabled: everyoneShown && model.people.length > 0, onNewCircle: (first) => setCircleForm({ circle: null, first }) })
  useShortcutScope('view', { 'people.down': () => step(1), 'people.up': () => step(-1), ...(selection.close && { 'people.clear': selection.close }) }, { view: 'people', enabled: on && !id })

  const archived = model.everybody.filter((p) => p.archived)

  if (!on) return <PeopleOff />
  if (!model.loaded || !touch) return null
  const around = { circles: touch.circles, open: model.open, today }
  if (id) {
    const person = personOf(model.everybody, id)
    if (person) return <PersonPage key={person.id} person={person} open={model.open.get(person.id)} tasks={model.tasks} people={model.everybody} around={around} />
    return (
      <PageBody width="form" data-person-missing>
        <PageHeader title={t('People')} />
        <EmptyState title={t('This person is not in People.')} action={{ label: t('All people'), onClick: () => navigate({ view: 'people' }) }} />
      </PageBody>
    )
  }
  const listed = { circles: touch.circles, due, open: model.open, today }
  const everyone = (
    <>
      <MaybeSame people={model.people} open={model.open} />
      {model.everybody.length >= SEARCH_FROM && (
        <div className="mb-4 flex items-center justify-between gap-2">
          <Input type="search" aria-label={t('Find people')} placeholder={t('Find people')} value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-sm" />
          <Order value={order} />
        </div>
      )}
      {pinned.length > 0 && (
        <ul aria-label={t('Pinned')} className="-mx-2 mb-6 flex flex-wrap" data-people-pinned>
          {pinned.map((p) => {
            const tick = selection.ticks?.tickOf(p)
            return <li key={p.id} className="relative" data-ticked={tick?.ticked || undefined}>
              <button type="button" onClick={(e) => { if (tick && (tick.shown || e.ctrlKey || e.metaKey || e.shiftKey)) tick.onTick(e.shiftKey); else navigate({ view: 'people', id: p.id }) }} aria-pressed={tick?.shown ? tick.ticked : undefined} data-pinned-person={p.id} data-hue={personHue(p.id)}
                className="flex w-28 flex-col items-start gap-2 rounded-card px-2 py-3 text-start hover:bg-hue-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
                <PersonFace person={p} size="xl" />
                <span className="w-full truncate text-body text-strong">{p.name}</span>
                {due.has(p.id) && p.heard_on ? <span className="text-meta text-warning">{agoWords(heardDays(p, today)!)}</span> : <Open n={openCount(model.open.get(p.id))} />}
              </button>
              {tick?.shown && <TickBox on={tick.ticked} className="pointer-events-none absolute start-14 top-2 bg-canvas" />}
            </li>
          })}
        </ul>
      )}
      <PeopleList people={rest} ticks={selection.ticks} {...listed} searching={!!wanted.trim()} dates={order === 'date'} />
      {archived.length > 0 && !wanted.trim() && (
        <button type="button" aria-expanded={showAway} onClick={() => setShowAway(!showAway)} data-people-archived
          className="-mx-2 mt-2 flex min-h-12 items-center gap-3 rounded-control px-2 text-start text-meta font-semibold text-muted hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus">
          <span className="flex w-8 justify-center"><Icon name={showAway ? 'chevron-down' : 'chevron-right'} /></span>{t('Archived')} <span className="font-normal tabular-nums">{archived.length}</span>
        </button>
      )}
      {showAway && !wanted.trim() && <PeopleList label={t('Archived')} people={archived} {...listed} />}
      {model.everybody.length > 0 && shown.length === 0 && wanted.trim() && <EmptyState title={t('Nobody matches.')} />}
    </>
  )
  return (
    <PageBody data-people-page>
      <PageHeader title={t('People')} help="people" barActions
        actions={desktop && <Button variant="primary" size="sm" icon="plus" onClick={() => setPersonForm(true)} data-new-person>{t('New person')}</Button>}
        overflow={<>
          {selection.ticks && selection.item}
          {model.people.length > 0 && <MenuItem icon="users" label={t('New circle')} onSelect={() => { setPeopleView('circles'); setCircleForm({ circle: null }) }} />}
          <MenuItem icon="upload" label={t('Import contacts')} onSelect={() => setImporting(true)} />
          {model.people.length > 0 && <MenuItem icon="download" label={t('Export contacts')} onSelect={() => void saveContacts(model.people)} />}
          <MenuItem icon="smartphone" label={t('Sync with phone')} onSelect={() => setOnPhone(true)} />
        </>} />
      {model.people.length === 0 && (
        <EmptyState title={t('Nobody here yet.')} action={{ label: t('New person'), onClick: () => setPersonForm(true) }} secondary={{ label: t('Import contacts'), onClick: () => setImporting(true) }} />
      )}
      {model.people.length > 0 && (
        <div className="mb-5 flex min-h-9 flex-wrap items-center justify-between gap-3">
          <SegmentedControl fill label={t('Show')} value={view} onChange={setPeopleView} className="w-full sm:w-fit" data-people-view
            options={[{ id: 'all', label: t('Everyone') }, { id: 'circles', label: t('Circles') }, { id: 'orbit', label: t('Orbit') }, { id: 'places', label: t('Places') }]} />
          {view === 'orbit' && desktop && <OrbitCircle people={model.people} circles={touch.circles} value={circle} onChange={setCircle} />}
        </div>
      )}
      {model.people.length > 0 && view === 'circles' ? (
        <Circles people={model.people} around={around} due={due} onEdit={(circle) => setCircleForm({ circle })} />
      ) : model.people.length > 0 && view === 'orbit' ? (
        <Orbit people={model.people} circle={circle} listed={listed} onCircle={setCircle} onNewCircle={() => setCircleForm({ circle: null })} />
      ) : model.people.length > 0 && view === 'places' ? <Places people={model.people} listed={listed} /> : everyone}
      {adding && <PersonForm people={model.people} onClose={() => setPersonForm(false)} />}
      {circleForm && <CircleForm circle={circleForm.circle} around={around} people={model.people} first={circleForm.first} brief={!!circleForm.first} onClose={() => setCircleForm(null)} onSaved={selection.clear} />}
      {importing && <ImportPeople people={model.everybody} onClose={() => setImporting(false)} onAdded={setAdded} />}
      {added && <FirstCircles ids={added.added} people={model.people} around={around} onClose={(changed) => { setAdded(null); if (!changed && added.entry) showUndoToast(added.label, added.entry.id) }} />}
      {selection.bar}
      {onPhone && <PhoneContacts onClose={() => setOnPhone(false)} />}
    </PageBody>
  )
}
