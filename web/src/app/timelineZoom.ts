// The timeline's scale, Days or Weeks (month-and-timeline-views; header-diet): a choice of
// this device, read by the timeline and set from the project's display options.
import { useSyncExternalStore } from 'react'
import { readString, writeString } from '../lib/deviceStorage'
import type { Zoom } from '../lib/timeline'

const ZOOM_KEY = 'ot.timeline.zoom'
const listeners = new Set<() => void>()

function read(): Zoom {
  return readString(ZOOM_KEY) === 'week' ? 'week' : 'day'
}

export function setTimelineZoom(z: Zoom): void {
  writeString(ZOOM_KEY, z) // per-device convenience
  listeners.forEach((fn) => fn())
}

export function useTimelineZoom(): Zoom {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, read, read)
}
