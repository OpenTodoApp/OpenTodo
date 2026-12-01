// The map itself (OpenSpec change task-locations, design D5): MapLibre GL, loaded
// only by this module, which LocationMap imports lazily, so the main bundle does
// not change. The style comes from the server's map proxy, so every tile, font
// and sprite request goes to this server, never to the provider. The worker is
// built by Vite as a file of the app's own origin (worker-src 'self', no blob).
// The Locations page (locations-map) adds pins with ids, a selected pin that
// drags, a draft pin and reminder circles; the other maps pass points only.
import { useEffect, useRef, useState } from 'react'
import { Map as MapLibre, Marker, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Geo } from '../../lib/types'
import { throughFilter } from './mapColour'

setWorkerUrl(workerUrl)

export interface MapPoint extends Geo {
  label?: string
  /** Names the pin for `selected`, `onSelect` and `onMove`; the map reframes when the set of ids changes. */
  id?: string
}

/** A circle around a point, in metres (a location reminder's radius, locations-map D5). */
export interface MapCircle extends Geo {
  radius_m: number
}

export interface MapViewProps {
  /** Pins to show; the map frames them (one pin: centred at street level). */
  points: MapPoint[]
  /** A click on the map away from the pins picks that point (the location editor's "Pick on the map"). */
  onPick?: (geo: Geo) => void
  /** The accessible name of the map region. */
  label: string
  /** Called when the map cannot be shown (no WebGL, maps unavailable); the caller hides it. */
  onUnavailable?: () => void
  className?: string
  /** The style to load: the signed-in proxy by default, a task page's own proxy for guests (task-pages). */
  styleUrl?: string
  /** Sends the session cookie (the signed-in proxy); a task page sends none. */
  credentials?: RequestCredentials
  /** The id of the marked pin: larger, the map moves to it, and it drags when `onMove` is set. */
  selected?: string | null
  /** A click on a pin with an id. */
  onSelect?: (id: string) => void
  /** The selected pin was dropped at a new point. */
  onMove?: (id: string, geo: Geo) => void
  /** A pin not saved yet, in a quieter tone. */
  draft?: Geo | null
  circles?: MapCircle[]
}

/** Makes the proxy's root-relative URLs absolute, as MapLibre needs. */
function absolute(style: unknown): unknown {
  const origin = window.location.origin
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v.startsWith('/api/v1/') ? origin + v : v
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    return v
  }
  return walk(style)
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'currentColor'
}

/**
 * A token as sRGB hex: MapLibre's paint properties don't read oklch() (locations-map D5),
 * so the browser draws it on a 1 px canvas and the pixel is read back.
 */
function srgb(name: string): string | null {
  try {
    const c = document.createElement('canvas')
    c.width = c.height = 1
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.fillStyle = token(name)
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
  } catch {
    return null
  }
}

/** A circle as a 64-point polygon (metres to degrees on a sphere; fine at a few kilometres). */
function ring(c: MapCircle): [number, number][] {
  const out: [number, number][] = []
  const dLat = c.radius_m / 111_320
  const dLon = dLat / Math.max(Math.cos((c.lat * Math.PI) / 180), 1e-6)
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI
    out.push([c.lon + dLon * Math.cos(a), c.lat + dLat * Math.sin(a)])
  }
  return out
}

function circlesData(circles: readonly MapCircle[]) {
  return { type: 'FeatureCollection' as const, features: circles.map((c) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [ring(c)] } })) }
}

