// @vitest-environment happy-dom
// locations-map: the Locations page beside its map on a wide screen (2.2–2.6). MapLibre
// does not run here, so MapView is replaced by a stand-in that records its props and
// lets a test click a pin or the map.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../../lib/db'
import { createPlace, locationFromPlace, setTaskLocation, updatePlace } from '../../lib/locations'
import { completeTask, createTask, resetDeviceId } from '../../lib/ops'
import { addReminder, dismissReminder } from '../../lib/reminders'
import { click, flush, key, mockFetch, render, type, waitFor } from '../../ui/test-utils'
import type { MapViewProps } from './MapView'
import { PlacesView } from './PlacesView'

const map: { props: MapViewProps | null } = vi.hoisted(() => ({ props: null }))
vi.mock('./MapView', () => ({
  default: (props: MapViewProps) => {
    map.props = props
    return <div data-map role="region" aria-label={props.label} />
  },
}))
const navigated: unknown[] = vi.hoisted(() => [])
vi.mock('../router', async (load) => ({ ...(await load<typeof import('../router')>()), navigate: (r: unknown) => navigated.push(r) }))

let n = 0
let requests: string[] = []
let wide = true
let reverse: { name?: string; address?: string } | null = { name: 'Bar Roma', address: 'Via Roma 3, Torino' }

beforeEach(async () => {
  useDatabase(`locations-map-${Date.now()}-${n++}`)
  resetDeviceId()
  requests = []
  wide = true
  map.props = null
  navigated.length = 0
  reverse = { name: 'Bar Roma', address: 'Via Roma 3, Torino' }
  mockFetch((_m, path) => {
    requests.push(path)
    if (path === '/api/v1/me') return { user: { id: 'u1' }, mfa: {}, maps: true }
    if (path.startsWith('/api/v1/maps/reverse')) return { result: reverse ? { ...reverse, lat: 45.07, lon: 7.68 } : null }
    return {}
  })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('64rem') ? wide : false, media: q, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({})) as never)
  await setMeta('mapsAvailable', true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const row = (id: string) => document.querySelector<HTMLElement>(`[data-place-row="${id}"]`)
const mapRequests = () => requests.filter((p) => p.startsWith('/api/v1/maps'))

async function seed() {
  const office = await createPlace({ name: 'Office', address: 'Via Po 2', geo: { lat: 45.07, lon: 7.69 } })
  const gym = await createPlace({ name: 'Gym', geo: { lat: 45.08, lon: 7.65 } })
  const task = await createTask({ title: 'Print badges' })
  await setTaskLocation(task, locationFromPlace((await db.places.get(office))!))
  return { office, gym, task }
}

describe('two panes', () => {
  it('puts the list beside the map on a wide screen with maps on', async () => {
    const { office, gym } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!document.querySelector('[data-places-layout="split"]') && !!map.props && map.props.points.length === 2, 'the split page with its pins')
    expect(map.props!.points.map((p) => p.id)).toEqual([office, gym])
    await r.unmount()
  })

  it('is the list alone with its map strip below 64 rem, where a row opens its tasks', async () => {
    wide = false
    const { office } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!document.querySelector('[data-places-layout="list"]') && !!row(office), 'the list page')
    expect(row(office)!.querySelector('[data-place-open]')).toBeNull()
    await click(row(office)!.querySelector('[data-place-main]')!)
    expect(navigated).toEqual([{ view: 'place', id: office }])
    await r.unmount()
  })

  it('falls back to the list when the map cannot be shown', async () => {
    await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    await act(async () => map.props!.onUnavailable?.())
    await waitFor(() => !!document.querySelector('[data-places-layout="list"]'), 'the list page')
    await r.unmount()
  })

  it('with maps off shows no map and sends nothing to a map route', async () => {
    await setMeta('mapsAvailable', false)
    await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => document.querySelectorAll('[data-place-row]').length === 2, 'the rows')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts that nothing follows
    await flush(30)
    expect(document.querySelector('[data-places-layout="list"]')).not.toBeNull()
    expect(document.querySelector('[data-map]')).toBeNull()
    expect(mapRequests()).toEqual([])
    await r.unmount()
  })
})

