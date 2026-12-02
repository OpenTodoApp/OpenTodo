// @vitest-environment happy-dom
// locations-map: MapView's wiring to MapLibre, with a stand-in for maplibre-gl that records
// the map and its markers: a pin click selects, a map click on a pin picks nothing, a label
// change reaches the pin, a drop of the selected pin on the Locations page writes one op,
// the view frames once, and unmounting removes the map.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../../lib/db'
import { createPlace } from '../../lib/locations'
import { resetDeviceId } from '../../lib/ops'
import { filterAffine, throughFilter } from './mapColour'
import { click, mockFetch, render, waitFor } from '../../ui/test-utils'

const fake = vi.hoisted(() => {
  type Handler = (e?: unknown) => void
  class FakeMarker {
    el = Object.assign(document.createElement('div'), { className: 'maplibregl-marker' })
    at: [number, number] = [0, 0]
    handlers: Record<string, Handler> = {}
    removed = false
    constructor(public opts: { draggable?: boolean; scale?: number; color?: string }) { state.markers.push(this) }
    setLngLat(at: [number, number]) { this.at = at; return this }
    addTo() { return this }
    remove() { this.removed = true }
    getElement() { return this.el }
    on(ev: string, fn: Handler) { this.handlers[ev] = fn; return this }
    getLngLat() { return { lng: this.at[0], lat: this.at[1] } }
  }
  class FakeMap {
    handlers: Record<string, Handler[]> = {}
    removed = false
    fits = 0
    eases: unknown[] = []
    constructor(public opts: unknown) { state.maps.push(this) }
    on(ev: string, fn: Handler) { (this.handlers[ev] ??= []).push(fn); return this }
    once(ev: string, fn: Handler) { return this.on(ev, fn) }
    fire(ev: string, e?: unknown) { for (const fn of this.handlers[ev] ?? []) fn(e) }
    remove() { this.removed = true }
    jumpTo() { this.fits++ }
    fitBounds() { this.fits++ }
    easeTo(o: unknown) { this.eases.push(o) }
    getZoom() { return 12 }
    getSource() { return undefined }
    addSource() {}
    addLayer() {}
    setPaintProperty() {}
    getCanvas() { return document.createElement('canvas') }
  }
  const state = { maps: [] as FakeMap[], markers: [] as FakeMarker[], FakeMap, FakeMarker }
  return state
})
vi.mock('maplibre-gl', () => ({ Map: fake.FakeMap, Marker: fake.FakeMarker, setWorkerUrl: () => undefined }))
vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}))
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url', () => ({ default: '/worker.js' }))

const { default: MapView } = await import('./MapView')
const { PlacesView } = await import('./PlacesView')

let n = 0
beforeEach(async () => {
  useDatabase(`map-view-${Date.now()}-${n++}`)
  resetDeviceId()
  fake.maps.length = 0
  fake.markers.length = 0
  mockFetch((_m, path) => {
    if (path === '/api/v1/maps/style') return { version: 8, sources: {}, layers: [] }
    if (path === '/api/v1/me') return { user: { id: 'u1' }, mfa: {}, maps: true }
    return {}
  })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('64rem'), media: q, addEventListener() {}, removeEventListener() {} }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({})) as never)
  await setMeta('mapsAvailable', true)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const live = () => fake.markers.filter((m) => !m.removed)
const pin = (id: string) => live().find((m) => m.el.dataset.pin === id)

describe('MapView', () => {
  it('a pin click selects, a map click on a pin picks nothing, labels follow, and it frames once', async () => {
    const onSelect = vi.fn()
    const onPick = vi.fn()
    const points = [{ id: 'a', lat: 45, lon: 7, label: 'Office' }, { id: 'b', lat: 45.1, lon: 7.1, label: 'Gym' }]
    const r = await render(<MapView label="Map" points={points} onSelect={onSelect} onPick={onPick} />)
    await waitFor(() => fake.maps.length === 1 && !!pin('b'), 'the map and its pins')
    const m = fake.maps[0]
    await click(pin('b')!.el)
    expect(onSelect).toHaveBeenCalledWith('b')
    await act(async () => m.fire('click', { originalEvent: { target: pin('a')!.el }, lngLat: { lat: 1, lng: 2 } }))
    expect(onPick).not.toHaveBeenCalled()
    await act(async () => m.fire('click', { originalEvent: { target: document.body }, lngLat: { lat: 1, lng: 2 } }))
    expect(onPick).toHaveBeenCalledWith({ lat: 1, lon: 2 })
    expect(m.fits).toBe(1)
    // A rename reaches the pin's name; adding a pin does not reframe the view.
    await r.rerender(<MapView label="Map" points={[{ ...points[0], label: 'Studio' }, points[1], { id: 'c', lat: 45.2, lon: 7.2 }]} onSelect={onSelect} onPick={onPick} />)
    await waitFor(() => pin('a')?.el.getAttribute('aria-label') === 'Studio' && !!pin('c'), 'the renamed pin')
    expect(m.fits).toBe(1)
    await r.unmount()
    expect(m.removed).toBe(true)
  })

  it('on the Locations page, dropping the selected pin writes one op', async () => {
    const office = await createPlace({ name: 'Office', address: 'Via Po 2', geo: { lat: 45.07, lon: 7.69 } })
    const r = await render(<PlacesView />)
    await waitFor(() => !!pin(office), 'the pin')
    await click(pin(office)!.el)
    await waitFor(() => pin(office)?.opts.draggable === true, 'the selected pin drags')
    const before = await db.outbox.count()
    const mk = pin(office)!
    mk.at = [7.7, 45.08]
    await act(async () => mk.handlers.dragend())
    await waitFor(async () => (await db.outbox.count()) > before, 'the write')
    const ops = (await db.outbox.toArray()).slice(before)
    expect(ops.map((o) => [o.entity, o.field])).toEqual([['place', 'geo']])
    expect((await db.places.get(office))!.geo).toEqual({ lat: 45.08, lon: 7.7 })
    await r.unmount()
    expect(fake.maps.every((m) => m.removed)).toBe(true)
  })
})

describe('circle colour in dark mode', () => {
  it('draws the colour the canvas filter turns into the accent', () => {
    const filter = 'invert(1) hue-rotate(180deg) saturate(0.6) brightness(0.9) contrast(1.05)'
    const accent = '#047857'
    const drawn = throughFilter(accent, filter)
    expect(drawn).not.toBe(accent)
    // Through the filter, as the browser draws it, the circle's colour is the accent again.
    const f = filterAffine(filter)!
    const c = [1, 3, 5].map((i) => parseInt(drawn.slice(i, i + 2), 16) / 255)
    const back = f.m.map((row, k) => Math.round((row[0] * c[0] + row[1] * c[1] + row[2] * c[2] + f.b[k]) * 255))
    const d = [1, 3, 5].map((i, k) => Math.abs(back[k] - parseInt(accent.slice(i, i + 2), 16)))
    expect(Math.max(...d)).toBeLessThanOrEqual(3)
    expect(throughFilter(accent, 'none')).toBe(accent)
  })
})
