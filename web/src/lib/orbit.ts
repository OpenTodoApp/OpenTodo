// Where each person stands around the user (OpenSpec change people-orbit, design D2). The ring
// says how often the user wants to hear from them, the distance from it how long it has been:
// far is only far, nobody is late. The picture is 1000 wide, with the user at 500, 500.
import { daysSince, everyOf } from './touch'
import type { Circle, Person } from './types'

export type RingId = 'weeks' | 'month' | 'months' | 'year'
/** The rings from the middle, by the rhythm in days of who is on them. */
export const RINGS: readonly { id: RingId; most: number; radius: number }[] = [
  { id: 'weeks', most: 14, radius: 145 },
  { id: 'month', most: 45, radius: 245 },
  { id: 'months', most: 120, radius: 345 },
  { id: 'year', most: Infinity, radius: 445 },
]

/** How far out of their ring somebody can drift once their rhythm has passed: less than the way to the next. */
const DRIFT = 55
const TURN = 2 * Math.PI
/** The most of a small ring its name takes, to each side. */
const MOST_GAP = 1.1

/** How much further round each ring starts: the golden cut, which never brings two rings in line. */
const RING_TURN = 0.236

/** The room a face and half a ring's name take, in the picture's units: more on a small screen. */
export interface OrbitRoom { face: number; label: number }

export interface Around {
  person: Person
  every: number
  days: number
  heard: boolean
  /** How long it has been against how often: 0 just now, 1 as long as the rhythm, 2 the most. */
  away: number
}

export interface Star extends Around {
  ring: RingId
  x: number
  y: number
  /** 1, or less where a face would cover another. */
  size: number
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

/** Everyone with a rhythm, the longest over it first. */
export function around(people: readonly Person[], circles: readonly Circle[], today: string): Around[] {
  const out = people.flatMap((person): Around[] => {
    const every = everyOf(person, circles)
    if (!every) return []
    const since = daysSince(person, today)
    return [{ person, every, ...since, away: Math.min(2, Math.max(0, since.days / every)) }]
  })
  return out.sort((a, b) => b.days / b.every - a.days / a.every || collator.compare(a.person.name, b.person.name) || (a.person.id < b.person.id ? -1 : 1))
}

/** Spreads everyone around their ring, by circle and then name, so the same people are always in the same places. */
export function orbit(all: readonly Around[], circles: readonly Circle[], room: OrbitRoom): Star[] {
  const circleAt = new Map(circles.map((c, i) => [c.id, i]))
  const place = (a: Around) => Math.min(...(a.person.circle_ids ?? []).map((id) => circleAt.get(id) ?? Infinity))
  const stars = RINGS.flatMap((ring, r): Star[] => {
    // The foot of every ring is left to its name, and clear of the one inside it.
    const gap = Math.min(MOST_GAP, Math.asin(Math.min(1, (room.label + room.face / 2) / ring.radius)))
    const free = TURN - 2 * gap
    const here = all.filter((a) => a.every <= ring.most && a.every > (RINGS[r - 1]?.most ?? 0))
      // Under half their size faces cannot be told apart: the nearest stay, and the list has the rest.
      .sort((a, b) => a.days - b.days || (a.person.id < b.person.id ? -1 : 1))
      .slice(0, Math.floor((free * ring.radius) / (room.face / 2)))
      .sort((a, b) => place(a) - place(b) || collator.compare(a.person.name, b.person.name) || (a.person.id < b.person.id ? -1 : 1))
    return here.map((a, i) => {
      // Each ring starts further round than the one inside it, so that a few people fill the picture instead of one side.
      const angle = Math.PI / 2 + gap + (((i + 0.5) / here.length + r * RING_TURN) % 1) * free
      const radius = ring.radius + Math.max(0, a.away - 1) * DRIFT
      return { ...a, ring: ring.id, x: 500 + radius * Math.cos(angle), y: 500 + radius * Math.sin(angle), size: 1 }
    })
  })
  return stars.map((s) => {
    const near = Math.min(...stars.map((o) => (o === s ? Infinity : Math.hypot(o.x - s.x, o.y - s.y))))
    return { ...s, size: Math.min(1, near / room.face) }
  })
}