describe('selection', () => {
  it('a row selects its pin, its count opens the tasks, a pin selects its row, Escape clears', async () => {
    const { office, gym } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(office) && !!map.props, 'the page')
    await click(row(office)!.querySelector('[data-place-main]')!)
    await waitFor(() => map.props!.selected === office, 'Office selected')
    expect(row(office)!.dataset.selected).toBe('true')
    expect(navigated).toEqual([])
    await click(row(office)!.querySelector('[data-place-open]')!)
    expect(navigated).toEqual([{ view: 'place', id: office }])
    await act(async () => map.props!.onSelect?.(gym))
    await waitFor(() => row(gym)?.dataset.selected === 'true' && map.props!.selected === gym, 'Gym selected')
    await key(row(gym)!.querySelector('[data-place-main]')!, 'Escape')
    await waitFor(() => map.props!.selected === null, 'cleared')
    await r.unmount()
  })

  it('a click on the map while a place is selected only clears the selection', async () => {
    const { office } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(office) && !!map.props, 'the page')
    await click(row(office)!.querySelector('[data-place-main]')!)
    await waitFor(() => map.props!.selected === office, 'selected')
    await act(async () => map.props!.onPick?.({ lat: 45.1, lon: 7.7 }))
    await waitFor(() => map.props!.selected === null, 'cleared')
    expect(document.querySelector('[data-new-place]')).toBeNull()
    await r.unmount()
  })
})

