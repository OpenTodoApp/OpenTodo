// @vitest-environment happy-dom
// task-locations screens: the Locations page (4.1), a location's task list (4.2), a
// locked encrypted device (4.4) and the owner's Maps card (5.1).
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setMeta, useDatabase } from '../../lib/db'
import { createPlace, locationFromPlace, setTaskLocation, shownLocation } from '../../lib/locations'
import { createTask, resetDeviceId } from '../../lib/ops'
import { click, mockFetch, render, type, waitFor } from '../../ui/test-utils'
import { TaskListView } from '../TaskListView'
import { LocationPreview } from './LocationPreview'
import { MapsServerPanel } from './MapsSettings'
import { PlacesView } from './PlacesView'

let n = 0
let requests: { method: string; path: string; body?: unknown }[] = []
let failSearch = false
const settings = { enabled: true, tiles_url: 'https://tiles.example/style.json', geocoder_url: 'https://photon.example', geocoder: 'photon', geocoder_key_set: false, locked: [] as string[], defaults: { tiles_url: 'https://tiles.example/style.json', geocoder_url: 'https://photon.example' } }

beforeEach(() => {
  useDatabase(`places-view-${Date.now()}-${n++}`)
  resetDeviceId()
  requests = []
  settings.enabled = true
  settings.locked = []
  settings.geocoder = 'photon'
  settings.geocoder_key_set = false
  settings.tiles_url = settings.defaults.tiles_url
  settings.geocoder_url = settings.defaults.geocoder_url
  failSearch = false
  mockFetch((method, path, init) => {
    requests.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    if (path === '/api/v1/settings/maps') {
      if (method === 'PUT') {
        const { geocoder_key: key, ...rest } = JSON.parse(String(init!.body)) as { geocoder_key?: string }
        Object.assign(settings, rest)
        if (key !== undefined) settings.geocoder_key_set = key !== ''
      }
      return settings
    }
    if (path.startsWith('/api/v1/maps/search') && failSearch) throw new Error('The address search did not answer.')
    if (path.startsWith('/api/v1/maps/search')) return { results: [{ name: 'Via Roma 10', address: 'Via Roma 10, 10121 Torino, Italia', lat: 45.068, lon: 7.682 }], attribution: { name: 'Geoapify', url: 'https://www.geoapify.com/' } }
    if (path === '/api/v1/me') return { user: { id: 'u1' }, mfa: {}, maps: settings.enabled }
    if (path.endsWith('/public-links') || path.endsWith('/pages')) return { links: [], pages: [] }
    return {}
  })
  // The narrow page (locations-map D1): the map strip above the list; the wide page is in locationsMap.test.tsx.
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  // happy-dom has no WebGL: pretend it does, so a map would be drawn whenever there is a point.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({})) as never)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const mapRequests = () => requests.filter((r) => r.path.startsWith('/api/v1/maps'))
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-place-row]')]

/** Saves a place as a locked encrypted device holds it: ciphertext it cannot read. */
async function lockedPlace(): Promise<string> {
  const { db } = await import('../../lib/db')
  const id = await createPlace({ name: 'Studio', address: 'Via Roma 1', geo: { lat: 45.07, lon: 7.68 } })
  const row = (await db.places.get(id))!
  await db.places.put({ ...row, name: 'enc:v1:AAAA', address: 'enc:v1:BBBB', geo: 'enc:v1:CCCC', _e2ee: { raw: { name: 'enc:v1:AAAA', address: 'enc:v1:BBBB', geo: 'enc:v1:CCCC' } } } as never)
  return id
}

describe('Locations page', () => {
  it('lists the locations in their order with address and open tasks, and moves one down', async () => {
    const office = await createPlace({ name: 'Office', address: 'Via Po 2' })
    await createPlace({ name: 'Gym' })
    const { db } = await import('../../lib/db')
    const task = await createTask({ title: 'Print badges' })
    await setTaskLocation(task, locationFromPlace((await db.places.get(office))!))
    const r = await render(<PlacesView />)
    // The open-task counts follow the live task list, which may arrive after the rows.
    await waitFor(() => rows().length === 2 && /1 open task/.test(rows()[0].textContent ?? ''), 'two rows with their counts')
    expect(rows().map((el) => el.textContent)).toEqual([
      expect.stringMatching(/Office.*Via Po 2.*1 open task/),
      expect.stringMatching(/Gym.*0 open tasks/),
    ])
    await click(document.querySelector('[aria-label="Menu for location Office"]')!)
    const down = [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes('Move down'))!
    await click(down)
    await waitFor(() => rows()[0]?.textContent?.includes('Gym') ?? false, 'Gym first')
    await r.unmount()
  })

  it('offers a Home Assistant zone for reordering only (home-assistant-zones)', async () => {
    const { db } = await import('../../lib/db')
    const zone = await createPlace({ name: 'Home' })
    await db.places.update(zone, { managed_by: 'homeassistant' })
    await createPlace({ name: 'Gym' })
    const r = await render(<PlacesView />)
    await waitFor(() => rows().length === 2, 'two rows')
    const items = () => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
    const item = (label: string) => items().find((el) => el.textContent?.includes(label))!
    await click(document.querySelector('[aria-label="Menu for location Home"]')!)
    expect(item('Edit').hasAttribute('disabled')).toBe(true)
    expect(item('Delete location').hasAttribute('disabled')).toBe(true)
    expect(item('Delete location').textContent).toContain('Change it in Home Assistant.')
    expect(item('Move down').hasAttribute('disabled')).toBe(false)
    await click(item('Move down'))
    await waitFor(() => rows()[0]?.textContent?.includes('Gym') ?? false, 'Gym first')
    // A location the user made keeps Edit and Delete.
    await click(document.querySelector('[aria-label="Menu for location Gym"]')!)
    expect(item('Edit').hasAttribute('disabled')).toBe(false)
    expect(item('Delete location').hasAttribute('disabled')).toBe(false)
    await r.unmount()
  })

  it('shows "Encrypted" for a location a locked device cannot read, with no pin and no map request', async () => {
    await setMeta('mapsAvailable', true)
    await lockedPlace()
    const r = await render(<PlacesView />)
    await waitFor(() => rows().length === 1, 'the row')
    expect(rows()[0].textContent).toContain('Encrypted')
    expect(rows()[0].textContent).not.toContain('Via Roma')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts that no map or request follows
    await act(async () => { await new Promise((ok) => setTimeout(ok, 50)) })
    expect(document.querySelector('.h-56')).toBeNull() // no map: nothing to pin
    expect(mapRequests()).toEqual([])
    await r.unmount()
  })

  it('does draw a map for a readable location (the control for the case above)', async () => {
    await setMeta('mapsAvailable', true)
    await createPlace({ name: 'Studio', geo: { lat: 45.07, lon: 7.68 } })
    const r = await render(<PlacesView />)
    await waitFor(() => !!document.querySelector('.h-56'), 'the map box')
    await r.unmount()
  })

  it('a task whose location is encrypted shows no map and no "Open in maps"', async () => {
    await setMeta('mapsAvailable', true)
    const shown = shownLocation({ location: 'enc:v1:DDDD' } as never, new Map())
    const r = await render(<LocationPreview shown={shown} />)
    expect(document.querySelector('[data-location-preview]')).toBeNull()
    expect(mapRequests()).toEqual([])
    await r.unmount()
  })
})

describe("A location's task list", () => {
  it('lists the open tasks linked to the location and completes one', async () => {
    const { db } = await import('../../lib/db')
    const office = await createPlace({ name: 'Office' })
    const linked = await createTask({ title: 'Water the office plants' })
    await setTaskLocation(linked, locationFromPlace((await db.places.get(office))!))
    await createTask({ title: 'Call the bank' })
    const r = await render(<main><TaskListView route={{ view: 'place', id: office }} /></main>)
    await waitFor(() => !!r.container.querySelector('[data-task-id]'), 'a row')
    const titles = [...r.container.querySelectorAll('[data-task-id]')].map((el) => el.textContent)
    expect(titles.some((tt) => tt?.includes('Water the office plants'))).toBe(true)
    expect(titles.some((tt) => tt?.includes('Call the bank'))).toBe(false)
    await click(r.container.querySelector('[aria-label="Complete Water the office plants"]')!)
    await waitFor(async () => !!(await db.tasks.get(linked))?.completed_at, 'completed')
    await r.unmount()
  })
})

describe('Settings → Server → Maps', () => {
  it('shows the switch and providers, and turning maps off saves and refreshes this device', async () => {
    const r = await render(<MapsServerPanel />)
    await waitFor(() => !!document.querySelector('[data-maps-server]'), 'the card')
    const sw = document.querySelector<HTMLElement>('[data-maps-server] [role="switch"]')!
    expect(sw.getAttribute('aria-checked')).toBe('true')
    await click(sw)
    await waitFor(() => requests.some((q) => q.method === 'PUT' && q.path === '/api/v1/settings/maps'), 'the save')
    expect(requests.find((q) => q.method === 'PUT')!.body).toEqual({ enabled: false })
    await waitFor(() => requests.some((q) => q.path === '/api/v1/me'), 'the refresh')
    await r.unmount()
  })

  it('names the variable and disables what an OPENTODO_MAPS* variable sets', async () => {
    settings.locked = ['enabled', 'tiles_url', 'geocoder_url']
    const r = await render(<MapsServerPanel />)
    await waitFor(() => !!document.querySelector('[data-maps-server]'), 'the card')
    const card = document.querySelector('[data-maps-server]')!
    expect(card.textContent).toContain('Set by OPENTODO_MAPS')
    expect(card.textContent).toContain('Set by OPENTODO_MAPS_TILES_URL')
    expect([...card.querySelectorAll('input')].every((i) => i.disabled)).toBe(true)
    await r.unmount()
  })

  // address-search-key + settings-see-and-try D6: Geoapify with the owner's key, saved and tried by Test; the key is never shown.
  it('switches address search to Geoapify with a key, tries it, and removes the key', async () => {
    const r = await render(<MapsServerPanel />)
    await waitFor(() => !!document.querySelector('[data-maps-search="geoapify"]'), 'the choice')
    expect(requests.some((q) => q.method === 'PUT')).toBe(false)
    await click(document.querySelector<HTMLInputElement>('input[data-maps-search="geoapify"]')!)
    await waitFor(() => !!document.querySelector('[data-maps-field="maps-geocoder-key"]'), 'the key field')
    const test = () => document.querySelector<HTMLButtonElement>('[data-maps-try="maps-geocoder-key"]')!
    expect(test().disabled).toBe(true)
    await type(document.querySelector<HTMLInputElement>('[data-maps-field="maps-geocoder-key"]')!, 'abc123')
    await click(test())
    await waitFor(() => requests.some((q) => q.method === 'PUT'), 'the save')
    expect(requests.find((q) => q.method === 'PUT')!.body).toMatchObject({ enabled: true, geocoder: 'geoapify', geocoder_key: 'abc123' })
    await waitFor(() => !!document.querySelector('[data-maps-tried]'), 'the result line')
    expect(requests.some((q) => q.path.startsWith('/api/v1/maps/search'))).toBe(true)
    await waitFor(() => !!document.body.textContent?.includes('A key is saved'), 'the saved key')
    expect(document.querySelector<HTMLInputElement>('[data-maps-field="maps-geocoder-key"]')!.value).toBe('')
    const remove = [...document.querySelectorAll<HTMLButtonElement>('[data-maps-server] button')].find((b) => b.textContent?.includes('Remove the key'))!
    await click(remove)
    await waitFor(() => requests.filter((q) => q.method === 'PUT').length === 2, 'the removal')
    expect(requests.filter((q) => q.method === 'PUT')[1].body).toEqual({ enabled: true, geocoder: 'photon', geocoder_key: '' })
    await r.unmount()
  })

  it('choosing the free search saves at once; a failed Test offers to put it back', async () => {
    settings.geocoder_url = 'https://photon.mine.example'
    failSearch = true
    const r = await render(<MapsServerPanel />)
    await waitFor(() => !!document.querySelector('[data-maps-field="maps-geocoder"]'), 'the own server field')
    await click(document.querySelector<HTMLButtonElement>('[data-maps-try="maps-geocoder"]')!)
    await waitFor(() => document.querySelector('[data-maps-tried]')?.getAttribute('data-maps-tried') === 'failed', 'the failure')
    await click([...document.querySelectorAll<HTMLButtonElement>('[data-maps-tried] button')].find((b) => b.textContent?.includes('Put back Photon'))!)
    await waitFor(() => requests.filter((q) => q.method === 'PUT').length === 2, 'the put back')
    expect(requests.filter((q) => q.method === 'PUT')[1].body).toEqual({ enabled: true, geocoder: 'photon', geocoder_url: '' })
    await r.unmount()
  })
})

describe('New location: address search', () => {
  // address-search-key: typing an address looks it up; a pick fills address, name and coordinates.
  it('looks the address up as it is typed and a pick fills the coordinates', async () => {
    await setMeta('mapsAvailable', true)
    const r = await render(<PlacesView />)
    await click([...document.querySelectorAll('button')].find((b) => b.textContent?.includes('New location'))!)
    const address = document.querySelector<HTMLInputElement>('[data-address-field]')!
    await type(address, 'via roma 10 tor')
    await waitFor(() => !!document.querySelector('[data-address-results] [role="option"]'), 'a result')
    expect(document.querySelector('[data-search-credit]')!.textContent).toBe('© OpenStreetMap contributors · Powered by Geoapify')
    await click(document.querySelector('[data-address-results] [role="option"]')!)
    const inputs = [...document.querySelectorAll<HTMLInputElement>('[data-new-place] input')]
    expect(inputs.map((i) => i.value)).toEqual(['Via Roma 10', 'Via Roma 10, 10121 Torino, Italia', '45.068, 7.682'])
    await click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Add location')!)
    const { db } = await import('../../lib/db')
    await waitFor(async () => (await db.places.count()) === 1, 'the place')
    const place = (await db.places.toArray())[0]
    expect(place).toMatchObject({ name: 'Via Roma 10', address: 'Via Roma 10, 10121 Torino, Italia', geo: { lat: 45.068, lon: 7.682 } })
    await r.unmount()
  })

  it('with maps off, the address is plain text and nothing is looked up', async () => {
    const r = await render(<PlacesView />)
    await click([...document.querySelectorAll('button')].find((b) => b.textContent?.includes('New location'))!)
    const address = document.querySelector<HTMLInputElement>('[data-address-field]')!
    expect(address.getAttribute('role')).toBeNull()
    await type(address, 'via roma 10 tor')
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- asserts that no search follows
    await new Promise((res) => setTimeout(res, 400))
    expect(mapRequests()).toEqual([])
    await r.unmount()
  })
})
