// The Locations page (OpenSpec changes task-locations, "Locations page", and
// locations-map): the user's saved locations (the `place` entity) in their order, each
// with its address and its number of open tasks. On a wide screen with maps on, the list
// sits beside a map: a row selects its pin and a pin its row, a click on the map adds a
// location there, the selected pin drags, and armed location reminders draw their
// circles (locations-map D1–D5). Elsewhere the list stands alone under a map strip and a
// row opens the location's open tasks. Places are created here or with "Save for reuse"
// in a task's location editor; edit, move up and down and delete are in each row's menu.
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { useOpenTasks } from '../../lib/liveTasks'
import {
  createPlace, deletePlace, formatCoordinates, geoOf, linkedPlaceId, parseCoordinates, placeEncrypted, reorderPlaces, reverseAddress,
  round6, updatePlace, useLocationReminders, useMapsOn,
} from '../../lib/locations'
import type { Geo, Place } from '../../lib/types'
import { Button, EmptyState, Input, PageBody, PageHeader, Field, ActionMenu, useConfirm, useMediaQuery, type ActionGroup } from '../../ui'
import { t } from '../../lib/i18n'
import { act, reportActionError } from '../actionError'
import { navigate } from '../router'
import { hasWebGL, LocationMap } from './LocationMap'
import type { MapCircle, MapPoint } from './MapView'
import { usePlaces } from './LocationEditor'

/** The two-pane layout's width (locations-map D1). */
const SPLIT_QUERY = '(min-width: 64rem)'

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

const sameGeo = (a: Geo | null, b: Geo | null) => (a === null || b === null ? a === b : round6(a.lat) === round6(b.lat) && round6(a.lon) === round6(b.lon))

/**
 * The location form: a new location (optionally at a point picked on the map, whose
 * nearest address fills the fields the user has not typed in), or an edit of one,
 * writing only the fields that changed (locations-map D3, D4).
 */
function PlaceForm({ place, at, onAt, onDone }: { place?: Place; at?: Geo | null; onAt?: (geo: Geo | null) => void; onDone: () => void }) {
  const initialGeo = place ? geoOf(place) : null
  const startGeo = initialGeo && initialGeo !== 'encrypted' ? initialGeo : null
  const [name, setName] = useState(place?.name ?? '')
  const [address, setAddress] = useState(place?.address ?? '')
  const [coords, setCoords] = useState(startGeo ? formatCoordinates(startGeo.lat, startGeo.lon) : '')
  const [error, setError] = useState('')
  const typed = useRef({ name: !!place, address: !!place })

  // A point from the map: its coordinates in the field.
  useEffect(() => {
    if (!at || sameGeo(at, parseCoordinates(coords))) return
    setCoords(formatCoordinates(at.lat, at.lon))
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the picked point only
  }, [at?.lat, at?.lon])
  // ...and its nearest address (and a place's own name) where nothing is typed, once per point,
  // with a connection; a point comes only from the map, so maps are on. An answer for a point
  // no longer picked is dropped.
  const looked = useRef<Geo | null>(null)
  const current = useRef(at)
  current.current = at
  useEffect(() => {
    if (!at || !online() || (looked.current && sameGeo(looked.current, at))) return
    const asked = at
    looked.current = asked
    void reverseAddress(asked.lat, asked.lon).then((r) => {
      if (!r || !current.current || !sameGeo(current.current, asked)) return
      if (!typed.current.address && r.address) setAddress(r.address)
      // A place's own name (a café, a station), not a street address the address line already reads.
      if (!typed.current.name && r.name && !r.address?.startsWith(r.name)) setName(r.name)
    }).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- follows the picked point only
  }, [at?.lat, at?.lon])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return onDone()
    const geo = coords.trim() ? parseCoordinates(coords) : null
    if (coords.trim() && !geo) { setError(t('Type coordinates as latitude, longitude, such as 45.4642, 9.19.')); return }
    try {
      if (!place) await createPlace({ name, address, geo })
      else {
        const patch: Parameters<typeof updatePlace>[1] = {}
        if (name.trim() !== place.name) patch.name = name
        if (address.trim() !== place.address) patch.address = address
        if (!sameGeo(geo, startGeo)) patch.geo = geo
        if (Object.keys(patch).length) await updatePlace(place.id, patch)
      }
      onDone()
    } catch (err) {
      reportActionError(err)
    }
  }
  return (
    <form className="mb-4 space-y-2 rounded-control border border-default p-3" onSubmit={submit} data-new-place={place ? undefined : ''} data-edit-place={place?.id}>
      <Field label={t('Name')}>
        <Input autoFocus value={name} maxLength={200} onChange={(e) => { typed.current.name = true; setName(e.target.value) }} placeholder={t('Home, Office, Gym…')} />
      </Field>
      <Field label={t('Address')} description={t('Optional')}>
        <Input value={address} maxLength={500} onChange={(e) => { typed.current.address = true; setAddress(e.target.value) }} />
      </Field>
      <Field label={t('Coordinates')} description={t('Optional, such as 45.4642, 9.19')} error={error || undefined}>
        <Input value={coords} inputMode="decimal" onChange={(e) => {
          setCoords(e.target.value)
          setError('')
          onAt?.(e.target.value.trim() ? parseCoordinates(e.target.value) : null)
        }} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" variant="primary" disabled={!name.trim()}>{place ? t('Save') : t('Add location')}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>
      </div>
    </form>
  )
}