describe('add from the map', () => {
  it('opens the form at the point with its nearest address, and Add location creates the place there', async () => {
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    await act(async () => map.props!.onPick?.({ lat: 45.0712345, lon: 7.6801234 }))
    await waitFor(() => !!document.querySelector('[data-new-place]'), 'the form')
    const [name, address, coords] = [...document.querySelectorAll<HTMLInputElement>('[data-new-place] input')]
    expect(coords.value).toBe('45.071235, 7.680123')
    expect(map.props!.draft).toEqual({ lat: 45.0712345, lon: 7.6801234 })
    await waitFor(() => address.value === 'Via Roma 3, Torino' && name.value === 'Bar Roma', 'the nearest address')
    expect(requests.filter((p) => p.startsWith('/api/v1/maps/reverse'))).toHaveLength(1)
    await click(document.querySelector('[data-new-place] button[type="submit"]')!)
    await waitFor(async () => (await db.places.toArray()).length === 1, 'the place')
    const [place] = await db.places.toArray()
    expect(place).toMatchObject({ name: 'Bar Roma', address: 'Via Roma 3, Torino', geo: { lat: 45.071235, lon: 7.680123 } })
    await waitFor(() => !document.querySelector('[data-new-place]') && map.props!.draft === null, 'closed')
    // The new place is selected, so the map moves to its pin and its row is marked.
    await waitFor(() => map.props!.selected === place.id && row(place.id)?.dataset.selected === 'true', 'the new place selected')
    await r.unmount()
  })

  it('a new point clears what the previous one filled, also when its lookup fails or is offline', async () => {
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    await act(async () => map.props!.onPick?.({ lat: 45.07, lon: 7.68 }))
    const inputs = () => [...document.querySelectorAll<HTMLInputElement>('[data-new-place] input')]
    await waitFor(() => inputs()[1]?.value === 'Via Roma 3, Torino' && inputs()[0].value === 'Bar Roma', 'the first address')
    reverse = null // the second lookup finds nothing
    await act(async () => map.props!.onPick?.({ lat: 45.08, lon: 7.69 }))
    await waitFor(() => inputs()[2].value === '45.08, 7.69', 'the second point')
    await waitFor(() => requests.filter((p) => p.startsWith('/api/v1/maps/reverse')).length === 2, 'the second lookup')
    expect([inputs()[0].value, inputs()[1].value]).toEqual(['', ''])
    // A typed name stays; the address the third point filled goes once the device is offline.
    reverse = { name: 'Bar Po', address: 'Via Po 9, Torino' }
    await type(inputs()[0], 'Kiosk')
    await act(async () => map.props!.onPick?.({ lat: 45.09, lon: 7.7 }))
    await waitFor(() => inputs()[1].value === 'Via Po 9, Torino', 'the third address')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await act(async () => map.props!.onPick?.({ lat: 45.1, lon: 7.71 }))
    await waitFor(() => inputs()[2].value === '45.1, 7.71', 'the fourth point')
    expect([inputs()[0].value, inputs()[1].value]).toEqual(['Kiosk', ''])
    expect(requests.filter((p) => p.startsWith('/api/v1/maps/reverse'))).toHaveLength(3)
    await r.unmount()
  })

  it('Escape cancels the draft before it clears a selection; selecting a row ends adding', async () => {
    const { office } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(office) && !!map.props, 'the page')
    await act(async () => map.props!.onPick?.({ lat: 45.1, lon: 7.7 }))
    await waitFor(() => !!document.querySelector('[data-new-place]'), 'the form')
    await key(document.querySelector('[data-new-place] input')!, 'Escape')
    await waitFor(() => !document.querySelector('[data-new-place]') && map.props!.draft === null, 'the draft cancelled')
    await act(async () => map.props!.onPick?.({ lat: 45.1, lon: 7.7 }))
    await waitFor(() => !!document.querySelector('[data-new-place]'), 'the form again')
    await click(row(office)!.querySelector('[data-place-main]')!)
    await waitFor(() => !document.querySelector('[data-new-place]') && map.props!.draft === null && map.props!.selected === office, 'adding ended, Office selected')
    await key(row(office)!.querySelector('[data-place-main]')!, 'Escape')
    await waitFor(() => map.props!.selected === null, 'the selection cleared')
    await r.unmount()
  })

  it('leaves the name empty when the nearest result is a street address', async () => {
    reverse = { name: 'Via Roma 3', address: 'Via Roma 3, Torino' }
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    await act(async () => map.props!.onPick?.({ lat: 45.07, lon: 7.68 }))
    await waitFor(() => document.querySelectorAll<HTMLInputElement>('[data-new-place] input')[1]?.value === 'Via Roma 3, Torino', 'the address')
    expect(document.querySelector<HTMLInputElement>('[data-new-place] input')!.value).toBe('')
    await r.unmount()
  })

  it('never overwrites what the user typed, and Cancel writes nothing', async () => {
    let answer!: () => void
    const late = new Promise<void>((ok) => { answer = ok })
    // The reverse search answers only after the user typed a name.
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
      const path = new URL(String(input), 'http://test.invalid').pathname
      requests.push(path)
      if (path === '/api/v1/me') return json({ user: { id: 'u1' }, mfa: {}, maps: true })
      if (path.startsWith('/api/v1/maps/reverse')) { await late; return json({ result: { name: 'Bar Roma', address: 'Via Roma 3', lat: 45, lon: 7 } }) }
      return json({})
    })
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    await act(async () => map.props!.onPick?.({ lat: 45.07, lon: 7.68 }))
    await waitFor(() => requests.some((p) => p.startsWith('/api/v1/maps/reverse')), 'the reverse search')
    const name = document.querySelector<HTMLInputElement>('[data-new-place] input')!
    await type(name, 'Bakery')
    await act(async () => { answer(); await late })
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts that nothing follows
    await flush(20)
    const [, address] = [...document.querySelectorAll<HTMLInputElement>('[data-new-place] input')]
    expect(name.value).toBe('Bakery')
    expect(address.value).toBe('Via Roma 3')
    const cancel = [...document.querySelectorAll<HTMLButtonElement>('[data-new-place] button')].find((b) => b.type === 'button')!
    await click(cancel)
    expect(document.querySelector('[data-new-place]')).toBeNull()
    expect(await db.places.count()).toBe(0)
    await r.unmount()
  })

  it('offline, fills the coordinates only and sends no reverse search', async () => {
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await act(async () => map.props!.onPick?.({ lat: 45.07, lon: 7.68 }))
    await waitFor(() => !!document.querySelector('[data-new-place]'), 'the form')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts that nothing follows
    await flush(30)
    const [name, address, coords] = [...document.querySelectorAll<HTMLInputElement>('[data-new-place] input')]
    expect([name.value, address.value, coords.value]).toEqual(['', '', '45.07, 7.68'])
    expect(requests.filter((p) => p.startsWith('/api/v1/maps/reverse'))).toEqual([])
    await r.unmount()
  })
})

