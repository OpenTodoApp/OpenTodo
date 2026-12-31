// How All people is shown (OpenSpec change people-in-touch, design D4): kept while the app
// is open, so going to somebody's page and back stays where it was, and on the device, so
// People opens on the view last chosen (#3935).
import { useSyncExternalStore } from 'react'
import { readString, writeString } from '../../lib/deviceStorage'
import { resettable } from '../../lib/moduleState'
import type { RingId } from '../../lib/orbit'
import type { PeopleOrder } from '../../lib/peopleList'
import { createStore } from '../../lib/store'

export type PeopleView = 'all' | 'circles' | 'orbit' | 'places'

/** The view last chosen on this device. */
export const PEOPLE_VIEW_KEY = 'opentodo.people.view'
const VIEWS: readonly PeopleView[] = ['all', 'circles', 'orbit', 'places']
const stored = (): PeopleView => {
  const v = readString(PEOPLE_VIEW_KEY)
  return VIEWS.includes(v as PeopleView) ? (v as PeopleView) : 'all'
}

let view: PeopleView = stored()
const listeners = new Set<() => void>()
resettable('people view', () => { view = stored() })

export function setPeopleView(next: PeopleView): void {
  view = next
  writeString(PEOPLE_VIEW_KEY, next)
  for (const l of listeners) l()
}

export function usePeopleView(): PeopleView {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => view, () => 'all')
}

/** The order of the list last chosen on this device (people-list D2). */
export const PEOPLE_ORDER_KEY = 'opentodo.people.order'
export const ORDERS: readonly PeopleOrder[] = ['name', 'quiet', 'date']
const storedOrder = (): PeopleOrder => ORDERS.find((o) => o === readString(PEOPLE_ORDER_KEY)) ?? 'name'
const order = createStore<PeopleOrder>('people order', storedOrder(), storedOrder)
export const usePeopleOrder = order.use

export function setPeopleOrder(next: PeopleOrder): void {
  writeString(PEOPLE_ORDER_KEY, next)
  order.set(next)
}

/** The circles open on a phone, '' for those in none, while the app is open (people-on-a-phone D1). */
const openCircles = createStore<ReadonlySet<string>>('open circles', new Set())
export const useOpenCircles = openCircles.use

export function setCircleOpen(id: string, on: boolean): void {
  const next = new Set(openCircles.get())
  if (on) next.add(id)
  else next.delete(id)
  openCircles.set(next)
}

/** The ring of Orbit whose people are listed on a phone, while the app is open (people-on-a-phone D2). */
const ring = createStore<RingId | ''>('orbit ring', '')
export const useOrbitRing = ring.use
export const setOrbitRing = ring.set