const reducedMotion = () => document.documentElement.dataset.motion === 'none' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function MapView({ points, onPick, label, onUnavailable, className, styleUrl = '/api/v1/maps/style', credentials = 'same-origin', selected = null, onSelect, onMove, draft = null, circles }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const markers = useRef<Marker[]>([])
  const draftMarker = useRef<Marker | null>(null)
  const handlers = useRef({ onPick, onSelect, onMove })
  handlers.current = { onPick, onSelect, onMove }
  const [ready, setReady] = useState(false)
  const [styled, setStyled] = useState(false)
  // Pins without ids (a task's preview, the editor, the assistant) reframe when they move.
  // Pins with ids (the Locations page) frame the map once, the first time there are any:
  // adding, deleting or dragging one never jumps the view back (locations-map D2).
  const named = points.some((p) => p.id)
  const fitted = useRef(false)
  const frameKey = named ? String(points.length > 0) : points.map((p) => `${p.lat},${p.lon}`).join(';')
  const pinKey = points.map((p) => `${p.id ?? ''}@${p.lat},${p.lon}@${p.label ?? ''}`).join(';')

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const res = await fetch(styleUrl, { credentials })
        if (!res.ok) throw new Error(`style ${res.status}`)
        const style = absolute(await res.json()) as StyleSpecification
        if (!live || !box.current) return
        const m = new MapLibre({
          container: box.current, style, attributionControl: { compact: true },
          center: points[0] ? [points[0].lon, points[0].lat] : [0, 20], zoom: points[0] ? 15 : 1,
          // Keyboard: the map container is focusable and pans with the arrows (MapLibre default).
        })
        m.on('click', (e) => {
          // A click on a pin is the pin's (it selects); MapLibre still reports it to the map.
          if ((e.originalEvent.target as Element | null)?.closest?.('.maplibregl-marker')) return
          handlers.current.onPick?.({ lat: e.lngLat.lat, lon: e.lngLat.lng })
        })
        m.on('error', () => undefined) // a missing tile is not a broken map
        // MapLibre opens the compact attribution until the first interaction, covering a small
        // map; start it closed, its "i" button still opens it.
        m.once('load', () => box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'))
        // Circles can be added once the style is parsed, before every tile and glyph has arrived.
        m.once('style.load', () => { if (live) setStyled(true) })
        map.current = m
        setReady(true)
      } catch {
        if (live) onUnavailable?.()
      }
    })()
    return () => {
      live = false
      map.current?.remove()
      map.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is created once; pins follow below
  }, [])

  // Pins: rebuilt when a pin, the selection or the drag ability changes (a handful of DOM nodes).
  useEffect(() => {
    const m = map.current
    if (!m) return
    for (const mk of markers.current) mk.remove()
    const colour = token('--ot-accent')
    markers.current = points.map((p) => {
      const on = !!p.id && p.id === selected
      const mk = new Marker({ color: colour, scale: on ? 1.3 : 1, draggable: on && !!onMove }).setLngLat([p.lon, p.lat]).addTo(m)
      const el = mk.getElement()
      if (p.label) el.setAttribute('aria-label', p.label)
      if (on) el.dataset.selected = 'true'
      if (p.id) {
        el.dataset.pin = p.id
        el.style.cursor = 'pointer'
        el.addEventListener('click', (e) => { e.stopPropagation(); handlers.current.onSelect?.(p.id!) })
        mk.on('dragend', () => {
          const at = mk.getLngLat()
          handlers.current.onMove?.(p.id!, { lat: at.lat, lon: at.lng })
        })
      }
      if (on) el.style.zIndex = '1'
      return mk
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `pinKey` stands for the points
  }, [pinKey, selected, !!onMove, ready])

  // Framing: once the map exists, and again only for pins without ids that moved.
  useEffect(() => {
    const m = map.current
    if (!m || points.length === 0 || (named && fitted.current)) return
    fitted.current = true
    if (points.length === 1 && !circles?.length) m.jumpTo({ center: [points[0].lon, points[0].lat], zoom: Math.max(m.getZoom(), 14) })
    else {
      // The pins and their circles, with room for a pin's head above its point.
      const edge = [...points.map((p) => [p.lon, p.lat]), ...(circles ?? []).flatMap((c) => ring(c).filter((_, i) => i % 16 === 0))]
      const lons = edge.map((p) => p[0])
      const lats = edge.map((p) => p[1])
      m.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: { top: 64, bottom: 32, left: 40, right: 40 }, maxZoom: 15, animate: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `frameKey` stands for the points that frame the map
  }, [frameKey, ready])

  // The selected pin: the map moves to it, also when a place just added is selected before its
  // pin arrives from the live list.
  const selectedPoint = selected ? points.find((x) => x.id === selected) : undefined
  useEffect(() => {
    const m = map.current
    if (!m || !selectedPoint) return
    m.easeTo({ center: [selectedPoint.lon, selectedPoint.lat], zoom: Math.max(m.getZoom(), 15), duration: reducedMotion() ? 0 : 400 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- moves on a new selection, not on a drag of the selected pin
  }, [selected, ready, !!selectedPoint])

  // The draft pin, in the muted tone.
  useEffect(() => {
    const m = map.current
    draftMarker.current?.remove()
    draftMarker.current = null
    if (!m || !draft) return
    draftMarker.current = new Marker({ color: token('--ot-muted') }).setLngLat([draft.lon, draft.lat]).addTo(m)
    draftMarker.current.getElement().dataset.draftPin = 'true'
  }, [draft?.lat, draft?.lon, ready]) // eslint-disable-line react-hooks/exhaustive-deps -- the draft's coordinates

  // The theme (system preference or data-theme): a switch redraws the circles in the colour
  // the new canvas filter needs (D6).
  const [theme, setTheme] = useState(0)
  useEffect(() => {
    const bump = () => setTheme((n) => n + 1)
    const mql = window.matchMedia?.('(prefers-color-scheme: dark)')
    mql?.addEventListener?.('change', bump)
    const watch = typeof MutationObserver === 'function' ? new MutationObserver(bump) : null
    watch?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      mql?.removeEventListener?.('change', bump)
      watch?.disconnect()
    }
  }, [])

  // Reminder circles: one GeoJSON source with a fill and an outline in the accent.
  const circleKey = (circles ?? []).map((c) => `${c.lat},${c.lon},${c.radius_m}`).join(';')
  useEffect(() => {
    const m = map.current
    if (!m || !styled || !circles) return
    const data = circlesData(circles)
    const accent = srgb('--ot-accent')
    if (!accent) return
    // In dark mode the canvas is filtered (index.css): draw the colour the filter turns into the accent (D6).
    const colour = throughFilter(accent, getComputedStyle(m.getCanvas()).filter)
    const src = m.getSource('ot-circles') as GeoJSONSource | undefined
    if (src) {
      src.setData(data)
      m.setPaintProperty('ot-circles-fill', 'fill-color', colour)
      m.setPaintProperty('ot-circles-line', 'line-color', colour)
    } else {
      m.addSource('ot-circles', { type: 'geojson', data })
      m.addLayer({ id: 'ot-circles-fill', type: 'fill', source: 'ot-circles', paint: { 'fill-color': colour, 'fill-opacity': 0.14 } })
      m.addLayer({ id: 'ot-circles-line', type: 'line', source: 'ot-circles', paint: { 'line-color': colour, 'line-width': 1.5, 'line-opacity': 0.7 } })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `circleKey` stands for the circles
  }, [circleKey, styled, theme])

  return <div ref={box} role="region" aria-label={label} tabIndex={0} className={`ui-map ${className ?? ''}`} data-map />
}