describe('edit', () => {
  it('Edit writes only the changed fields; cleared coordinates remove the pin', async () => {
    wide = false
    const { gym } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(gym), 'the row')
    await click(document.querySelector('[aria-label="Menu for location Gym"]')!)
    const edit = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('Edit'))!
    await click(edit)
    await waitFor(() => !!document.querySelector(`[data-edit-place="${gym}"]`), 'the form')
    const [name, address, coords] = [...document.querySelectorAll<HTMLInputElement>(`[data-edit-place="${gym}"] input`)]
    expect([name.value, address.value, coords.value]).toEqual(['Gym', '', '45.08, 7.65'])
    const before = await db.outbox.count()
    await type(address, 'Corso Francia 12')
    await type(coords, '')
    await click(document.querySelector(`[data-edit-place="${gym}"] button[type="submit"]`)!)
    await waitFor(async () => (await db.places.get(gym))?.address === 'Corso Francia 12', 'saved')
    const place = (await db.places.get(gym))!
    expect(place.name).toBe('Gym')
    expect(place.geo).toBeNull()
    const ops = (await db.outbox.toArray()).slice(before).filter((o) => o.entity === 'place')
    expect(ops.map((o) => o.field).sort()).toEqual(['address', 'geo'])
    await r.unmount()
  })

  it('Save keeps what changed while the form was open: a dragged pin and a synced rename', async () => {
    const { office } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(office), 'the row')
    await click(document.querySelector('[aria-label="Menu for location Office"]')!)
    await click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('Edit'))!)
    await waitFor(() => !!document.querySelector(`[data-edit-place="${office}"]`), 'the form')
    // While the form is open the pin is dragged here and the place renamed on another device.
    await act(async () => map.props!.onMove!(office, { lat: 45.0755, lon: 7.6955 }))
    await updatePlace(office, { name: 'Studio' })
    await waitFor(async () => (await db.places.get(office))?.name === 'Studio', 'both changes')
    const before = await db.outbox.count()
    await click(document.querySelector(`[data-edit-place="${office}"] button[type="submit"]`)!)
    await waitFor(() => !document.querySelector(`[data-edit-place="${office}"]`), 'closed')
    expect((await db.outbox.toArray()).slice(before).filter((o) => o.entity === 'place')).toEqual([])
    expect(await db.places.get(office)).toMatchObject({ name: 'Studio', geo: { lat: 45.0755, lon: 7.6955 } })
    await r.unmount()
  })

  it('dropping the selected pin writes its coordinates and keeps the address', async () => {
    const { office } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(office) && !!map.props, 'the page')
    await click(row(office)!.querySelector('[data-place-main]')!)
    await waitFor(() => map.props!.selected === office && !!map.props!.onMove, 'selected')
    await act(async () => map.props!.onMove!(office, { lat: 45.0755555, lon: 7.6955555 }))
    await waitFor(async () => ((await db.places.get(office))?.geo as { lat: number } | null)?.lat === 45.075556, 'moved')
    expect((await db.places.get(office))!.address).toBe('Via Po 2')
    await r.unmount()
  })

  it('a selected Home Assistant zone does not drag (home-assistant-zones)', async () => {
    const { office, gym } = await seed()
    await db.places.update(gym, { managed_by: 'homeassistant' })
    const r = await render(<PlacesView />)
    await waitFor(() => !!row(gym) && !!map.props, 'the page')
    await click(row(gym)!.querySelector('[data-place-main]')!)
    await waitFor(() => map.props!.selected === gym, 'zone selected')
    expect(map.props!.onMove).toBeUndefined()
    await click(row(office)!.querySelector('[data-place-main]')!)
    await waitFor(() => map.props!.selected === office && !!map.props!.onMove, 'a place of the user drags')
    await r.unmount()
  })
})

describe('circles', () => {
  it('draws one circle per armed location reminder of an open linked task, live', async () => {
    const { task } = await seed()
    const r = await render(<PlacesView />)
    await waitFor(() => !!map.props, 'the map')
    const rem = await addReminder(task, { kind: 'arrive', radius_m: 150 })
    await addReminder(task, { kind: 'leave', radius_m: 150 }) // the same radius: one circle
    await addReminder(task, { kind: 'leave', radius_m: 300 })
    await waitFor(() => map.props!.circles?.length === 2, 'two circles')
    expect(map.props!.circles).toEqual(expect.arrayContaining([{ lat: 45.07, lon: 7.69, radius_m: 150 }, { lat: 45.07, lon: 7.69, radius_m: 300 }]))
    await dismissReminder(rem)
    await completeTask(task)
    await waitFor(() => map.props!.circles?.length === 0, 'no circle once the task is done')
    await r.unmount()
  })
})