interface RowProps {
  place: Place
  count: number
  index: number
  total: number
  order: string[]
  /** The two-pane layout: the row selects, its count opens the tasks. */
  split: boolean
  selected: boolean
  onSelect: () => void
}

function PlaceRow({ place, count, index, total, order, split, selected, onSelect }: RowProps) {
  const [editing, setEditing] = useState(false)
  const confirm = useConfirm()
  const encrypted = placeEncrypted(place)
  const name = encrypted ? t('Encrypted') : place.name || t('Untitled location')
  const open = () => navigate({ view: 'place', id: place.id })
  const move = (to: number) => {
    const next = [...order]
    next.splice(index, 1)
    next.splice(to, 0, place.id)
    act(reorderPlaces(next))
  }
  const groups: ActionGroup[] = [
    { items: [
      { kind: 'action', id: 'edit', label: t('Edit…'), icon: 'pencil', disabled: encrypted, reason: t('Unlock encryption on this device to edit it.'), onSelect: () => setEditing(true) },
      { kind: 'action', id: 'up', label: t('Move up'), icon: 'arrow-up', disabled: index === 0, onSelect: () => move(index - 1) },
      { kind: 'action', id: 'down', label: t('Move down'), icon: 'arrow-down', disabled: index === total - 1, onSelect: () => move(index + 1) },
    ] },
    { items: [
      { kind: 'confirm', id: 'delete', label: t('Delete location'), icon: 'trash-2', tone: 'danger', confirm: {
        title: t('Delete “{name}”?', { name }),
        body: count > 0
          ? t('{n, plural, one {# task keeps showing this location as it was set.} other {# tasks keep showing this location as it was set.}}', { n: count })
          : t('No task is linked to this location.'),
        confirmLabel: t('Delete location'), tone: 'danger', onConfirm: () => deletePlace(place.id),
      } },
    ] },
  ]
  if (editing) return <li data-place-row={place.id}><PlaceForm place={place} onDone={() => setEditing(false)} /></li>
  const countText = t('{n, plural, one {# open task} other {# open tasks}}', { n: count })
  return (
    <li className={`group relative flex min-h-11 items-center gap-2 rounded-control px-2 ${selected ? 'row-selected' : 'hover:bg-hover'}`} data-place-row={place.id} data-selected={selected || undefined}>
      <button type="button" className="flex min-w-0 flex-1 items-center gap-3 py-1.5 text-start" aria-current={selected || undefined} onClick={split ? onSelect : open} data-place-main>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body text-default">{name}</span>
          {!encrypted && place.address && <span className="block truncate text-meta text-muted">{place.address}</span>}
        </span>
        {!split && <span className="shrink-0 text-meta tabular-nums text-faint">{countText}</span>}
      </button>
      {split && (
        <button type="button" className="shrink-0 rounded-chip px-1 py-1 text-meta tabular-nums text-muted hover:text-default hover:underline" onClick={open}
          aria-label={t('{n, plural, one {# open task at {name}} other {# open tasks at {name}}}', { n: count, name })} data-place-open>
          {countText}
        </button>
      )}
      <ActionMenu label={t('Menu for location {name}', { name })} groups={groups} />
      {confirm.element}
    </li>
  )
}

