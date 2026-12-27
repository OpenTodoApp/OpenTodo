// @vitest-environment happy-dom
// nearby-tasks: the Nearby list asks for the position only on a tap, lists what is
// within the radius nearest first, widens on request, and sends the position nowhere.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../../lib/db'
import { createPlace, setTaskLocation, locationFromPlace } from '../../lib/locations'
import { createTask, resetDeviceId } from '../../lib/ops'
import { db } from '../../lib/db'
import { click, mockFetch, render, waitFor } from '../../ui/test-utils'
import { NearbyView } from './NearbyView'

let n = 0
let requests: string[] = []
let allowed = false
const getCurrentPosition = vi.fn()

beforeEach(() => {
  useDatabase(`nearby-view-${Date.now()}-${n++}`)
  resetDeviceId()
  requests = []
  allowed = false
  localStorage.clear()
  mockFetch((method, path) => { requests.push(`${method} ${path}`); return path === '/api/v1/me' ? { user: { id: 'u1' }, mfa: {} } : {} })
  getCurrentPosition.mockReset().mockImplementation((ok: PositionCallback) => ok({ coords: { latitude: 45.4642, longitude: 9.19 } } as GeolocationPosition))
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
  Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query: async () => ({ state: allowed ? 'granted' : 'prompt' }) } })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function seed() {
  const gym = await createPlace({ name: 'Sport Center', geo: { lat: 45.4660, lon: 9.19 } })
  const pharmacy = await createPlace({ name: 'Pharmacy', geo: { lat: 45.4700, lon: 9.20 } })
  const town = await createPlace({ name: 'Bergamo', geo: { lat: 45.6983, lon: 9.6773 } })
  const link = async (title: string, id: string) => {
    const t = await createTask({ title, project_id: null, labels: [] })
    await setTaskLocation(t, locationFromPlace((await db.places.get(id))!))
  }
  await link('Pick up the sportswear', gym)
  await link('Prescription', pharmacy)
  await link('Return the drill', town)
}

const groupTitles = () => [...document.querySelectorAll('[data-group]')].map((g) => g.getAttribute('data-group'))
const taskTitles = () => [...document.querySelectorAll('[data-group] li')].map((li) => li.textContent ?? '')

describe('Nearby', () => {
  it('asks for the position only on a tap, then lists the places within 2 km, nearest first', async () => {
    await seed()
    await render(<NearbyView />)
    await waitFor(() => !!document.querySelector('[data-empty-state="nearby-ask"]'), 'the ask')
    expect(getCurrentPosition).not.toHaveBeenCalled()
    await click(document.querySelector<HTMLElement>('[data-empty-action]')!)
    await waitFor(() => groupTitles().length === 2, 'two groups')
    expect(taskTitles()[0]).toContain('Pick up the sportswear')
    expect(taskTitles()[1]).toContain('Prescription')
    expect(document.querySelector('[data-nearby-distance]')!.textContent).toBe('200 m')
    // The position never leaves the device.
    expect(requests.filter((r) => /4\.46|9\.19|maps/.test(r))).toEqual([])
  })

  it('reads the position at once when already allowed, and widens when nothing is near', async () => {
    allowed = true
    const t = await createTask({ title: 'Far errand', project_id: null, labels: [] })
    await setTaskLocation(t, { name: 'Lodi', lat: 45.3146, lon: 9.5036 }) // ~29 km
    await render(<NearbyView />)
    await waitFor(() => !!document.querySelector('[data-empty-state="nearby"]'), 'the empty list')
    expect(getCurrentPosition).toHaveBeenCalled()
    expect(document.querySelector('[data-empty-state="nearby"] h2')!.textContent).toBe('Nothing within 2 km.')
    await click(document.querySelector<HTMLElement>('[data-empty-action]')!)
    await waitFor(() => localStorage.getItem('nearby:radius') === '5000', 'the wider radius kept')
  })

  it('says so when the position is refused, and offers to try again', async () => {
    getCurrentPosition.mockImplementation((_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError))
    await render(<NearbyView />)
    await waitFor(() => !!document.querySelector('[data-empty-state="nearby-ask"]'), 'the ask')
    await click(document.querySelector<HTMLElement>('[data-empty-action]')!)
    await waitFor(() => document.querySelector('[data-empty-state="nearby-ask"] h2')?.textContent === 'The position was not shared.', 'refused')
    expect(document.querySelector('[data-empty-action]')!.textContent).toContain('Try again')
  })
})