export function PlacesView() {
  const places = usePlaces()
  const openTasks = useOpenTasks()
  const reminders = useLocationReminders()
  const mapsOn = useMapsOn()
  const wide = useMediaQuery(SPLIT_QUERY)
  const [offlineAtLoad] = useState(() => !online())
  const [failed, setFailed] = useState(false)
  const split = wide && mapsOn && !offlineAtLoad && !failed && hasWebGL()
  const [adding, setAdding] = useState(false)
  // The point clicked on the map (reverse-searched) and the one typed in the form, which moves the draft pin only.
  const [picked, setPicked] = useState<Geo | null>(null)
  const [typedAt, setTypedAt] = useState<Geo | null | undefined>(undefined)
  const draft = adding ? (typedAt !== undefined ? typedAt : picked) : null
  const [selected, setSelected] = useState<string | null>(null)

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const task of openTasks) {
      const id = linkedPlaceId(task)
      if (id) m.set(id, (m.get(id) ?? 0) + 1)
    }
    return m
  }, [openTasks])
  const geos = useMemo(() => {
    const m = new Map<string, Geo>()
    for (const p of places) {
      const g = geoOf(p)
      if (g && g !== 'encrypted') m.set(p.id, g)
    }
    return m
  }, [places])
  const points = useMemo<MapPoint[]>(() => places.flatMap((p) => {
    const g = geos.get(p.id)
    return g ? [{ lat: g.lat, lon: g.lon, label: p.name, id: p.id }] : []
  }), [places, geos])
  // Each armed location reminder on an open linked task, one circle per place and radius (locations-map D5).
  const circles = useMemo<MapCircle[]>(() => {
    const open = new Map(openTasks.map((task) => [task.id, task]))
    const seen = new Set<string>()
    const out: MapCircle[] = []
    for (const r of reminders) {
      const task = open.get(r.task_id)
      const id = task ? linkedPlaceId(task) : null
      const g = id ? geos.get(id) : undefined
      const radius = r.radius_m ?? 150
      if (!g || seen.has(`${id}:${radius}`)) continue
      seen.add(`${id}:${radius}`)
      out.push({ lat: g.lat, lon: g.lon, radius_m: radius })
    }
    return out
  }, [reminders, openTasks, geos])
  const order = places.map((p) => p.id)

  // A selection that no longer exists (deleted, or the pin removed) is dropped.
  useEffect(() => {
    if (selected && !places.some((p) => p.id === selected)) setSelected(null)
  }, [places, selected])

  const startAdding = () => { setSelected(null); setAdding(true) }
  const stopAdding = () => { setAdding(false); setPicked(null); setTypedAt(undefined) }
  const select = (id: string) => {
    setSelected(id)
    document.querySelector(`[data-place-row="${CSS.escape(id)}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }
  const pick = (geo: Geo) => {
    if (selected) { setSelected(null); return }
    setPicked(geo)
    setTypedAt(undefined)
    setAdding(true)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && selected && !e.defaultPrevented) setSelected(null)
  }

  const header = (
    <PageHeader title={t('Locations')} meta={places.length} help="locations"
      actions={<Button variant="primary" size="sm" icon="plus" onClick={startAdding}>{t('New location')}</Button>} />
  )
  const list = (
    <>
      {adding && <PlaceForm at={picked} onAt={split ? setTypedAt : undefined} onDone={stopAdding} />}
      {places.length > 0 && (
        <ul className="space-y-0.5" aria-label={t('Locations')}>
          {places.map((p, i) => (
            <PlaceRow key={p.id} place={p} count={counts.get(p.id) ?? 0} index={i} total={places.length} order={order}
              split={split} selected={split && selected === p.id} onSelect={() => setSelected(p.id)} />
          ))}
        </ul>
      )}
      {places.length === 0 && !adding && (
        <EmptyState title={split ? t('Click the map to save a location.') : t('No saved locations yet.')}
          action={{ label: t('New location'), onClick: startAdding }} />
      )}
    </>
  )

  if (split) {
    return (
      <PageBody width="full" flush className="page-fill flex flex-col" data-places-page data-places-layout="split" onKeyDown={onKeyDown}>
        {header}
        <div className="flex min-h-0 flex-1 gap-4 pb-6">
          <div className="-ms-2 w-80 shrink-0 overflow-y-auto ps-2 pe-1" data-places-list>{list}</div>
          <LocationMap label={t('Map of your locations')} points={points} circles={circles} selected={selected} draft={draft}
            onSelect={select} onPick={pick} onMove={(id, geo) => act(updatePlace(id, { geo }))} onUnavailable={() => setFailed(true)}
            className="min-w-0 flex-1 overflow-hidden rounded-control border border-default" />
        </div>
      </PageBody>
    )
  }
  return (
    <PageBody width="form" data-places-page data-places-layout="list">
      {header}
      {adding && <PlaceForm onDone={stopAdding} />}
      {points.length > 0 && !offlineAtLoad && (
        <LocationMap label={t('Map of your locations')} points={points} circles={circles}
          className="mb-4 h-56 w-full overflow-hidden rounded-control border border-default" />
      )}
      {places.length > 0 && (
        <ul className="space-y-0.5" aria-label={t('Locations')}>
          {places.map((p, i) => <PlaceRow key={p.id} place={p} count={counts.get(p.id) ?? 0} index={i} total={places.length} order={order} split={false} selected={false} onSelect={() => undefined} />)}
        </ul>
      )}
      {places.length === 0 && !adding && <EmptyState title={t('No saved locations yet.')} action={{ label: t('New location'), onClick: startAdding }} />}
    </PageBody>
  )
}
